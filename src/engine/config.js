// Default thresholds and weights for the risk engine.
// Pure module: no Forge imports, safe to unit test with plain Node.

export const DEFAULT_CONFIG = Object.freeze({
  // An in-progress issue with no update for this many days is "stale".
  staleDays: 3,
  // Issues added this many hours after sprint start count as scope creep
  // (grace window for sprint-planning stragglers).
  scopeCreepGraceHours: 12,
  // Priorities at or above this rank (1 = Highest, 2 = High) are "high priority".
  highPriorityRank: 2,
  // Assignee is overloaded if load > teamMean * overloadFactor AND load > overloadMinPoints.
  overloadFactor: 1.5,
  overloadMinPoints: 8,
  // Assignee is overloaded if they hold more than this many in-progress issues.
  wipLimit: 3,
  // Load used for an issue without an estimate.
  fallbackPoints: 3,
  // Schedule lag (elapsed fraction - done fraction) that starts to count as risk.
  scheduleLagThreshold: 0.15,
  // Maximum points each risk category may contribute to the 0-100 score.
  caps: Object.freeze({
    stale: 20,
    blocked: 25,
    scopeCreep: 15,
    unassignedHighPriority: 15,
    overload: 15,
    missingEstimates: 10,
    scheduleLag: 15,
  }),
});

export const PRIORITY_RANK = Object.freeze({
  highest: 1,
  blocker: 1,
  critical: 1,
  high: 2,
  major: 2,
  medium: 3,
  low: 4,
  minor: 4,
  lowest: 5,
  trivial: 5,
});

export function mergeConfig(overrides = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...overrides,
    caps: { ...DEFAULT_CONFIG.caps, ...(overrides.caps || {}) },
  };
}
