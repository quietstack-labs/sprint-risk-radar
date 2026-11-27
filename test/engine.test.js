import test from 'node:test';
import assert from 'node:assert/strict';
import { NOW, loadScenario, mk, person } from './helpers.js';
import { analyzeSprint, explainIssue, riskLevel, suggestRebalance, topActions } from '../src/engine/index.js';

test('risky fixture: scores high with every risk category present', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const report = analyzeSprint({ issues, sprint, now: NOW });
  assert.equal(report.score, 65);
  assert.equal(report.level, 'high');
  assert.equal(report.sprint.name, 'ENG Sprint 42');
  const categories = new Set(report.risks.map((r) => r.category));
  for (const c of ['blocked', 'stale', 'scopeCreep', 'unassignedHighPriority', 'overload', 'missingEstimates', 'scheduleLag']) {
    assert.ok(categories.has(c), `expected category ${c}`);
  }
  const sum = report.breakdown.reduce((s, b) => s + b.contribution, 0);
  assert.equal(report.score, Math.round(sum));
  for (const b of report.breakdown) assert.ok(b.contribution <= b.max);
});

test('risky fixture: risks are ranked high > medium > low and carry explanations + actions', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const { risks, actions, summary } = analyzeSprint({ issues, sprint, now: NOW });
  const order = { high: 0, medium: 1, low: 2 };
  for (let i = 1; i < risks.length; i += 1) assert.ok(order[risks[i - 1].severity] <= order[risks[i].severity]);
  assert.equal(risks[0].id, 'R1');
  for (const r of risks) {
    assert.ok(r.explanation.length > 20);
    assert.ok(r.action.length > 10);
    assert.ok(r.label);
  }
  assert.ok(actions.length >= 3 && actions.length <= 7);
  assert.equal(new Set(actions).size, actions.length);
  assert.match(summary, /^Risk score 65\/100 \(high\)\. \d+ risks found in ENG Sprint 42; biggest: ENG-2/);
});

test('risky fixture: specific findings are correct', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const { risks } = analyzeSprint({ issues, sprint, now: NOW });
  const find = (cat, pred = () => true) => risks.filter((r) => r.category === cat && pred(r));
  assert.deepEqual(find('stale').map((r) => r.issueKeys[0]), ['ENG-1']);
  assert.deepEqual(find('scopeCreep')[0].issueKeys, ['ENG-5', 'ENG-6'], 'ENG-1 carried over before start is not creep');
  assert.deepEqual(find('unassignedHighPriority').map((r) => r.issueKeys[0]), ['ENG-5']);
  assert.equal(find('overload')[0].accountId, '5f-alice');
  assert.deepEqual(find('missingEstimates')[0].issueKeys, ['ENG-6', 'ENG-11'], 'subtask ENG-12 excluded');
  assert.ok(find('blocked', (r) => /ENG-3 is a bottleneck blocking 2 issues/.test(r.title)).length === 1);
  assert.ok(find('blocked', (r) => r.issueKeys[0] === 'ENG-2' && /2-level/.test(r.title)).length === 1);
  assert.ok(find('blocked', (r) => r.issueKeys[0] === 'ENG-11').length === 1, 'flagged issue counts as blocked');
});

test('healthy fixture: scores 0 / low with no risks', () => {
  const { issues, sprint } = loadScenario('search-healthy-sprint.json');
  const report = analyzeSprint({ issues, sprint, now: NOW });
  assert.equal(report.score, 0);
  assert.equal(report.level, 'low');
  assert.equal(report.risks.length, 0);
  assert.match(report.summary, /No delivery risks detected in OPS Sprint 9/);
  assert.equal(report.rebalance.moves.length, 0);
});

test('kanban fixture (no sprint): still flags stale + unassigned work, skips sprint-only signals', () => {
  const { issues, sprint } = loadScenario('search-kanban-project.json');
  assert.equal(sprint, null);
  const report = analyzeSprint({ issues, sprint, now: NOW });
  assert.equal(report.sprint, null);
  const cats = report.risks.map((r) => r.category);
  assert.ok(cats.includes('stale'));
  assert.ok(cats.includes('unassignedHighPriority'));
  assert.ok(!cats.includes('scopeCreep'));
  assert.ok(!cats.includes('scheduleLag'));
  assert.equal(report.breakdown.find((b) => b.category === 'scopeCreep').meta.skipped, 'no active sprint start date');
});

test('analysis is deterministic for the same input and now', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const a = analyzeSprint({ issues, sprint, now: NOW });
  const b = analyzeSprint({ issues, sprint, now: NOW });
  assert.deepEqual(a, b);
  assert.equal(a.generatedAt, '2026-11-20T12:00:00.000Z');
});

