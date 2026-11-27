import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_MAP, NOW, fixture } from './helpers.js';
import { buildJql, cleanIssueKey, cleanProjectKey, searchFields } from '../src/engine/fields.js';
import { configFromEnv, createService, issueKeyFrom, projectKeyFrom } from '../src/service.js';

// --- input hygiene / JQL ------------------------------------------------------
test('cleanProjectKey / cleanIssueKey accept real keys and reject JQL injection', () => {
  assert.equal(cleanProjectKey(' eng '), 'ENG');
  assert.equal(cleanProjectKey('MY_PROJ2'), 'MY_PROJ2');
  assert.equal(cleanProjectKey('ENG" OR project = "HR'), null);
  assert.equal(cleanProjectKey(''), null);
  assert.equal(cleanProjectKey('1ENG'), null);
  assert.equal(cleanIssueKey('eng-42'), 'ENG-42');
  assert.equal(cleanIssueKey('ENG-0'), null);
  assert.equal(cleanIssueKey('ENG-1 OR 1=1'), null);
});

test('buildJql targets open sprints, an explicit sprint, or recent project work', () => {
  assert.equal(buildJql('eng'), 'project = "ENG" AND sprint in openSprints() ORDER BY rank ASC');
  assert.equal(buildJql('ENG', { sprintId: '42' }), 'project = "ENG" AND sprint = 42 ORDER BY rank ASC');
  assert.equal(buildJql('ENG', { sprintId: '42; drop' }), 'project = "ENG" AND sprint = 42 ORDER BY rank ASC');
  assert.equal(buildJql('ENG', { sprintId: 'abc' }), 'project = "ENG" AND sprint in openSprints() ORDER BY rank ASC');
  assert.match(buildJql('ENG', { sprintMode: false }), /statusCategory != Done/);
  assert.throws(() => buildJql('bad key!'), /Invalid project key/);
});

test('searchFields requests system fields plus resolved custom fields', () => {
  const f = searchFields(FIELD_MAP);
  for (const id of ['summary', 'status', 'issuelinks', 'customfield_10016', 'customfield_10020', 'customfield_10021']) {
    assert.ok(f.includes(id), id);
  }
  assert.ok(!searchFields({ storyPoints: [] }).includes(null));
});

// --- service with a fake Jira client -----------------------------------------
function fakeClient({ sprintIssues, projectIssues = [], sprintError = null, fields = fixture('fields.json') } = {}) {
  const calls = [];
  return {
    calls,
    async fetchFieldMap() {
      const { resolveFieldMap } = await import('../src/engine/fields.js');
      return resolveFieldMap(fields);
    },
    async searchIssues(jql, fieldMap, opts = {}) {
      calls.push({ jql, opts });
      if (/openSprints|sprint = /.test(jql)) {
        if (sprintError) throw sprintError;
        return sprintIssues;
      }
      return projectIssues;
    },
  };
}

const risky = () => fixture('search-risky-sprint.json').issues;
const kanban = () => fixture('search-kanban-project.json').issues;

test('service.getSprintRisk analyses the active sprint', async () => {
  const client = fakeClient({ sprintIssues: risky() });
  const svc = createService(client, { now: () => NOW });
  const report = await svc.getSprintRisk({ projectKey: 'eng' });
  assert.equal(report.projectKey, 'ENG');
  assert.equal(report.scope, 'sprint');
  assert.equal(report.score, 65);
  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].opts.withChangelog, undefined, 'sprint search uses changelog (default true)');
});

test('service falls back to project scope when no sprint issues exist', async () => {
  const client = fakeClient({ sprintIssues: [], projectIssues: kanban() });
  const report = await createService(client, { now: () => NOW }).getSprintRisk({ projectKey: 'KAN' });
  assert.equal(report.scope, 'project');
  assert.equal(report.sprint, null);
  assert.equal(client.calls.length, 2);
  assert.equal(client.calls[1].opts.withChangelog, false);
});

