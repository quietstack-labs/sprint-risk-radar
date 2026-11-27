// Resolves site-specific custom field ids (Sprint, Story Points, Flagged) from
// the response of GET /rest/api/3/field. Pure module: no Forge imports.

const SPRINT_SCHEMA = 'com.pyxis.greenhopper.jira:gh-sprint';
const STORY_POINT_SCHEMAS = new Set(['com.pyxis.greenhopper.jira:jsw-story-points']);
const STORY_POINT_NAMES = new Set(['story points', 'story point estimate']);

export function resolveFieldMap(fieldList) {
  const map = { sprint: null, storyPoints: [], flagged: null };
  for (const field of Array.isArray(fieldList) ? fieldList : []) {
    const custom = field?.schema?.custom || '';
    const name = String(field?.name || '').toLowerCase();
    if (!map.sprint && custom === SPRINT_SCHEMA) map.sprint = field.id;
    if (STORY_POINT_SCHEMAS.has(custom) || (STORY_POINT_NAMES.has(name) && field?.schema?.type === 'number')) {
      if (!map.storyPoints.includes(field.id)) map.storyPoints.push(field.id);
    }
    if (!map.flagged && name === 'flagged' && field.custom) map.flagged = field.id;
  }
  return map;
}

/** Field ids to request from /rest/api/3/search/jql. */
export function searchFields(fieldMap) {
  const base = [
    'summary', 'status', 'priority', 'assignee', 'issuetype', 'created', 'updated',
    'statuscategorychangedate', 'issuelinks', 'timeoriginalestimate',
  ];
  return [...base, ...(fieldMap.storyPoints || []), fieldMap.sprint, fieldMap.flagged].filter(Boolean);
}

const KEY_RE = /^[A-Z][A-Z0-9_]{0,49}$/;
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]{0,49}-[1-9][0-9]{0,9}$/;

/** Validates user/LLM supplied keys before they reach JQL (prevents JQL injection). */
export function cleanProjectKey(value) {
  const key = String(value || '').trim().toUpperCase();
  return KEY_RE.test(key) ? key : null;
}

export function cleanIssueKey(value) {
  const key = String(value || '').trim().toUpperCase();
  return ISSUE_KEY_RE.test(key) ? key : null;
}

export function buildJql(projectKey, { sprintId = null, sprintMode = true } = {}) {
  const project = cleanProjectKey(projectKey);
  if (!project) throw new Error(`Invalid project key: ${projectKey}`);
  if (sprintMode) {
    const id = sprintId === null || sprintId === undefined ? null : Number.parseInt(sprintId, 10);
    const sprintClause = Number.isInteger(id) && id > 0 ? `sprint = ${id}` : 'sprint in openSprints()';
    return `project = "${project}" AND ${sprintClause} ORDER BY rank ASC`;
  }
  return `project = "${project}" AND (statusCategory != Done OR updated >= -14d) ORDER BY updated DESC`;
}
