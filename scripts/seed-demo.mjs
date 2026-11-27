// Seeds a Jira Cloud Scrum project with a realistic "risky sprint" for demos and judging.
// Runs on YOUR machine with YOUR API token; it is not part of the Forge app.
//
//   JIRA_BASE_URL=https://your-site.atlassian.net \
//   JIRA_EMAIL=you@example.com JIRA_API_TOKEN=... PROJECT_KEY=SRR \
//   [BOARD_ID=1] [ASSIGNEES=accountId1,accountId2] node scripts/seed-demo.mjs
//
// Creates ~11 issues, "Blocks" links, a sprint that started 5 days ago, starts it,
// then adds 2 issues after the start. Scope creep counts additions made more than
// SRR_SCOPE_GRACE_HOURS (default 12) after planning, so those two only show as creep if you add
// them later or lower the grace window on a demo environment. Safe to re-run: it creates new issues.
import { resolveFieldMap } from '../src/engine/fields.js';

const { JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, PROJECT_KEY, BOARD_ID, ASSIGNEES } = process.env;
if (!JIRA_BASE_URL || !JIRA_EMAIL || !JIRA_API_TOKEN || !PROJECT_KEY) {
  console.error('Set JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN and PROJECT_KEY.');
  process.exit(1);
}
const base = JIRA_BASE_URL.replace(/\/+$/, '');
const auth = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64')}`;
const DAY = 86400000;

