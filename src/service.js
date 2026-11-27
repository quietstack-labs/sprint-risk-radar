// Orchestration: fetch Jira data through an injected client, run the pure engine.
// No direct Forge imports, so it is unit-tested with a fake client.

import { analyzeSprint, explainIssue, normalizeIssues, pickActiveSprint, suggestRebalance } from './engine/index.js';
import { buildJql, cleanIssueKey, cleanProjectKey } from './engine/fields.js';

export function createService(client, { now = () => Date.now(), config = {} } = {}) {
  async function load(projectKeyInput, sprintIdInput) {
    const projectKey = cleanProjectKey(projectKeyInput);
    if (!projectKey) {
      throw new UserError('Please provide a valid Jira project key (for example "ENG").');
    }
    const fieldMap = await client.fetchFieldMap();
    let raw = [];
    let mode = 'sprint';
    if (fieldMap.sprint) {
      try {
        raw = await client.searchIssues(buildJql(projectKey, { sprintId: sprintIdInput, sprintMode: true }), fieldMap);
      } catch (err) {
        // 400 = Sprint field unusable for this project (e.g. team-managed Kanban); fall back.
        if (err.status !== 400) throw err;
        raw = [];
      }
    }
    if (raw.length === 0) {
      mode = 'project';
      raw = await client.searchIssues(buildJql(projectKey, { sprintMode: false }), fieldMap, { withChangelog: false });
    }
    const sprint = mode === 'sprint' ? pickActiveSprint(raw, fieldMap.sprint, sprintIdInput ?? null) : null;
    const issues = normalizeIssues(raw, fieldMap, sprint);
    return { projectKey, mode, sprint, issues, fieldMap };
  }

  async function getSprintRisk({ projectKey, sprintId } = {}) {
    const data = await load(projectKey, sprintId);
    const report = analyzeSprint({ issues: data.issues, sprint: data.sprint, now: now(), config });
    return { projectKey: data.projectKey, scope: data.mode, ...report };
  }

  async function explainIssueRisk({ issueKey, projectKey } = {}) {
    const key = cleanIssueKey(issueKey);
    if (!key) throw new UserError('Please provide a valid issue key (for example "ENG-42").');
    const data = await load(projectKey || key.split('-')[0]);
    const t = now();
    const report = analyzeSprint({ issues: data.issues, sprint: data.sprint, now: t, config });
    return {
      projectKey: data.projectKey,
      sprintScore: report.score,
      ...explainIssue({ issues: data.issues, report, issueKey: key, now: t, config }),
    };
  }

  async function getRebalance({ projectKey, sprintId } = {}) {
    const data = await load(projectKey, sprintId);
    return { projectKey: data.projectKey, sprint: data.sprint?.name || null, ...suggestRebalance(data.issues, config) };
  }

  return { getSprintRisk, explainIssueRisk, getRebalance };
}

export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
    this.userFacing = true;
  }
}

/** Resolves the project key from explicit input or the Rovo/Jira context. */
export function projectKeyFrom(payload = {}) {
  const ctx = payload.context || {};
  return (
    payload.projectKey ||
    ctx.jira?.projectKey ||
    ctx.projectKey ||
    ctx.extension?.project?.key ||
    (ctx.jira?.issueKey ? String(ctx.jira.issueKey).split('-')[0] : null) ||
    (ctx.issueKey ? String(ctx.issueKey).split('-')[0] : null) ||
    null
  );
}

export function issueKeyFrom(payload = {}) {
  const ctx = payload.context || {};
  return payload.issueKey || ctx.jira?.issueKey || ctx.issueKey || ctx.extension?.issue?.key || null;
}

const ENV_KEYS = {
  SRR_STALE_DAYS: 'staleDays',
  SRR_SCOPE_GRACE_HOURS: 'scopeCreepGraceHours',
  SRR_WIP_LIMIT: 'wipLimit',
  SRR_OVERLOAD_FACTOR: 'overloadFactor',
  SRR_OVERLOAD_MIN_POINTS: 'overloadMinPoints',
  SRR_FALLBACK_POINTS: 'fallbackPoints',
};

/** Reads optional numeric threshold overrides (set with `forge variables set`). */
export function configFromEnv(env = {}) {
  const config = {};
  for (const [name, key] of Object.entries(ENV_KEYS)) {
    if (env[name] === undefined || env[name] === '') continue;
    const value = Number(env[name]);
    if (Number.isFinite(value) && value >= 0) config[key] = value;
  }
  return config;
}
