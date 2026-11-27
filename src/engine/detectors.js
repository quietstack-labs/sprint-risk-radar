// Risk detectors. Each detector takes normalized issues plus a context
// ({ now, sprint, config }) and returns { category, risks, contribution }.
// `contribution` is the category's share of the 0-100 score, already capped.
// Pure module: no Forge imports.

import { daysBetween, toTime } from './normalize.js';

const HOUR_MS = 60 * 60 * 1000;

export const isOpen = (issue) => issue.statusCategory !== 'done';
export const isInProgress = (issue) => issue.statusCategory === 'indeterminate';
const round1 = (n) => Math.round(n * 10) / 10;

/** "7 days", "1 day", "5 hours", "40 minutes": readable at any threshold, including sub-day demo settings. */
export function humanDuration(days, { whole = false } = {}) {
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (days >= 1) return plural(whole ? Math.floor(days) : round1(days), 'day');
  if (days * 24 >= 1) return plural(whole ? Math.floor(days * 24) : round1(days * 24), 'hour');
  return plural(Math.max(1, Math.round(days * 1440)), 'minute');
}
const cap = (value, max) => Math.min(max, Math.max(0, value));

export function issueWeight(issue, config) {
  return typeof issue.points === 'number' ? issue.points : config.fallbackPoints;
}

function severityFor(ratio) {
  if (ratio >= 2) return 'high';
  if (ratio >= 1.4) return 'medium';
  return 'low';
}

// ---------------------------------------------------------------------------
// 1. Stale in-progress work
// ---------------------------------------------------------------------------
export function detectStale(issues, { now, config }) {
  const risks = [];
  for (const issue of issues) {
    if (!isInProgress(issue)) continue;
    const idleDays = daysBetween(issue.updated, now);
    if (idleDays === null || idleDays < config.staleDays) continue;
    const ratio = idleDays / config.staleDays;
    const severity = severityFor(ratio);
    risks.push({
      category: 'stale',
      severity,
      issueKeys: [issue.key],
      title: `${issue.key} has not moved for ${humanDuration(idleDays, { whole: true })}`,
      explanation: `"${issue.summary}" is ${issue.status} but has had no update for ${humanDuration(idleDays)} (threshold ${humanDuration(config.staleDays)}). Silent in-progress work is the most common early sign of a hidden blocker.`,
      action: issue.assignee
        ? `Ask ${issue.assignee.displayName} for a status check on ${issue.key} in stand-up; split it or flag it if it is stuck.`
        : `${issue.key} is in progress with no assignee: assign an owner or move it back to To Do.`,
      weight: severity === 'high' ? 8 : severity === 'medium' ? 6 : 4,
    });
  }
  return finish('stale', risks, config);
}

// ---------------------------------------------------------------------------
// 2. Blocked / blocking link chains (plus Jira "Flagged" impediments)
// ---------------------------------------------------------------------------

/** Builds blocker -> blocked edges from both link directions, de-duplicated. */
export function buildBlockGraph(issues) {
  const statusByKey = new Map();
  for (const issue of issues) statusByKey.set(issue.key, issue.statusCategory);
  for (const issue of issues) {
    for (const l of issue.links) {
      if (!statusByKey.has(l.key) && l.statusCategory) statusByKey.set(l.key, l.statusCategory);
    }
  }
  const edges = new Map(); // blocker -> Set(blocked)
  const add = (from, to) => {
    if (from === to) return;
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from).add(to);
  };
  for (const issue of issues) {
    for (const l of issue.links) {
      if (l.direction === 'blockedBy') add(l.key, issue.key);
      else if (l.direction === 'blocks') add(issue.key, l.key);
    }
  }
  return { edges, statusByKey };
}

