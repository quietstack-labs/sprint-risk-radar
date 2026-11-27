// Offline demo: runs the risk engine on the fixture sprint and prints the report.
// Usage: npm run demo   (or: node scripts/demo.js healthy)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeSprint, normalizeIssues, pickActiveSprint } from '../src/engine/index.js';
import { resolveFieldMap } from '../src/engine/fields.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures');
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
const scenario = process.argv[2] === 'healthy' ? 'search-healthy-sprint.json' : 'search-risky-sprint.json';

const fieldMap = resolveFieldMap(read('fields.json'));
const raw = read(scenario).issues;
const sprint = pickActiveSprint(raw, fieldMap.sprint);
const report = analyzeSprint({ issues: normalizeIssues(raw, fieldMap, sprint), sprint, now: Date.parse('2026-11-20T12:00:00Z') });

console.log(`\n${report.summary}\n`);
for (const b of report.breakdown) console.log(`  ${b.label.padEnd(32)} ${String(b.contribution).padStart(5)} / ${b.max}`);
console.log('\nRisks:');
for (const r of report.risks) console.log(`  [${r.severity.toUpperCase()}] ${r.title}\n      ${r.explanation}\n      -> ${r.action}`);
console.log('\nRebalance:');
for (const m of report.rebalance.moves) console.log(`  ${m.issueKey}: ${m.from ? m.from.displayName : 'Unassigned'} -> ${m.to.displayName} (${m.reason})`);
console.log(`  ${report.rebalance.note}\n`);