async function jira(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 400)}`);
    err.status = res.status;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

const me = await jira('GET', '/rest/api/3/myself');
const people = (ASSIGNEES ? ASSIGNEES.split(',').map((s) => s.trim()).filter(Boolean) : []).concat(me.accountId);
const [p1, p2 = p1, p3 = p2] = people; // works with 1-3 people
const fieldMap = resolveFieldMap(await jira('GET', '/rest/api/3/field'));
const pointsField = fieldMap.storyPoints[0];
console.log(`Signed in as ${me.displayName}. Story points field: ${pointsField || 'none found'}.`);

const doc = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

async function createIssue({ summary, type = 'Story', priority = 'Medium', assignee = null, points = null }) {
  const fields = {
    project: { key: PROJECT_KEY },
    summary,
    issuetype: { name: type },
    description: doc('Seeded by Sprint Risk Radar demo script.'),
    priority: { name: priority },
    ...(assignee ? { assignee: { accountId: assignee } } : {}),
  };
  let created;
  try {
    created = await jira('POST', '/rest/api/3/issue', { fields: { ...fields, ...(pointsField && points !== null ? { [pointsField]: points } : {}) } });
  } catch (err) {
    // Field not on the create screen (common for priority/points in team-managed projects): retry minimal.
    if (err.status !== 400) throw err;
    const { priority: _p, ...minimal } = fields;
    created = await jira('POST', '/rest/api/3/issue', { fields: minimal });
    await jira('PUT', `/rest/api/3/issue/${created.key}`, { fields: { priority: { name: priority } } }).catch(() => {});
    if (pointsField && points !== null) {
      await jira('PUT', `/rest/api/3/issue/${created.key}`, { fields: { [pointsField]: points } }).catch(() =>
        console.warn(`  could not set points on ${created.key}`),
      );
    }
  }
  console.log(`  created ${created.key}  ${summary}`);
  return created.key;
}

async function transition(key, categoryKey) {
  const { transitions } = await jira('GET', `/rest/api/3/issue/${key}/transitions`);
  const t = transitions.find((x) => x.to?.statusCategory?.key === categoryKey);
  if (!t) return console.warn(`  no transition to ${categoryKey} for ${key}`);
  await jira('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: t.id } });
}

/** Creates "blocker blocks blocked" and verifies direction (the API naming is easy to get backwards). */
async function block(blocker, blocked) {
  await jira('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: blocker }, outwardIssue: { key: blocked } });
  const issue = await jira('GET', `/rest/api/3/issue/${blocked}?fields=issuelinks`);
  const ok = issue.fields.issuelinks.some((l) => l.type.name === 'Blocks' && l.inwardIssue?.key === blocker);
  if (!ok) {
    const wrong = issue.fields.issuelinks.find((l) => l.type.name === 'Blocks' && l.outwardIssue?.key === blocker);
    if (wrong) await jira('DELETE', `/rest/api/3/issueLink/${wrong.id}`);
    await jira('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: blocked }, outwardIssue: { key: blocker } });
  }
  console.log(`  ${blocker} blocks ${blocked}`);
}

console.log('Creating sprint issues...');
const k = {};
k.webhook = await createIssue({ summary: 'Payment provider webhook retries', priority: 'High', assignee: p1, points: 5 });
k.address = await createIssue({ summary: 'Checkout address form validation', assignee: p2, points: 3 });
k.tax = await createIssue({ summary: 'Tax calculation service', assignee: p2, points: 5 });
k.summary = await createIssue({ summary: 'Order summary page', assignee: p3, points: 2 });
k.cart = await createIssue({ summary: 'Cart persistence across devices', assignee: p1, points: 8 });
k.analytics = await createIssue({ summary: 'Analytics events for checkout', assignee: p3, points: 3 });
k.cards = await createIssue({ summary: 'Saved cards UI', assignee: p1, points: 5 });
k.a11y = await createIssue({ summary: 'Accessibility audit fixes', assignee: p2 });
k.legal = await createIssue({ summary: 'Legal sign-off on new payment terms (outside the sprint)', type: 'Task', points: 2 });

console.log('Linking blockers...');
await block(k.legal, k.tax);
await block(k.tax, k.address);
await block(k.tax, k.summary);

console.log('Creating and starting the sprint (started 5 days ago, 14-day sprint)...');
let boardId = BOARD_ID;
if (!boardId) {
  const boards = await jira('GET', `/rest/agile/1.0/board?projectKeyOrId=${encodeURIComponent(PROJECT_KEY)}&type=scrum`);
  boardId = boards.values?.[0]?.id;
  if (!boardId) throw new Error('No Scrum board found for the project. Set BOARD_ID or create a Scrum project.');
}
const start = new Date(Date.now() - 5 * DAY).toISOString();
const end = new Date(Date.now() + 9 * DAY).toISOString();
const sprint = await jira('POST', '/rest/agile/1.0/sprint', { name: `${PROJECT_KEY} Demo Sprint ${new Date().toISOString().slice(0, 10)}`, originBoardId: Number(boardId), startDate: start, endDate: end, goal: 'Ship checkout v2' });
const planned = [k.webhook, k.address, k.tax, k.summary, k.cart, k.analytics, k.cards, k.a11y];
await jira('POST', `/rest/agile/1.0/sprint/${sprint.id}/issue`, { issues: planned });
await jira('POST', `/rest/agile/1.0/sprint/${sprint.id}`, { state: 'active', startDate: start, endDate: end });

console.log('Moving work along the board...');
await transition(k.webhook, 'indeterminate');
await transition(k.tax, 'indeterminate');
await transition(k.cart, 'indeterminate');
await transition(k.analytics, 'done');

console.log('Adding scope after the sprint started...');
const hotfix = await createIssue({ summary: 'Hotfix: duplicate charges on retry', type: 'Bug', priority: 'Highest', points: 8 });
const banner = await createIssue({ summary: 'Marketing banner copy', priority: 'Low', assignee: p1 });
await jira('POST', `/rest/agile/1.0/sprint/${sprint.id}/issue`, { issues: [hotfix, banner] });

console.log(`
Done. Sprint "${sprint.name}" (id ${sprint.id}) is active on board ${boardId}.
For a same-day demo, make "stale" fire without waiting 3 days:
  forge variables set SRR_STALE_DAYS 0.02   # ~30 minutes
  forge deploy
Then wait ~30 minutes, comment on ${k.cart} (so only ${k.webhook} and ${k.tax} look stale), and open
Jira > ${PROJECT_KEY} > Apps > Sprint Risk Radar.`);