/** Longest chain of unresolved blockers ending at `key` (0 = not blocked). Cycle-safe. */
export function blockerDepth(key, graph) {
  const { edges, statusByKey } = graph;
  const reverse = new Map();
  for (const [from, tos] of edges) {
    if (statusByKey.get(from) === 'done') continue; // resolved blockers do not block
    for (const to of tos) {
      if (!reverse.has(to)) reverse.set(to, []);
      reverse.get(to).push(from);
    }
  }
  const memo = new Map();
  const visit = (k, stack) => {
    if (memo.has(k)) return memo.get(k);
    if (stack.has(k)) return 0; // cycle: stop counting
    stack.add(k);
    let best = 0;
    for (const blocker of reverse.get(k) || []) best = Math.max(best, 1 + visit(blocker, stack));
    stack.delete(k);
    memo.set(k, best);
    return best;
  };
  return { depth: visit(key, new Set()), blockers: reverse.get(key) || [] };
}

export function detectBlocked(issues, { config }) {
  const graph = buildBlockGraph(issues);
  const risks = [];
  const inScope = new Set(issues.map((i) => i.key));

  for (const issue of issues) {
    if (!isOpen(issue)) continue;
    const { depth, blockers } = blockerDepth(issue.key, graph);
    if (depth === 0 && !issue.flagged) continue;
    const chain = depth >= 2;
    const severity = chain || issue.priorityRank <= config.highPriorityRank ? 'high' : 'medium';
    const reasons = [];
    if (blockers.length) reasons.push(`blocked by ${blockers.join(', ')}`);
    if (chain) reasons.push(`sits at the end of a ${depth}-deep blocker chain`);
    if (issue.flagged) reasons.push('is flagged as an impediment');
    const external = blockers.filter((k) => !inScope.has(k));
    risks.push({
      category: 'blocked',
      severity,
      issueKeys: [issue.key, ...blockers],
      title: chain ? `${issue.key} is stuck behind a ${depth}-level blocker chain` : `${issue.key} is blocked`,
      explanation: `"${issue.summary}" ${reasons.join(' and ')}.${external.length ? ` ${external.join(', ')} ${external.length === 1 ? 'is' : 'are'} outside this sprint, so nobody on the team may be driving ${external.length === 1 ? 'it' : 'them'}.` : ''}`,
      action: blockers.length
        ? `Swarm on ${blockers[0]} first (it unblocks ${issue.key}); if it cannot land this sprint, descope ${issue.key} now rather than at the review.`
        : `Resolve the impediment on ${issue.key} or move it out of the sprint.`,
      weight: severity === 'high' ? 9 : 6,
      blocker: blockers[0] || null,
    });
  }

  // Bottlenecks: one open issue blocking several open issues.
  for (const [blocker, blocked] of graph.edges) {
    if (graph.statusByKey.get(blocker) === 'done') continue;
    const openBlocked = [...blocked].filter((k) => graph.statusByKey.get(k) !== 'done');
    if (openBlocked.length < 2) continue;
    risks.push({
      category: 'blocked',
      severity: 'high',
      issueKeys: [blocker, ...openBlocked],
      title: `${blocker} is a bottleneck blocking ${openBlocked.length} issues`,
      explanation: `${blocker} blocks ${openBlocked.join(', ')}. Every day it slips delays all of them.`,
      action: `Make ${blocker} the team's top priority today and pair on it.`,
      weight: 5,
      bottleneck: blocker,
    });
  }
  return finish('blocked', risks, config);
}

