# Sprint Risk Radar

**Know on day 3 what your sprint review will tell you on day 10.**

Sprint Risk Radar is an Atlassian Forge app for Jira. It reads the active sprint, finds the
signals that usually show up only at the retro (stale tickets, blocker chains, scope creep,
work with no owner, overloaded people, missing estimates), turns them into a **0-100 delivery
risk score**, and tells the team **what to do about each one today**.

You can use it in three places:

| Surface | Forge module | What you get |
|---|---|---|
| Jira project page | `jira:projectPage` (UI Kit) | Score, ranked risk list, top actions, rebalance table, score breakdown |
| Jira issue panel | `jira:issuePanel` (UI Kit) | Why *this* issue is risky and what to do next |
| Rovo chat | `rovo:agent` "Sprint Risk Coach" | Ask "How risky is our sprint?" or "Who is overloaded?" |
| Any MCP client | `rovo:mcp` | The same 3 tools for Claude, Cursor, VS Code and other agents through the Atlassian MCP server, plus [`skill.md`](skill.md) |

## The problem

Sprints rarely fail all at once. They fail through small signals nobody adds up:

- a ticket that has been "In Progress" for a week without a comment,
- a story blocked by a task that is blocked by a ticket in another team's backlog,
- a hotfix that slipped into the sprint on Wednesday without anything leaving,
- a Highest-priority bug with no assignee,
- one engineer holding 40% of the remaining points.

Jira has all of this data. Nobody has time to query it every morning. Scrum masters find out
at the review, when it is too late to descope well.

## Who it's for

- **Scrum masters and delivery leads** who run stand-ups and need a 30-second risk read.
- **Engineering managers** who want to see overload and bottlenecks before people burn out.
- **Developers** who want to know which blocker to swarm on first.
- **AI agents** (Rovo, Claude, Cursor...) that need a reliable, explainable "sprint health" tool
  instead of guessing from raw JQL.

## How it works

```
Jira REST API (asUser)                 Pure risk engine (src/engine, no Forge imports)
 GET  /rest/api/3/field   ──► resolveFieldMap  (Sprint / Story Points / Flagged field ids)
 POST /rest/api/3/search/jql ─► normalizeIssues ─► 7 detectors ─► score + ranked risks + actions
      (expand=changelog)                                        └► suggestRebalance
                         │
         ┌───────────────┼──────────────────┬───────────────────────┐
   UI Kit project page   UI Kit issue panel   Rovo agent actions    rovo:mcp tools
```

1. The app looks up the site's custom field ids (Sprint, Story Points, Flagged).
2. It runs `project = KEY AND sprint in openSprints()` with the enhanced JQL search endpoint
   `POST /rest/api/3/search/jql` (token pagination, changelog expanded). If the project has
   no active sprint (Kanban), it falls back to open and recently updated project issues.
3. Raw issues are normalized and passed to seven detectors. Each finding has a severity, the
   affected issue keys, a plain-English explanation and a concrete next action:

| Signal | Rule (defaults, configurable) | Max points |
|---|---|---|
| Blocked / blocking chains | open issue blocked by unresolved issue or flagged; chain depth ≥ 2 and bottlenecks (one issue blocking ≥ 2) ranked high; blockers outside the sprint called out | 25 |
| Stale in-progress work | in-progress with no update for ≥ 3 days; severity scales with idle time | 20 |
| Behind schedule | % of sprint time elapsed minus % of points done ≥ 15 percentage points | 15 |
| Scope creep | issues added to the sprint > 12 h after start (from the Sprint changelog), weighted by points | 15 |
| Unassigned high-priority | open Highest/High issues with no assignee | 15 |
| Overloaded assignees | open points > 1.5 × team mean (and > 8), or > 3 issues in progress | 15 |
| Missing estimates | open, non-subtask issues with neither story points nor time estimate | 10 |

The score is the capped sum (0-100): **0-24 low, 25-49 moderate, 50-74 high, 75+ critical**.
Every number in the UI can be traced to an issue key and a rule, so the score is explainable,
not a black box.

4. `suggestRebalance` proposes moves: unassigned high-priority work goes to the person with the
   most capacity, and overloaded people shed **not-started**, lowest-priority work first. It
   never touches in-progress work and **never writes to Jira**. The app is read-only
   (`read:jira-work` only).

## Rovo agent and MCP tools

| Action / tool key | Inputs | Returns |
|---|---|---|
| `get-sprint-risk` | `projectKey?`, `sprintId?` | score, level, summary, breakdown, top 15 risks with explanations and actions, stats |
| `explain-issue-risk` | `issueKey`, `projectKey?` | risk level, facts, explanation and actions for one issue |
| `suggest-rebalance` | `projectKey?`, `sprintId?` | proposed moves with reasons, load after moves |

All three are `actionVerb: GET` (read-only), run as the invoking user, and respect Jira
permissions. Inputs are validated before they reach JQL (no JQL injection from LLM inputs).
The same action modules are used by the Rovo agent and exposed through `rovo:mcp`, so an
external agent gets exactly the same, tested behaviour. See [`skill.md`](skill.md) for the
agent playbook.

## Screenshots

> _Placeholders: add after the first deploy (see SUBMIT.md, "Capture screenshots")._
>
> - `docs/screenshot-project-page.png`: score card, top actions and risk list
> - `docs/screenshot-issue-panel.png`: issue panel on a blocked issue
> - `docs/screenshot-rovo-agent.png`: Sprint Risk Coach answering "How risky is our sprint?"
> - `docs/screenshot-mcp-client.png`: an MCP client calling `get-sprint-risk`

Offline preview of the exact same engine output:

```bash
npm install
npm run demo          # risky sample sprint (score 65/100, 11 risks)
npm run demo healthy  # healthy sample sprint (score 0/100)
```

## Project layout

```
manifest.yml              Forge modules: projectPage, issuePanel, rovo:agent, rovo:mcp, actions
src/index.js              Forge entry points (UI resolver + 3 action handlers)
src/service.js            Orchestration with an injected Jira client (unit-tested with a fake)
src/jira/client.js        @forge/api requestJira: /field and /search/jql with pagination
src/engine/*.js           Pure risk engine: normalize, fields, detectors, score, rebalance
src/frontend/*.jsx        UI Kit (@forge/react) project page and issue panel
test/*.test.js            node:test suites (50 tests) on raw Jira JSON fixtures
test/fixtures/*.json      Raw /field and /search/jql responses (risky, healthy, kanban)
scripts/                  demo.js (offline report), make-fixtures.mjs (regenerate fixtures)
skill.md                  Open-source skill for third-party agents using the MCP tools
SUBMIT.md                 Owner checklist: deploy, install link, Devpost, video, Marketplace
DEVPOST.md                Devpost project description draft
```

## Development

```bash
npm install
npm test                  # 50 unit tests, no network, no Forge login needed
npm install -g @forge/cli # needs Node ^22.23.4 or ^24.22.1 for CLI 15+
forge lint
```

Thresholds live in `src/engine/config.js` (`staleDays`, `wipLimit`, `overloadFactor`, caps...).

## Privacy and security

- Read-only: one scope, `read:jira-work`. No writes, no storage, no egress, no external services.
- All Jira calls use `asUser()`, so users only see what Jira already lets them see.
- No data leaves Atlassian's Forge platform. External MCP access is off until a site admin
  turns it on.

## License

MIT, see [LICENSE](LICENSE). `skill.md` is free to copy into any agent.
