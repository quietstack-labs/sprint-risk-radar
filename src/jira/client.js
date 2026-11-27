// Thin Jira REST adapter. The only module (with service.js) that imports Forge.
// All calls run asUser(), so results respect the invoking user's Jira permissions.

import api, { route } from '@forge/api';
import { resolveFieldMap, searchFields } from '../engine/fields.js';

const PAGE_SIZE = 100;
const MAX_PAGES = 5; // up to 500 issues per analysis

async function readJson(response, what) {
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const err = new Error(`${what} failed: HTTP ${response.status} ${text.slice(0, 300)}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

export async function fetchFieldMap() {
  const res = await api.asUser().requestJira(route`/rest/api/3/field`, {
    headers: { Accept: 'application/json' },
  });
  return resolveFieldMap(await readJson(res, 'Field lookup'));
}

/**
 * Enhanced JQL search (POST /rest/api/3/search/jql) with token pagination.
 * The legacy /rest/api/3/search endpoint is deprecated and not used.
 */
export async function searchIssues(jql, fieldMap, { withChangelog = true } = {}) {
  const issues = [];
  let nextPageToken;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = {
      jql,
      fields: searchFields(fieldMap),
      maxResults: PAGE_SIZE,
      ...(withChangelog ? { expand: 'changelog' } : {}),
      ...(nextPageToken ? { nextPageToken } : {}),
    };
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await readJson(res, 'JQL search');
    issues.push(...(data.issues || []));
    if (data.isLast || !data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }
  return issues;
}