// ---------------------------------------------------------------------------
// 3. Scope creep: issues added after the sprint started
// ---------------------------------------------------------------------------
export function detectScopeCreep(issues, { sprint, config }) {
  const start = sprint ? toTime(sprint.startDate) : null;
  if (start === null) return finish('scopeCreep', [], config, { skipped: 'no active sprint start date' });
  // A sprint whose start date was set in the past (backdated) gets all of its issues
  // "after" the start. Planning can't happen before the first issue joins the sprint, so the
  // baseline is the later of the start date and the earliest time any issue was added.
  const addTimes = issues.map((i) => i.addedToSprintAt).filter((t) => t !== null);
  const baseline = addTimes.length > 0 ? Math.max(start, Math.min(...addTimes)) : start;
  const cutoff = baseline + config.scopeCreepGraceHours * HOUR_MS;
  const added = issues.filter((i) => i.addedToSprintAt !== null && i.addedToSprintAt > cutoff);
  if (added.length === 0) return finish('scopeCreep', [], config);

  const total = issues.reduce((s, i) => s + issueWeight(i, config), 0);
  const addedLoad = added.reduce((s, i) => s + issueWeight(i, config), 0);
  const ratio = total > 0 ? addedLoad / total : 0;
  const severity = ratio >= 0.25 ? 'high' : ratio >= 0.1 ? 'medium' : 'low';
  const pct = Math.round(ratio * 100);
  const risk = {
    category: 'scopeCreep',
    severity,
    issueKeys: added.map((i) => i.key),
    title: `${added.length} issue${added.length === 1 ? '' : 's'} added after sprint start (${pct}% of load)`,
    explanation: `${added.map((i) => i.key).join(', ')} joined the sprint after it started, adding ${round1(addedLoad)} of ${round1(total)} points. The sprint commitment grew without anything being taken out.`,
    action: `For each added issue, agree a swap: remove an equal-sized, not-started issue, or explicitly accept the risk with the product owner.`,
    weight: 0,
  };
  // Contribution scales with the share of load that crept in: 40% creep hits the cap.
  risk.weight = cap((ratio / 0.4) * config.caps.scopeCreep, config.caps.scopeCreep);
  return finish('scopeCreep', [risk], config, { addedRatio: round1(ratio * 100) / 100 });
}

// ---------------------------------------------------------------------------
// 4. Unassigned high-priority work
// ---------------------------------------------------------------------------
export function detectUnassignedHighPriority(issues, { config }) {
  const risks = issues
    .filter((i) => isOpen(i) && !i.assignee && i.priorityRank <= config.highPriorityRank)
    .map((issue) => ({
      category: 'unassignedHighPriority',
      severity: issue.priorityRank === 1 ? 'high' : 'medium',
      issueKeys: [issue.key],
      title: `${issue.priority} priority ${issue.key} has no owner`,
      explanation: `"${issue.summary}" is ${issue.priority} priority and ${issue.status}, but nobody is assigned. High-priority work without an owner tends to be picked up last.`,
      action: `Assign ${issue.key} today (see suggested rebalance for who has capacity).`,
      weight: issue.priorityRank === 1 ? 8 : 5,
    }));
  return finish('unassignedHighPriority', risks, config);
}

// ---------------------------------------------------------------------------
// 5. Overloaded assignees
// ---------------------------------------------------------------------------
export function assigneeLoads(issues, config) {
  const loads = new Map();
  for (const issue of issues) {
    if (!isOpen(issue) || !issue.assignee) continue;
    const id = issue.assignee.accountId;
    if (!loads.has(id)) {
      loads.set(id, { accountId: id, displayName: issue.assignee.displayName, points: 0, issues: [], inProgress: 0 });
    }
    const entry = loads.get(id);
    entry.points += issueWeight(issue, config);
    entry.issues.push(issue.key);
    if (isInProgress(issue)) entry.inProgress += 1;
  }
  return [...loads.values()].sort((a, b) => b.points - a.points || a.displayName.localeCompare(b.displayName));
}

export function detectOverload(issues, { config }) {
  const loads = assigneeLoads(issues, config);
  if (loads.length === 0) return finish('overload', [], config);
  const mean = loads.reduce((s, l) => s + l.points, 0) / loads.length;
  const risks = [];
  for (const l of loads) {
    const pointsOver = loads.length >= 2 && l.points > mean * config.overloadFactor && l.points > config.overloadMinPoints;
    const wipOver = l.inProgress > config.wipLimit;
    if (!pointsOver && !wipOver) continue;
    const reasons = [];
    if (pointsOver) reasons.push(`${round1(l.points)} open points vs a team average of ${round1(mean)}`);
    if (wipOver) reasons.push(`${l.inProgress} issues in progress at once (WIP limit ${config.wipLimit})`);
    const severity = pointsOver && wipOver ? 'high' : 'medium';
    risks.push({
      category: 'overload',
      severity,
      issueKeys: l.issues,
      accountId: l.accountId,
      title: `${l.displayName} is overloaded`,
      explanation: `${l.displayName} holds ${reasons.join(' and ')}. Overloaded people become single points of failure near the sprint end.`,
      action: `Move not-started work from ${l.displayName} to someone with capacity (see suggest-rebalance) and finish in-progress items before starting new ones.`,
      weight: severity === 'high' ? 9 : 6,
    });
  }
  return finish('overload', risks, config, { teamMeanPoints: round1(mean) });
}