test('score is capped at 100 and empty input scores 0', () => {
  const start = Date.parse('2026-11-01T00:00:00Z');
  const s = { id: 9, name: 'S9', startDate: '2026-11-01T00:00:00Z', endDate: '2026-11-21T00:00:00Z' };
  const issues = [];
  for (let i = 0; i < 30; i += 1) {
    issues.push(
      mk(`Z-${i}`, {
        statusCategory: 'indeterminate',
        updated: start,
        priorityRank: 1,
        priority: 'Highest',
        points: null,
        addedToSprintAt: i === 0 ? start - 86400000 : start + 10 * 86400000,
        assignee: i % 10 === 0 ? person('busy') : null,
        links: [{ direction: 'blockedBy', key: `Z-${i + 1}`, statusCategory: 'indeterminate' }],
      }),
    );
  }
  const report = analyzeSprint({ issues, sprint: s, now: Date.parse('2026-11-20T00:00:00Z') });
  assert.equal(report.score, 100);
  assert.equal(report.level, 'critical');
  assert.equal(analyzeSprint({ issues: [], sprint: null, now: NOW }).score, 0);
});

test('config overrides change the result', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const strict = analyzeSprint({ issues, sprint, now: NOW, config: { staleDays: 1 } });
  const base = analyzeSprint({ issues, sprint, now: NOW });
  assert.ok(strict.risks.filter((r) => r.category === 'stale').length > base.risks.filter((r) => r.category === 'stale').length);
});

test('riskLevel boundaries', () => {
  assert.deepEqual([0, 24, 25, 49, 50, 74, 75, 100].map(riskLevel), ['low', 'low', 'moderate', 'moderate', 'high', 'high', 'critical', 'critical']);
});

test('explainIssue: explains a risky issue with facts and actions', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const report = analyzeSprint({ issues, sprint, now: NOW });
  const res = explainIssue({ issues, report, issueKey: 'eng-2', now: NOW });
  assert.equal(res.found, true);
  assert.equal(res.issueKey, 'ENG-2');
  assert.equal(res.level, 'high');
  assert.ok(res.facts.includes('Blocked by ENG-3 (chain depth 2)'));
  assert.ok(res.facts.includes('Assignee: Bob Diaz'));
  assert.ok(res.actions.some((a) => /ENG-3/.test(a)));
  assert.ok(res.risks.length >= 2, 'its own chain risk and the ENG-3 bottleneck');
});

test('explainIssue: healthy and unknown issues', () => {
  const { issues, sprint } = loadScenario('search-risky-sprint.json');
  const report = analyzeSprint({ issues, sprint, now: NOW });
  const done = explainIssue({ issues, report, issueKey: 'ENG-8', now: NOW });
  assert.equal(done.level, 'low');
  assert.match(done.explanation, /no delivery-risk signals/);
  const missing = explainIssue({ issues, report, issueKey: 'ENG-404', now: NOW });
  assert.equal(missing.found, false);
  assert.match(missing.explanation, /not part of the analysed/);
});

test('suggestRebalance: assigns unassigned high-priority work and sheds load from the overloaded person', () => {
  const { issues } = loadScenario('search-risky-sprint.json');
  const plan = suggestRebalance(issues);
  assert.deepEqual(
    plan.moves.map((m) => [m.issueKey, m.from && m.from.displayName, m.to.displayName]),
    [['ENG-5', null, 'Cara Osei'], ['ENG-6', 'Alice Kim', 'Cara Osei']],
  );
  assert.match(plan.note, /Nothing is changed in Jira/);
  const alice = plan.loads.find((l) => l.displayName === 'Alice Kim');
  assert.equal(alice.pointsAfter, 18);
});

test('suggestRebalance: never moves in-progress work and handles empty teams', () => {
  const ann = person('ann');
  const bo = person('bo');
  const issues = [
    mk('P-1', { assignee: ann, points: 13, statusCategory: 'indeterminate' }),
    mk('P-2', { assignee: ann, points: 8, statusCategory: 'indeterminate' }),
    mk('P-3', { assignee: bo, points: 1 }),
  ];
  assert.equal(suggestRebalance(issues).moves.length, 0);
  assert.equal(suggestRebalance([]).note, 'No assigned open work to rebalance.');
});

test('topActions: issues waiting on the same blocker share one swarm action', () => {
  const risks = [
    { category: 'blocked', issueKeys: ['A-2', 'A-3'], blocker: 'A-3', action: 'Swarm on A-3 first (it unblocks A-2)' },
    { category: 'blocked', issueKeys: ['A-4', 'A-3'], blocker: 'A-3', action: 'Swarm on A-3 first (it unblocks A-4)' },
    { category: 'unassignedHighPriority', issueKeys: ['A-9'], action: 'Assign A-9 today.' },
    { category: 'blocked', issueKeys: ['A-3', 'A-2', 'A-4'], bottleneck: 'A-3', action: 'Make A-3 the top priority.' },
    { category: 'blocked', issueKeys: ['A-3', 'A-1'], blocker: 'A-1', action: 'Swarm on A-1 first (it unblocks A-3)' },
  ];
  assert.deepEqual(topActions(risks), [
    'Swarm on A-3 first (it unblocks A-2, A-4); if it cannot land this sprint, descope A-2, A-4 now rather than at the review.',
    'Assign A-9 today.',
    'Swarm on A-1 first (it unblocks A-3)',
  ]);
});
