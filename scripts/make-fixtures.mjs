// Regenerates test/fixtures/*.json: raw Jira REST v3 responses shaped like
// GET /rest/api/3/field and POST /rest/api/3/search/jql (expand=changelog).
// Usage: node scripts/make-fixtures.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures');
const SP = 'customfield_10020';
const PTS = 'customfield_10016';
const FLAG = 'customfield_10021';

const sprint42 = { id: 42, name: 'ENG Sprint 42', state: 'active', boardId: 7, goal: 'Checkout v2', startDate: '2026-11-16T09:00:00.000Z', endDate: '2026-11-30T09:00:00.000Z' };
const sprint41 = { id: 41, name: 'ENG Sprint 41', state: 'closed', boardId: 7, startDate: '2026-11-02T09:00:00.000Z', endDate: '2026-11-16T08:00:00.000Z', completeDate: '2026-11-16T08:30:00.000Z' };
const users = {
  a: { accountId: '5f-alice', displayName: 'Alice Kim' },
  b: { accountId: '5f-bob', displayName: 'Bob Diaz' },
  c: { accountId: '5f-cara', displayName: 'Cara Osei' },
};
const st = {
  todo: { name: 'To Do', statusCategory: { id: 2, key: 'new', name: 'To Do' } },
  prog: { name: 'In Progress', statusCategory: { id: 4, key: 'indeterminate', name: 'In Progress' } },
  review: { name: 'In Review', statusCategory: { id: 4, key: 'indeterminate', name: 'In Progress' } },
  done: { name: 'Done', statusCategory: { id: 3, key: 'done', name: 'Done' } },
};
const blocks = { id: '10000', name: 'Blocks', inward: 'is blocked by', outward: 'blocks' };
const relates = { id: '10003', name: 'Relates', inward: 'relates to', outward: 'relates to' };
const ref = (key, s) => ({ id: key.replace(/\D/g, ''), key, fields: { summary: `Linked ${key}`, status: st[s], priority: { name: 'Medium' }, issuetype: { name: 'Task', subtask: false } } });
const inward = (key, s, type = blocks) => ({ id: `l-${key}-in`, type, inwardIssue: ref(key, s) });
const outward = (key, s, type = blocks) => ({ id: `l-${key}-out`, type, outwardIssue: ref(key, s) });

let n = 10000;
function issue(key, o) {
  const fields = {
    summary: o.summary,
    status: st[o.status],
    priority: { name: o.priority || 'Medium' },
    assignee: o.assignee ? users[o.assignee] : null,
    issuetype: { name: o.type || 'Story', subtask: Boolean(o.subtask) },
    created: o.created || '2026-11-10T10:00:00.000+0000',
    updated: o.updated || '2026-11-19T15:00:00.000+0000',
    statuscategorychangedate: o.updated || '2026-11-17T10:00:00.000+0000',
    issuelinks: o.links || [],
    timeoriginalestimate: o.estimateSec ?? null,
    [PTS]: o.points ?? null,
    [SP]: o.sprints === undefined ? [sprint42] : o.sprints,
    [FLAG]: o.flagged ? [{ id: '10019', value: 'Impediment' }] : null,
  };
  return {
    id: String(n++),
    key,
    fields,
    changelog: { startAt: 0, maxResults: 100, total: (o.history || []).length, histories: o.history || [] },
  };
}
const addedToSprint = (when, from = '') => ({
  id: `h-${when}`,
  created: when,
  author: users.c,
  items: [{ field: 'Sprint', fieldtype: 'custom', fieldId: SP, from, fromString: '', to: from ? `${from}, 42` : '42', toString: 'ENG Sprint 42' }],
});