test('service falls back on HTTP 400 from sprint JQL but rethrows other errors', async () => {
  const bad = Object.assign(new Error('400'), { status: 400 });
  const client = fakeClient({ sprintIssues: [], projectIssues: kanban(), sprintError: bad });
  const report = await createService(client, { now: () => NOW }).getSprintRisk({ projectKey: 'KAN' });
  assert.equal(report.scope, 'project');

  const denied = Object.assign(new Error('403'), { status: 403 });
  const svc = createService(fakeClient({ sprintError: denied }), { now: () => NOW });
  await assert.rejects(svc.getSprintRisk({ projectKey: 'ENG' }), (err) => err.status === 403);
});

test('service skips sprint search on sites without a Sprint field', async () => {
  const fields = fixture('fields.json').filter((f) => f.name !== 'Sprint');
  const client = fakeClient({ projectIssues: kanban(), fields });
  const report = await createService(client, { now: () => NOW }).getSprintRisk({ projectKey: 'KAN' });
  assert.equal(report.scope, 'project');
  assert.equal(client.calls.length, 1);
});

test('service rejects invalid keys with user-facing errors', async () => {
  const svc = createService(fakeClient({ sprintIssues: risky() }), { now: () => NOW });
  await assert.rejects(svc.getSprintRisk({ projectKey: 'x" OR 1=1' }), (err) => err.userFacing === true);
  await assert.rejects(svc.getSprintRisk({}), (err) => err.userFacing === true);
  await assert.rejects(svc.explainIssueRisk({ issueKey: 'nope' }), (err) => err.userFacing === true);
});

test('service.explainIssueRisk derives the project from the issue key', async () => {
  const client = fakeClient({ sprintIssues: risky() });
  const res = await createService(client, { now: () => NOW }).explainIssueRisk({ issueKey: 'ENG-1' });
  assert.equal(res.projectKey, 'ENG');
  assert.equal(res.sprintScore, 65);
  assert.equal(res.found, true);
  assert.ok(res.risks.some((r) => r.category === 'stale'));
  assert.match(client.calls[0].jql, /project = "ENG"/);
});

test('service.getRebalance returns moves and sprint name', async () => {
  const res = await createService(fakeClient({ sprintIssues: risky() }), { now: () => NOW }).getRebalance({ projectKey: 'ENG' });
  assert.equal(res.sprint, 'ENG Sprint 42');
  assert.equal(res.moves.length, 2);
});

test('projectKeyFrom / issueKeyFrom read explicit inputs and Rovo/Jira contexts', () => {
  assert.equal(projectKeyFrom({ projectKey: 'ENG' }), 'ENG');
  assert.equal(projectKeyFrom({ context: { jira: { projectKey: 'OPS' } } }), 'OPS');
  assert.equal(projectKeyFrom({ context: { jira: { issueKey: 'APP-7' } } }), 'APP');
  assert.equal(projectKeyFrom({ context: { extension: { project: { key: 'WEB' } } } }), 'WEB');
  assert.equal(projectKeyFrom({}), null);
  assert.equal(projectKeyFrom(), null);
  assert.equal(issueKeyFrom({ context: { jira: { issueKey: 'APP-7' } } }), 'APP-7');
  assert.equal(issueKeyFrom({ issueKey: 'ENG-1', context: { jira: { issueKey: 'APP-7' } } }), 'ENG-1');
});

test('configFromEnv reads numeric overrides and ignores junk', () => {
  assert.deepEqual(configFromEnv({ SRR_STALE_DAYS: '1', SRR_SCOPE_GRACE_HOURS: '0', SRR_WIP_LIMIT: 'abc', SRR_OVERLOAD_FACTOR: '-2', OTHER: '5' }), {
    staleDays: 1,
    scopeCreepGraceHours: 0,
  });
  assert.deepEqual(configFromEnv(), {});
});

test('service passes config overrides to the engine', async () => {
  const base = await createService(fakeClient({ sprintIssues: risky() }), { now: () => NOW }).getSprintRisk({ projectKey: 'ENG' });
  const strict = await createService(fakeClient({ sprintIssues: risky() }), { now: () => NOW, config: { staleDays: 0.5 } }).getSprintRisk({ projectKey: 'ENG' });
  const stale = (r) => r.risks.filter((x) => x.category === 'stale').length;
  assert.ok(stale(strict) > stale(base));
});
