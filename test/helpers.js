import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeIssues, pickActiveSprint } from '../src/engine/index.js';
import { resolveFieldMap } from '../src/engine/fields.js';

const here = dirname(fileURLToPath(import.meta.url));

export const NOW = Date.parse('2026-11-20T12:00:00.000Z');

export function fixture(name) {
  return JSON.parse(readFileSync(join(here, 'fixtures', name), 'utf8'));
}

export const FIELD_MAP = resolveFieldMap(fixture('fields.json'));

/** Loads a search fixture and returns { raw, sprint, issues } like the service does. */
export function loadScenario(name) {
  const raw = fixture(name).issues;
  const sprint = pickActiveSprint(raw, FIELD_MAP.sprint);
  return { raw, sprint, issues: normalizeIssues(raw, FIELD_MAP, sprint) };
}

/** Minimal normalized issue for focused detector tests. */
export function mk(key, overrides = {}) {
  return {
    key,
    summary: `Summary ${key}`,
    issueType: 'Story',
    isSubtask: false,
    status: 'To Do',
    statusCategory: 'new',
    priority: 'Medium',
    priorityRank: 3,
    assignee: null,
    created: Date.parse('2026-11-10T10:00:00Z'),
    updated: Date.parse('2026-11-19T10:00:00Z'),
    statusChangedAt: null,
    points: 3,
    originalEstimateSec: null,
    flagged: false,
    links: [],
    sprints: [],
    addedToSprintAt: null,
    ...overrides,
  };
}

export const person = (id) => ({ accountId: id, displayName: id.toUpperCase() });
