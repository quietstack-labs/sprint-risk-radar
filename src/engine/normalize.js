// Converts raw Jira REST v3 issue JSON (from POST /rest/api/3/search/jql,
// optionally with expand=changelog) into a small, flat model the detectors use.
// Pure module: no Forge imports.

import { PRIORITY_RANK } from './config.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function toTime(value) {
  if (value === null || value === undefined || value === '') return null;
  const t = typeof value === 'number' ? value : Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

export function daysBetween(fromMs, toMs) {
  if (fromMs === null || toMs === null) return null;
  return (toMs - fromMs) / DAY_MS;
}

export function priorityRank(priority) {
  if (!priority || !priority.name) return 3;
  const rank = PRIORITY_RANK[String(priority.name).toLowerCase()];
  return rank || 3;
}

function asArray(v) {
  if (v === null || v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

/** Reads the first numeric value among candidate story-point fields. */
function readPoints(fields, pointFieldIds) {
  for (const id of pointFieldIds) {
    const v = fields[id];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function readSprints(fields, sprintFieldId) {
  if (!sprintFieldId) return [];
  return asArray(fields[sprintFieldId])
    .filter((s) => s && typeof s === 'object' && s.id !== undefined)
    .map((s) => ({
      id: Number(s.id),
      name: s.name || `Sprint ${s.id}`,
      state: s.state || null,
      startDate: s.startDate || null,
      endDate: s.endDate || null,
    }));
}

function readLinks(fields) {
  const links = [];
  for (const link of asArray(fields.issuelinks)) {
    const typeName = String(link?.type?.name || '').toLowerCase();
    const outwardLabel = String(link?.type?.outward || '').toLowerCase();
    const isBlockType = typeName === 'blocks' || outwardLabel === 'blocks';
    if (!isBlockType) continue;
    // In Jira's issue JSON, `outwardIssue` means: this issue -> (blocks) -> outwardIssue.
    // `inwardIssue` means: this issue <- (is blocked by) <- inwardIssue.
    if (link.outwardIssue) {
      links.push({
        direction: 'blocks',
        key: link.outwardIssue.key,
        statusCategory: link.outwardIssue.fields?.status?.statusCategory?.key || null,
      });
    }
    if (link.inwardIssue) {
      links.push({
        direction: 'blockedBy',
        key: link.inwardIssue.key,
        statusCategory: link.inwardIssue.fields?.status?.statusCategory?.key || null,
      });
    }
  }
  return links;
}

/** Earliest changelog time at which `sprintId` was added to the issue's Sprint field. */
export function findSprintAddedAt(changelog, sprintId) {
  if (!changelog || !Array.isArray(changelog.histories) || sprintId === null || sprintId === undefined) {
    return null;
  }
  const target = String(sprintId);
  let earliest = null;
  for (const history of changelog.histories) {
    for (const item of asArray(history.items)) {
      if (String(item.field || '').toLowerCase() !== 'sprint') continue;
      const toIds = String(item.to || '').split(',').map((s) => s.trim()).filter(Boolean);
      const fromIds = String(item.from || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (toIds.includes(target) && !fromIds.includes(target)) {
        const t = toTime(history.created);
        if (t !== null && (earliest === null || t < earliest)) earliest = t;
      }
    }
  }
  return earliest;
}

/**
 * Normalizes one raw issue.
 * @param {object} raw Jira issue JSON
 * @param {object} fieldMap { storyPoints: string[], sprint?: string, flagged?: string }
 * @param {object|null} sprint the sprint being analysed ({ id, startDate, endDate })
 */
export function normalizeIssue(raw, fieldMap = {}, sprint = null) {
  const f = raw.fields || {};
  const pointFieldIds = asArray(fieldMap.storyPoints);
  const sprints = readSprints(f, fieldMap.sprint);
  const flaggedValue = fieldMap.flagged ? f[fieldMap.flagged] : null;
  const flagged = Array.isArray(flaggedValue) ? flaggedValue.length > 0 : Boolean(flaggedValue);

  const created = toTime(f.created);
  let addedToSprintAt = null;
  if (sprint && sprint.id !== undefined && sprint.id !== null) {
    addedToSprintAt = findSprintAddedAt(raw.changelog, sprint.id);
    // No changelog entry: the issue was either created in the sprint or added at planning.
    if (addedToSprintAt === null) addedToSprintAt = created;
  }

  return {
    key: raw.key,
    summary: f.summary || '',
    issueType: f.issuetype?.name || 'Task',
    isSubtask: Boolean(f.issuetype?.subtask),
    status: f.status?.name || 'Unknown',
    statusCategory: f.status?.statusCategory?.key || 'new',
    priority: f.priority?.name || 'Medium',
    priorityRank: priorityRank(f.priority),
    assignee: f.assignee
      ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName || f.assignee.accountId }
      : null,
    created,
    updated: toTime(f.updated),
    statusChangedAt: toTime(f.statuscategorychangedate),
    points: readPoints(f, pointFieldIds),
    originalEstimateSec: typeof f.timeoriginalestimate === 'number' ? f.timeoriginalestimate : null,
    flagged,
    links: readLinks(f),
    sprints,
    addedToSprintAt,
  };
}

/**
 * Chooses the sprint to analyse: an explicit sprint id, else the first active sprint
 * found on the issues' Sprint field.
 */
export function pickActiveSprint(rawIssues, sprintFieldId, preferredSprintId = null) {
  if (!sprintFieldId) return null;
  const seen = new Map();
  for (const raw of rawIssues) {
    for (const s of readSprints(raw.fields || {}, sprintFieldId)) {
      if (!seen.has(s.id)) seen.set(s.id, s);
    }
  }
  if (preferredSprintId !== null && preferredSprintId !== undefined) {
    return seen.get(Number(preferredSprintId)) || null;
  }
  const active = [...seen.values()].filter((s) => s.state === 'active');
  if (active.length === 0) return null;
  // Prefer the sprint carrying the most issues.
  const counts = new Map(active.map((s) => [s.id, 0]));
  for (const raw of rawIssues) {
    for (const s of readSprints(raw.fields || {}, sprintFieldId)) {
      if (counts.has(s.id)) counts.set(s.id, counts.get(s.id) + 1);
    }
  }
  active.sort((a, b) => counts.get(b.id) - counts.get(a.id) || a.id - b.id);
  return active[0];
}

export function normalizeIssues(rawIssues, fieldMap = {}, sprint = null) {
  return asArray(rawIssues).map((raw) => normalizeIssue(raw, fieldMap, sprint));
}
