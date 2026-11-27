import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, mk, person } from './helpers.js';
import { mergeConfig } from '../src/engine/config.js';
import {
  assigneeLoads,
  blockerDepth,
  buildBlockGraph,
  detectBlocked,
  detectMissingEstimates,
  detectOverload,
  detectScheduleLag,
  detectScopeCreep,
  detectStale,
  detectUnassignedHighPriority,
  humanDuration,
} from '../src/engine/detectors.js';

const DAY = 24 * 60 * 60 * 1000;
const config = mergeConfig();
const sprint = { id: 1, name: 'S1', startDate: '2026-11-16T09:00:00.000Z', endDate: '2026-11-30T09:00:00.000Z' };
const ctx = { now: NOW, sprint, config };

// --- stale -----------------------------------------------------------------
test('stale: flags in-progress issues idle >= staleDays with scaled severity', () => {
  const issues = [
    mk('A-1', { statusCategory: 'indeterminate', updated: NOW - 3 * DAY, assignee: person('ann') }),
    mk('A-2', { statusCategory: 'indeterminate', updated: NOW - 4.5 * DAY }),
    mk('A-3', { statusCategory: 'indeterminate', updated: NOW - 7 * DAY }),
    mk('A-4', { statusCategory: 'indeterminate', updated: NOW - 2.9 * DAY }),
    mk('A-5', { statusCategory: 'new', updated: NOW - 30 * DAY }),
    mk('A-6', { statusCategory: 'done', updated: NOW - 30 * DAY }),
  ];
  const res = detectStale(issues, ctx);
  assert.deepEqual(res.risks.map((r) => [r.issueKeys[0], r.severity]), [['A-1', 'low'], ['A-2', 'medium'], ['A-3', 'high']]);
  assert.equal(res.contribution, 4 + 6 + 8);
  assert.match(res.risks[0].action, /ANN/);
  assert.match(res.risks[1].action, /no assignee/);
});

test('stale: contribution is capped and threshold is configurable', () => {
  const issues = Array.from({ length: 10 }, (_, i) => mk(`S-${i}`, { statusCategory: 'indeterminate', updated: NOW - 10 * DAY }));
  assert.equal(detectStale(issues, ctx).contribution, config.caps.stale);
  const relaxed = { ...ctx, config: mergeConfig({ staleDays: 20 }) };
  assert.equal(detectStale(issues, relaxed).risks.length, 0);
});

// --- blocked ---------------------------------------------------------------
test('blocked: builds graph from both link directions without duplicate edges', () => {
  const issues = [
    mk('B-1', { links: [{ direction: 'blocks', key: 'B-2', statusCategory: 'new' }] }),
    mk('B-2', { links: [{ direction: 'blockedBy', key: 'B-1', statusCategory: 'new' }] }),
  ];
  const graph = buildBlockGraph(issues);
  assert.deepEqual([...graph.edges.get('B-1')], ['B-2']);
  assert.equal(blockerDepth('B-2', graph).depth, 1);
  assert.equal(blockerDepth('B-1', graph).depth, 0);
});

test('blocked: measures chain depth and ignores resolved blockers', () => {
  const issues = [
    mk('C-1', { links: [{ direction: 'blockedBy', key: 'C-2', statusCategory: 'indeterminate' }] }),
    mk('C-2', { statusCategory: 'indeterminate', links: [{ direction: 'blockedBy', key: 'C-3', statusCategory: 'new' }] }),
    mk('C-3', { links: [{ direction: 'blockedBy', key: 'C-4', statusCategory: 'done' }] }),
  ];
  const graph = buildBlockGraph(issues);
  assert.equal(blockerDepth('C-1', graph).depth, 2);
  assert.equal(blockerDepth('C-3', graph).depth, 0, 'done blocker C-4 does not count');
  const res = detectBlocked(issues, ctx);
  const c1 = res.risks.find((r) => r.issueKeys[0] === 'C-1');
  assert.equal(c1.severity, 'high');
  assert.match(c1.title, /2-level blocker chain/);
  assert.ok(!res.risks.some((r) => r.issueKeys[0] === 'C-3'));
});

test('blocked: survives dependency cycles', () => {
  const issues = [
    mk('D-1', { links: [{ direction: 'blockedBy', key: 'D-2', statusCategory: 'new' }] }),
    mk('D-2', { links: [{ direction: 'blockedBy', key: 'D-1', statusCategory: 'new' }] }),
  ];
  const res = detectBlocked(issues, ctx);
  assert.equal(res.risks.length, 2);
  assert.ok(res.contribution > 0);
});

