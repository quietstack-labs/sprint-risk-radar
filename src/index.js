// Forge entry points.
//   resolver           -> UI Kit project page + issue panel (invoke from @forge/bridge)
//   getSprintRisk      -> Rovo action / MCP tool "get-sprint-risk"
//   explainIssueRisk   -> Rovo action / MCP tool "explain-issue-risk"
//   suggestRebalance   -> Rovo action / MCP tool "suggest-rebalance"

import Resolver from '@forge/resolver';
import { fetchFieldMap, searchIssues } from './jira/client.js';
import { configFromEnv, createService, issueKeyFrom, projectKeyFrom } from './service.js';

// Optional threshold overrides via `forge variables set SRR_STALE_DAYS 1` etc.
const service = createService({ fetchFieldMap, searchIssues }, { config: configFromEnv(process.env) });

function toActionError(err) {
  if (err && err.userFacing) return { error: err.message };
  console.error('Sprint Risk Radar error', err);
  if (err && (err.status === 401 || err.status === 403)) {
    return { error: 'You do not have permission to read issues in this project.' };
  }
  return { error: 'Sprint Risk Radar could not analyse this project right now. Please try again.' };
}

// --- UI Kit resolver -------------------------------------------------------
const resolver = new Resolver();

resolver.define('getSprintRisk', async ({ payload, context }) => {
  try {
    const projectKey = payload?.projectKey || context?.extension?.project?.key;
    return { ok: true, report: await service.getSprintRisk({ projectKey, sprintId: payload?.sprintId }) };
  } catch (err) {
    return { ok: false, ...toActionError(err) };
  }
});

resolver.define('explainIssueRisk', async ({ payload, context }) => {
  try {
    const issueKey = payload?.issueKey || context?.extension?.issue?.key;
    const projectKey = context?.extension?.project?.key;
    return { ok: true, result: await service.explainIssueRisk({ issueKey, projectKey }) };
  } catch (err) {
    return { ok: false, ...toActionError(err) };
  }
});

export const handler = resolver.getDefinitions();

// --- Rovo actions / MCP tools ----------------------------------------------
// Payload: declared inputs as top-level keys, plus payload.context (Rovo) when available.

export async function getSprintRisk(payload) {
  try {
    const report = await service.getSprintRisk({ projectKey: projectKeyFrom(payload), sprintId: payload?.sprintId });
    // Trim for LLM consumption: keep explanations, drop bulky metadata.
    return {
      projectKey: report.projectKey,
      scope: report.scope,
      sprint: report.sprint,
      score: report.score,
      level: report.level,
      summary: report.summary,
      breakdown: report.breakdown.map(({ label, contribution, max, count }) => ({ label, contribution, max, count })),
      risks: report.risks.slice(0, 15).map(({ id, label, severity, title, explanation, action, issueKeys }) => ({
        id, label, severity, title, explanation, action, issueKeys,
      })),
      actions: report.actions,
      stats: report.stats,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function explainIssueRisk(payload) {
  try {
    return await service.explainIssueRisk({ issueKey: issueKeyFrom(payload), projectKey: payload?.projectKey });
  } catch (err) {
    return toActionError(err);
  }
}

export async function suggestRebalance(payload) {
  try {
    return await service.getRebalance({ projectKey: projectKeyFrom(payload), sprintId: payload?.sprintId });
  } catch (err) {
    return toActionError(err);
  }
}
