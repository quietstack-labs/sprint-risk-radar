// Sprint Risk Radar engine: pure functions, no Forge imports.
//   analyzeSprint   -> 0-100 risk score, ranked risks, suggested actions
//   explainIssue    -> why one issue is (or is not) risky
//   suggestRebalance-> concrete reassignment moves

import { mergeConfig } from './config.js';
import {
  DETECTORS,
  assigneeLoads,
  blockerDepth,
  buildBlockGraph,
  isInProgress,
  isOpen,
  issueWeight,
} from './detectors.js';
import { daysBetween } from './normalize.js';

export { DEFAULT_CONFIG, mergeConfig } from './config.js';
export { normalizeIssue, normalizeIssues, pickActiveSprint, findSprintAddedAt } from './normalize.js';

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

export const CATEGORY_LABELS = Object.freeze({
  blocked: 'Blocked / blocking chains',
  stale: 'Stale in-progress work',
  scheduleLag: 'Behind schedule',
  scopeCreep: 'Scope creep',
  unassignedHighPriority: 'Unassigned high-priority work',
  overload: 'Overloaded assignees',
  missingEstimates: 'Missing estimates',
});

export function riskLevel(score) {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'moderate';
  return 'low';
}

/**
 * @param {object} input
 * @param {object[]} input.issues normalized issues (see normalize.js)
 * @param {object|null} input.sprint { id, name, startDate, endDate } or null for Kanban/no sprint
 * @param {number} input.now epoch ms (injected so results are deterministic)
 * @param {object} [input.config] overrides for DEFAULT_CONFIG
 */
export function analyzeSprint({ issues, sprint = null, now = Date.now(), config: overrides = {} }) {
  const config = mergeConfig(overrides);
  const ctx = { now, sprint, config };
  const categories = DETECTORS.map((detect) => detect(issues, ctx));
  const score = Math.min(100, Math.round(categories.reduce((s, c) => s + c.contribution, 0)));

  const risks = categories
    .flatMap((c) => c.risks.map((r) => ({ ...r, label: CATEGORY_LABELS[r.category] })))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.weight - a.weight)
    .map((r, i) => ({ id: `R${i + 1}`, ...r, weight: Math.round(r.weight * 10) / 10 }));

  const open = issues.filter(isOpen);
  const stats = {
    totalIssues: issues.length,
    openIssues: open.length,
    inProgress: issues.filter(isInProgress).length,
    done: issues.length - open.length,
    totalPoints: issues.reduce((s, i) => s + issueWeight(i, config), 0),
    assignees: assigneeLoads(issues, config).length,
  };

  const level = riskLevel(score);
  const top = risks.slice(0, 3).map((r) => r.title);
  const summary =
    risks.length === 0
      ? `Risk score ${score}/100 (low). No delivery risks detected${sprint ? ` in ${sprint.name}` : ''}.`
      : `Risk score ${score}/100 (${level}). ${risks.length} risk${risks.length === 1 ? '' : 's'} found${sprint ? ` in ${sprint.name}` : ''}; biggest: ${top.join('; ')}.`;

  return {
    score,
    level,
    summary,
    sprint: sprint ? { id: sprint.id, name: sprint.name, startDate: sprint.startDate, endDate: sprint.endDate } : null,
    breakdown: categories.map((c) => ({
      category: c.category,
      label: CATEGORY_LABELS[c.category],
      contribution: c.contribution,
      max: c.max,
      count: c.risks.length,
      meta: c.meta,
    })),
    risks,
    actions: topActions(risks).slice(0, 7),
    rebalance: suggestRebalance(issues, overrides),
    stats,
    generatedAt: new Date(now).toISOString(),
  };
}

function dedupe(list) {
  return [...new Set(list)];
}

/**
 * One action per risk, in rank order, except that issues waiting on the same blocker share a
 * single "swarm on X" action, and a bottleneck already covered by that action is not repeated.
 */
export function topActions(risks) {
  const waitingOn = new Map();
  for (const r of risks) {
    if (r.category !== 'blocked' || !r.blocker) continue;
    if (!waitingOn.has(r.blocker)) waitingOn.set(r.blocker, []);
    waitingOn.get(r.blocker).push(r.issueKeys[0]);
  }
  const merged = new Set();
  const out = [];
  for (const r of risks) {
    const keys = r.blocker ? waitingOn.get(r.blocker) : null;
    if (keys && keys.length > 1) {
      if (merged.has(r.blocker)) continue;
      merged.add(r.blocker);
      out.push(`Swarm on ${r.blocker} first (it unblocks ${keys.join(', ')}); if it cannot land this sprint, descope ${keys.join(', ')} now rather than at the review.`);
    } else if (r.bottleneck && (merged.has(r.bottleneck) || (waitingOn.get(r.bottleneck) || []).length > 1)) {
      continue;
    } else {
      out.push(r.action);
    }
  }
  return dedupe(out);
}