test('blocked: flags bottlenecks, external blockers and flagged impediments', () => {
  const issues = [
    mk('E-1', { statusCategory: 'indeterminate', links: [{ direction: 'blockedBy', key: 'OTHER-9', statusCategory: 'new' }] }),
    mk('E-2', { links: [{ direction: 'blockedBy', key: 'E-1', statusCategory: 'indeterminate' }] }),
    mk('E-3', { links: [{ direction: 'blockedBy', key: 'E-1', statusCategory: 'indeterminate' }] }),
    mk('E-4', { flagged: true }),
    mk('E-5', { statusCategory: 'done', flagged: true }),
  ];
  const res = detectBlocked(issues, ctx);
  const bottleneck = res.risks.find((r) => /bottleneck/.test(r.title));
  assert.deepEqual(bottleneck.issueKeys, ['E-1', 'E-2', 'E-3']);
  assert.match(res.risks.find((r) => r.issueKeys[0] === 'E-1').explanation, /OTHER-9 is outside this sprint/);
  assert.match(res.risks.find((r) => r.issueKeys[0] === 'E-4').explanation, /flagged as an impediment/);
  assert.ok(!res.risks.some((r) => r.issueKeys[0] === 'E-5'), 'done issues are never blocked risks');
  assert.equal(res.contribution, config.caps.blocked);
});

test('blocked: high-priority single blocker is high severity', () => {
  const issues = [mk('F-1', { priorityRank: 1, priority: 'Highest', links: [{ direction: 'blockedBy', key: 'F-2', statusCategory: 'new' }] })];
  assert.equal(detectBlocked(issues, ctx).risks[0].severity, 'high');
});

// --- scope creep -------------------------------------------------------------
test('scope creep: counts issues added after start + grace window, weighted by points', () => {
  const start = Date.parse(sprint.startDate);
  const issues = [
    mk('G-1', { points: 5, addedToSprintAt: start - DAY }),
    mk('G-2', { points: 5, addedToSprintAt: start + 6 * 60 * 60 * 1000 }), // inside 12h grace
    mk('G-3', { points: 5, addedToSprintAt: start + 2 * DAY }),
    mk('G-4', { points: 5, addedToSprintAt: null }),
  ];
  const res = detectScopeCreep(issues, ctx);
  assert.equal(res.risks.length, 1);
  assert.deepEqual(res.risks[0].issueKeys, ['G-3']);
  assert.equal(res.risks[0].severity, 'high'); // 5 / 20 = 25%
  assert.equal(res.contribution, 9.4); // 0.25 / 0.4 * 15
  assert.equal(res.meta.addedRatio, 0.25);
});

test('scope creep: skipped without a sprint start date, empty when nothing was added', () => {
  assert.equal(detectScopeCreep([mk('H-1')], { ...ctx, sprint: null }).meta.skipped, 'no active sprint start date');
  assert.equal(detectScopeCreep([mk('H-1', { addedToSprintAt: 0 })], ctx).risks.length, 0);
});

test('scope creep: a backdated sprint start does not turn the planned scope into creep', () => {
  const start = Date.parse(sprint.startDate);
  const planned = start + 5 * DAY; // sprint created and filled 5 days after its (backdated) start date
  const issues = [
    mk('J-1', { points: 5, addedToSprintAt: planned }),
    mk('J-2', { points: 5, addedToSprintAt: planned + 60 * 1000 }),
    mk('J-3', { points: 5, addedToSprintAt: planned + DAY }),
  ];
  const res = detectScopeCreep(issues, ctx);
  assert.deepEqual(res.risks[0].issueKeys, ['J-3']);
});

// --- unassigned high priority ----------------------------------------------
test('unassigned high-priority: only open, unassigned, rank <= 2', () => {
  const issues = [
    mk('I-1', { priority: 'Highest', priorityRank: 1 }),
    mk('I-2', { priority: 'High', priorityRank: 2 }),
    mk('I-3', { priority: 'Medium', priorityRank: 3 }),
    mk('I-4', { priority: 'Highest', priorityRank: 1, assignee: person('x') }),
    mk('I-5', { priority: 'Highest', priorityRank: 1, statusCategory: 'done' }),
  ];
  const res = detectUnassignedHighPriority(issues, ctx);
  assert.deepEqual(res.risks.map((r) => [r.issueKeys[0], r.severity]), [['I-1', 'high'], ['I-2', 'medium']]);
  assert.equal(res.contribution, 13);
});