const risky = [
  issue('ENG-1', { summary: 'Payment provider webhook retries', status: 'prog', priority: 'High', assignee: 'a', points: 5, updated: '2026-11-13T09:00:00.000+0000', history: [addedToSprint('2026-11-14T16:00:00.000+0000', '41')], sprints: [sprint41, sprint42] }),
  issue('ENG-2', { summary: 'Checkout address form validation', status: 'todo', assignee: 'b', points: 3, links: [inward('ENG-3', 'prog')] }),
  issue('ENG-3', { summary: 'Tax calculation service', status: 'prog', assignee: 'b', points: 5, updated: '2026-11-19T11:00:00.000+0000', links: [inward('ENG-9', 'todo'), outward('ENG-2', 'todo'), outward('ENG-4', 'todo')] }),
  issue('ENG-4', { summary: 'Order summary page', status: 'todo', assignee: 'c', points: 2, links: [inward('ENG-3', 'prog'), outward('ENG-8', 'done', relates)] }),
  issue('ENG-5', { summary: 'Hotfix: duplicate charges on retry', status: 'todo', priority: 'Highest', type: 'Bug', points: 8, created: '2026-11-18T08:00:00.000+0000', history: [addedToSprint('2026-11-18T08:30:00.000+0000')] }),
  issue('ENG-6', { summary: 'Marketing banner copy', status: 'todo', priority: 'Low', assignee: 'a', created: '2026-11-19T10:00:00.000+0000' }),
  issue('ENG-7', { summary: 'Cart persistence across devices', status: 'review', assignee: 'a', points: 8, updated: '2026-11-19T17:00:00.000+0000' }),
  issue('ENG-8', { summary: 'Analytics events for checkout', status: 'done', assignee: 'c', points: 3, updated: '2026-11-18T12:00:00.000+0000' }),
  issue('ENG-10', { summary: 'Saved cards UI', status: 'todo', assignee: 'a', points: 5 }),
  issue('ENG-11', { summary: 'Accessibility audit fixes', status: 'todo', assignee: 'b', flagged: true }),
  issue('ENG-12', { summary: 'Write unit tests for tax service', status: 'todo', assignee: 'b', type: 'Sub-task', subtask: true }),
];

const ops = { ...sprint42, id: 77, name: 'OPS Sprint 9' };
const healthy = [
  issue('OPS-1', { summary: 'Rotate TLS certificates', status: 'done', assignee: 'a', points: 3, sprints: [ops] }),
  issue('OPS-2', { summary: 'Upgrade Postgres minor version', status: 'done', assignee: 'b', points: 5, sprints: [ops] }),
  issue('OPS-3', { summary: 'Alert on queue depth', status: 'prog', assignee: 'c', points: 3, updated: '2026-11-20T08:00:00.000+0000', sprints: [ops] }),
  issue('OPS-4', { summary: 'Runbook for failover', status: 'done', assignee: 'a', points: 2, sprints: [ops] }),
  issue('OPS-5', { summary: 'Dashboards for p99 latency', status: 'todo', assignee: 'b', points: 3, priority: 'High', sprints: [ops] }),
  issue('OPS-6', { summary: 'Remove legacy cron host', status: 'done', assignee: 'c', points: 2, links: [outward('OPS-5', 'todo', relates)], sprints: [ops] }),
];

const kanban = [
  issue('KAN-1', { summary: 'Support ticket triage', status: 'prog', assignee: 'a', updated: '2026-11-10T09:00:00.000+0000' }),
  issue('KAN-2', { summary: 'Fix login on Safari', status: 'todo', priority: 'Highest', type: 'Bug' }),
  issue('KAN-3', { summary: 'Docs typo', status: 'done', assignee: 'b' }),
];
for (const i of kanban) delete i.fields[SP];

const fields = [
  { id: 'summary', name: 'Summary', custom: false, schema: { type: 'string', system: 'summary' } },
  { id: 'status', name: 'Status', custom: false, schema: { type: 'status', system: 'status' } },
  { id: SP, name: 'Sprint', custom: true, schema: { type: 'array', items: 'json', custom: 'com.pyxis.greenhopper.jira:gh-sprint', customId: 10020 } },
  { id: PTS, name: 'Story point estimate', custom: true, schema: { type: 'number', custom: 'com.pyxis.greenhopper.jira:jsw-story-points', customId: 10016 } },
  { id: 'customfield_10028', name: 'Story Points', custom: true, schema: { type: 'number', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:float', customId: 10028 } },
  { id: FLAG, name: 'Flagged', custom: true, schema: { type: 'array', items: 'option', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:multicheckboxes', customId: 10021 } },
  { id: 'customfield_10099', name: 'Story Points', custom: true, schema: { type: 'string', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:textfield', customId: 10099 } },
];

const page = (issues) => ({ issues, isLast: true });
const write = (name, data) => writeFileSync(join(out, name), `${JSON.stringify(data, null, 2)}\n`);
write('fields.json', fields);
write('search-risky-sprint.json', page(risky));
write('search-healthy-sprint.json', page(healthy));
write('search-kanban-project.json', page(kanban));
console.log(`Fixtures written to ${out}`);