/** Explains one issue's risk using a report from analyzeSprint plus raw facts. */
export function explainIssue({ issues, report, issueKey, now = Date.now(), config: overrides = {} }) {
  const config = mergeConfig(overrides);
  const key = String(issueKey || '').trim().toUpperCase();
  const issue = issues.find((i) => i.key.toUpperCase() === key);
  if (!issue) {
    return {
      issueKey: key,
      found: false,
      explanation: `${key} is not part of the analysed sprint/project scope.`,
      risks: [],
      actions: [],
    };
  }
  const related = report.risks.filter((r) => r.issueKeys.includes(issue.key));
  const { depth, blockers } = blockerDepth(issue.key, buildBlockGraph(issues));
  const facts = [
    `Status: ${issue.status}`,
    `Priority: ${issue.priority}`,
    `Assignee: ${issue.assignee ? issue.assignee.displayName : 'unassigned'}`,
    `Estimate: ${issue.points !== null ? `${issue.points} pts` : issue.originalEstimateSec !== null ? `${Math.round(issue.originalEstimateSec / 3600)}h` : 'none'}`,
  ];
  const idle = daysBetween(issue.updated, now);
  if (idle !== null) {
    const hours = Math.round(idle * 24);
    const days = Math.floor(idle);
    facts.push(`Last updated ${hours < 1 ? 'less than an hour' : hours < 24 ? `${hours} hour${hours === 1 ? '' : 's'}` : `${days} day${days === 1 ? '' : 's'}`} ago`);
  }
  if (depth > 0) facts.push(`Blocked by ${blockers.join(', ')} (chain depth ${depth})`);
  if (issue.flagged) facts.push('Flagged as impediment');

  const level = related.some((r) => r.severity === 'high') ? 'high' : related.length ? 'medium' : 'low';
  return {
    issueKey: issue.key,
    found: true,
    summary: issue.summary,
    level,
    facts,
    explanation: related.length
      ? `${issue.key} is at ${level} risk: ${related.map((r) => r.explanation).join(' ')}`
      : `${issue.key} shows no delivery-risk signals right now (threshold: stale after ${config.staleDays} days).`,
    risks: related.map(({ id, category, severity, title }) => ({ id, category, severity, title })),
    actions: dedupe(related.map((r) => r.action)),
  };
}

/**
 * Proposes reassignments: unassigned high-priority work goes to the least-loaded
 * person; overloaded people shed not-started, lowest-priority work first.
 */
export function suggestRebalance(issues, overrides = {}) {
  const config = mergeConfig(overrides);
  const loads = assigneeLoads(issues, config).map((l) => ({ ...l }));
  if (loads.length === 0) return { moves: [], loads: [], note: 'No assigned open work to rebalance.' };

  const mean = loads.reduce((s, l) => s + l.points, 0) / loads.length;
  const limit = Math.max(mean * config.overloadFactor, config.overloadMinPoints);
  const target = Math.max(mean, 1);
  const byId = new Map(loads.map((l) => [l.accountId, l]));
  const leastLoaded = (excludeId) =>
    loads.filter((l) => l.accountId !== excludeId).sort((a, b) => a.points - b.points)[0] || null;
  const moves = [];

  // 1. Unassigned high-priority issues first.
  const unassigned = issues
    .filter((i) => isOpen(i) && !i.assignee && i.priorityRank <= config.highPriorityRank)
    .sort((a, b) => a.priorityRank - b.priorityRank);
  for (const issue of unassigned) {
    const to = leastLoaded(null);
    if (!to) break;
    const w = issueWeight(issue, config);
    moves.push({
      issueKey: issue.key,
      from: null,
      to: { accountId: to.accountId, displayName: to.displayName },
      points: w,
      reason: `${issue.priority} priority and unassigned; ${to.displayName} has the lightest load (${round1(to.points)} open pts).`,
    });
    to.points += w;
  }

  // 2. Shed not-started work from overloaded people (points-overloaded only; needs 2+ people).
  if (loads.length >= 2) {
    for (const person of [...loads].sort((a, b) => b.points - a.points)) {
      if (person.points <= limit) continue;
      const sheddable = issues
        .filter((i) => i.assignee?.accountId === person.accountId && i.statusCategory === 'new')
        .sort((a, b) => b.priorityRank - a.priorityRank || issueWeight(b, config) - issueWeight(a, config));
      for (const issue of sheddable) {
        if (person.points <= target) break;
        const to = leastLoaded(person.accountId);
        const w = issueWeight(issue, config);
        if (!to || to.points + w > limit || to.points + w >= person.points) continue;
        moves.push({
          issueKey: issue.key,
          from: { accountId: person.accountId, displayName: person.displayName },
          to: { accountId: to.accountId, displayName: to.displayName },
          points: w,
          reason: `${person.displayName} is over capacity (${round1(person.points)} pts vs limit ${round1(limit)}); ${issue.key} is not started and ${issue.priority} priority.`,
        });
        person.points -= w;
        byId.get(to.accountId).points += w;
      }
    }
  }

  return {
    moves,
    loads: loads.map((l) => ({ accountId: l.accountId, displayName: l.displayName, pointsAfter: round1(l.points) })),
    note: moves.length ? `${moves.length} move(s) suggested. Nothing is changed in Jira automatically.` : 'Load is already balanced.',
  };
}

const round1 = (n) => Math.round(n * 10) / 10;