// ---------------------------------------------------------------------------
// 6. Missing estimates
// ---------------------------------------------------------------------------
export function detectMissingEstimates(issues, { config }) {
  const candidates = issues.filter((i) => isOpen(i) && !i.isSubtask);
  const missing = candidates.filter((i) => i.points === null && i.originalEstimateSec === null);
  if (missing.length === 0 || candidates.length === 0) return finish('missingEstimates', [], config);
  const ratio = missing.length / candidates.length;
  const risk = {
    category: 'missingEstimates',
    severity: ratio >= 0.4 ? 'high' : ratio >= 0.2 ? 'medium' : 'low',
    issueKeys: missing.map((i) => i.key),
    title: `${missing.length} of ${candidates.length} open issues have no estimate`,
    explanation: `${missing.map((i) => i.key).join(', ')} have neither story points nor an original estimate, so the sprint's real size is unknown and the other load figures are under-counted.`,
    action: `Run a 10-minute estimation pass on ${missing.slice(0, 5).map((i) => i.key).join(', ')}${missing.length > 5 ? ' and the rest' : ''}.`,
    weight: cap(ratio * config.caps.missingEstimates * 1.5, config.caps.missingEstimates),
  };
  return finish('missingEstimates', [risk], config, { missingRatio: Math.round(ratio * 100) / 100 });
}

// ---------------------------------------------------------------------------
// 7. Schedule lag: time elapsed vs work done
// ---------------------------------------------------------------------------
export function detectScheduleLag(issues, { now, sprint, config }) {
  const start = sprint ? toTime(sprint.startDate) : null;
  const end = sprint ? toTime(sprint.endDate) : null;
  if (start === null || end === null || end <= start || issues.length === 0) {
    return finish('scheduleLag', [], config, { skipped: 'no sprint dates' });
  }
  const elapsed = cap((now - start) / (end - start), 1);
  const total = issues.reduce((s, i) => s + issueWeight(i, config), 0);
  const done = issues.filter((i) => !isOpen(i)).reduce((s, i) => s + issueWeight(i, config), 0);
  const doneFraction = total > 0 ? done / total : 0;
  const lag = elapsed - doneFraction;
  const meta = { elapsed: Math.round(elapsed * 100) / 100, done: Math.round(doneFraction * 100) / 100 };
  if (lag < config.scheduleLagThreshold) return finish('scheduleLag', [], config, meta);
  const remainingDays = Math.max(0, daysBetween(now, end));
  const risk = {
    category: 'scheduleLag',
    severity: lag >= 0.35 ? 'high' : lag >= 0.25 ? 'medium' : 'low',
    issueKeys: [],
    title: `Sprint is ${Math.round(elapsed * 100)}% through but only ${Math.round(doneFraction * 100)}% done`,
    explanation: `${round1(total - done)} points remain with ${round1(remainingDays)} days left. At the current pace the sprint will not finish its commitment.`,
    action: `Agree today which not-started issues to descope, and stop starting new work until in-progress items close.`,
    weight: cap(((lag - config.scheduleLagThreshold) / 0.35) * config.caps.scheduleLag + 3, config.caps.scheduleLag),
  };
  return finish('scheduleLag', [risk], config, meta);
}

function finish(category, risks, config, meta = {}) {
  const raw = risks.reduce((s, r) => s + r.weight, 0);
  const contribution = round1(cap(raw, config.caps[category]));
  return { category, risks, contribution, max: config.caps[category], meta };
}

export const DETECTORS = [
  detectBlocked,
  detectStale,
  detectScheduleLag,
  detectScopeCreep,
  detectUnassignedHighPriority,
  detectOverload,
  detectMissingEstimates,
];
