import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MAP, fixture, loadScenario } from './helpers.js';
import { findSprintAddedAt, normalizeIssue, pickActiveSprint, priorityRank, toTime } from '../src/engine/normalize.js';
import { resolveFieldMap } from '../src/engine/fields.js';

test('resolveFieldMap finds sprint, numeric story point fields and flagged', () => {
  assert.deepEqual(FIELD_MAP, {
    sprint: 'customfield_10020',
    storyPoints: ['customfield_10016', 'customfield_10028'],
    flagged: 'customfield_10021',
  });
});

test('resolveFieldMap ignores non-number "Story Points" fields and bad input', () => {
  assert.ok(!FIELD_MAP.storyPoints.includes('customfield_10099'));
  assert.deepEqual(resolveFieldMap(null), { sprint: null, storyPoints: [], flagged: null });
});

test('normalizeIssue maps core fields from raw Jira JSON', () => {
  const { issues } = loadScenario('search-risky-sprint.json');
  const eng1 = issues.find((i) => i.key === 'ENG-1');
  assert.equal(eng1.summary, 'Payment provider webhook retries');
  assert.equal(eng1.statusCategory, 'indeterminate');
  assert.equal(eng1.priorityRank, 2);
  assert.equal(eng1.points, 5);
  assert.deepEqual(eng1.assignee, { accountId: '5f-alice', displayName: 'Alice Kim' });
  assert.equal(eng1.updated, Date.parse('2026-11-13T09:00:00.000Z'));
  assert.equal(eng1.sprints.length, 2);
});

test('normalizeIssue reads link direction correctly (inwardIssue = blocked by)', () => {
  const { issues } = loadScenario('search-risky-sprint.json');
  const eng3 = issues.find((i) => i.key === 'ENG-3');
  assert.deepEqual(
    eng3.links.map((l) => `${l.direction}:${l.key}`),
    ['blockedBy:ENG-9', 'blocks:ENG-2', 'blocks:ENG-4'],
  );
  const eng4 = issues.find((i) => i.key === 'ENG-4');
  // "Relates" links are ignored.
  assert.deepEqual(eng4.links.map((l) => l.key), ['ENG-3']);
});

test('normalizeIssue detects flagged impediments, subtasks and missing points', () => {
  const { issues } = loadScenario('search-risky-sprint.json');
  const eng11 = issues.find((i) => i.key === 'ENG-11');
  assert.equal(eng11.flagged, true);
  assert.equal(eng11.points, null);
  assert.equal(issues.find((i) => i.key === 'ENG-12').isSubtask, true);
  assert.equal(issues.find((i) => i.key === 'ENG-2').flagged, false);
});

test('findSprintAddedAt uses the earliest changelog entry that adds the sprint', () => {
  const changelog = {
    histories: [
      { created: '2026-11-18T10:00:00.000Z', items: [{ field: 'Sprint', from: '', to: '42' }] },
      { created: '2026-11-17T10:00:00.000Z', items: [{ field: 'Sprint', from: '41', to: '41, 42' }] },
      { created: '2026-11-16T10:00:00.000Z', items: [{ field: 'status', from: '1', to: '3' }] },
      { created: '2026-11-15T10:00:00.000Z', items: [{ field: 'Sprint', from: '42', to: '42, 43' }] },
    ],
  };
  assert.equal(findSprintAddedAt(changelog, 42), Date.parse('2026-11-17T10:00:00.000Z'));
  assert.equal(findSprintAddedAt(changelog, 99), null);
  assert.equal(findSprintAddedAt(undefined, 42), null);
});

test('addedToSprintAt falls back to created when there is no changelog entry', () => {
  const { issues } = loadScenario('search-risky-sprint.json');
  assert.equal(issues.find((i) => i.key === 'ENG-6').addedToSprintAt, Date.parse('2026-11-19T10:00:00.000Z'));
  assert.equal(issues.find((i) => i.key === 'ENG-5').addedToSprintAt, Date.parse('2026-11-18T08:30:00.000Z'));
  assert.equal(issues.find((i) => i.key === 'ENG-1').addedToSprintAt, Date.parse('2026-11-14T16:00:00.000Z'));
});

test('pickActiveSprint picks the active sprint, honours an explicit id, and handles no sprint', () => {
  const raw = fixture('search-risky-sprint.json').issues;
  assert.equal(pickActiveSprint(raw, FIELD_MAP.sprint).id, 42);
  assert.equal(pickActiveSprint(raw, FIELD_MAP.sprint, 41).name, 'ENG Sprint 41');
  assert.equal(pickActiveSprint(raw, FIELD_MAP.sprint, 999), null);
  assert.equal(pickActiveSprint(raw, null), null);
  assert.equal(pickActiveSprint(fixture('search-kanban-project.json').issues, FIELD_MAP.sprint), null);
});

test('kanban issues without a sprint field normalize cleanly', () => {
  const raw = fixture('search-kanban-project.json').issues[0];
  const issue = normalizeIssue(raw, FIELD_MAP, null);
  assert.deepEqual(issue.sprints, []);
  assert.equal(issue.addedToSprintAt, null);
});

test('priorityRank and toTime handle odd values', () => {
  assert.equal(priorityRank({ name: 'Highest' }), 1);
  assert.equal(priorityRank({ name: 'blocker' }), 1);
  assert.equal(priorityRank({ name: 'P-custom' }), 3);
  assert.equal(priorityRank(null), 3);
  assert.equal(toTime('not a date'), null);
  assert.equal(toTime(''), null);
  assert.equal(toTime(1000), 1000);
});