// --- overload ----------------------------------------------------------------
test('overload: flags points far above team mean and WIP over limit', () => {
  const ann = person('ann');
  const bo = person('bo');
  const cy = person('cy');
  const issues = [
    mk('J-1', { assignee: ann, points: 8 }),
    mk('J-2', { assignee: ann, points: 8 }),
    mk('J-3', { assignee: ann, points: 5 }),
    mk('J-4', { assignee: bo, points: 3 }),
    mk('J-5', { assignee: cy, points: 2 }),
    mk('J-6', { assignee: bo, points: 1, statusCategory: 'done' }),
  ];
  const loads = assigneeLoads(issues, config);
  assert.deepEqual(loads.map((l) => [l.accountId, l.points]), [['ann', 21], ['bo', 3], ['cy', 2]]);
  const res = detectOverload(issues, ctx);
  assert.equal(res.risks.length, 1);
  assert.equal(res.risks[0].accountId, 'ann');
  assert.equal(res.risks[0].severity, 'medium');

  const wip = ['K-1', 'K-2', 'K-3', 'K-4'].map((k) => mk(k, { assignee: bo, points: 1, statusCategory: 'indeterminate' }));
  const wipRes = detectOverload(wip, ctx);
  assert.equal(wipRes.risks.length, 1, 'single person can still breach WIP limit');
  assert.match(wipRes.risks[0].explanation, /4 issues in progress/);
});

test('overload: a one-person team is never points-overloaded; unestimated issues use fallback points', () => {
  const solo = [mk('L-1', { assignee: person('ann'), points: 40 })];
  assert.equal(detectOverload(solo, ctx).risks.length, 0);
  const loads = assigneeLoads([mk('L-2', { assignee: person('ann'), points: null })], config);
  assert.equal(loads[0].points, config.fallbackPoints);
});

// --- missing estimates -------------------------------------------------------
test('missing estimates: ignores subtasks, done issues and time-estimated issues', () => {
  const issues = [
    mk('M-1', { points: null }),
    mk('M-2', { points: null, originalEstimateSec: 3600 }),
    mk('M-3', { points: null, isSubtask: true }),
    mk('M-4', { points: null, statusCategory: 'done' }),
    mk('M-5', { points: 2 }),
  ];
  const res = detectMissingEstimates(issues, ctx);
  assert.deepEqual(res.risks[0].issueKeys, ['M-1']);
  assert.equal(res.risks[0].severity, 'medium'); // 1 of 3
  assert.equal(res.contribution, 5);
  assert.equal(detectMissingEstimates([mk('M-9')], ctx).risks.length, 0);
});

// --- schedule lag ------------------------------------------------------------
test('schedule lag: compares elapsed time against completed points', () => {
  const late = { ...ctx, now: Date.parse('2026-11-27T09:00:00.000Z') }; // 11/14 days = 78.6%
  const issues = [mk('N-1', { points: 5, statusCategory: 'done' }), mk('N-2', { points: 15 })];
  const res = detectScheduleLag(issues, late);
  assert.equal(res.risks.length, 1);
  assert.equal(res.risks[0].severity, 'high');
  assert.equal(res.meta.done, 0.25);
  assert.equal(res.contribution, config.caps.scheduleLag);

  const onTrack = detectScheduleLag([mk('N-3', { statusCategory: 'done' }), mk('N-4')], late);
  assert.equal(onTrack.risks.length, 1, '50% done at 79% elapsed is still lagging');
  const early = detectScheduleLag(issues, { ...ctx, now: Date.parse('2026-11-17T09:00:00.000Z') });
  assert.equal(early.risks.length, 0);
  assert.equal(detectScheduleLag(issues, { ...ctx, sprint: null }).meta.skipped, 'no sprint dates');
});

test('humanDuration: days, hours and minutes', () => {
  assert.equal(humanDuration(7.14), '7.1 days');
  assert.equal(humanDuration(7.9, { whole: true }), '7 days');
  assert.equal(humanDuration(1), '1 day');
  assert.equal(humanDuration(0.25), '6 hours');
  assert.equal(humanDuration(0.02), '29 minutes');
});
