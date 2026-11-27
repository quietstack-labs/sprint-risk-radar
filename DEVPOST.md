# Devpost project description draft: Sprint Risk Radar

## Elevator pitch (≤ 200 characters)

An explainable 0-100 risk score for your Jira sprint, with what to do today. Built with Forge
UI Kit, a Rovo agent, and MCP tools any AI client can use.

## Inspiration

Every team we've worked with has had the same sprint review: "We didn't see that coming."
Except the signals were all in Jira. A ticket that sat in progress for a week, a story blocked
by a task blocked by another team's backlog, a hotfix that slipped in mid-sprint while nothing
came out. Scrum masters don't lack data, they lack time to add it up every morning. AI
assistants can't do it reliably either: ask a chatbot "is our sprint at risk?" and you get a
confident guess from a handful of issues. We wanted something deterministic, explainable,
and available wherever the team already asks questions: the Jira page, Rovo, and external
AI agents.

## What it does

Sprint Risk Radar analyses the active sprint of a Jira project and produces:

- **A 0-100 delivery risk score** (low / moderate / high / critical) with a per-signal breakdown.
- **Ranked risks**, each with the affected issue keys, a plain-English explanation and a
  concrete next action:
  - **Blocked / blocking chains**: multi-level blocker chains, bottleneck issues blocking
    several others, blockers that live outside the sprint, flagged impediments
  - **Stale in-progress work**: no update for N days
  - **Scope creep**: issues added after the sprint started (from the Sprint field changelog),
    weighted by points
  - **Unassigned high-priority work**
  - **Overloaded assignees**: points far above the team mean, or WIP over the limit
  - **Missing estimates**
  - **Schedule lag**: % of time elapsed vs % of points done
- **A rebalance proposal** that gives unowned high-priority work to whoever has capacity and
  moves *not-started* work off overloaded people. It's a proposal only; the app never writes to Jira.

It shows up in four places, all backed by the same tested engine:

1. **Jira project page** (UI Kit): score card, top actions, risk list, rebalance table, breakdown.
2. **Jira issue panel**: "why is *this* issue at risk and what should I do?"
3. **Rovo agent "Sprint Risk Coach"**: conversational stand-up prep ("How risky is our sprint?",
   "Who is overloaded?") using three Rovo actions.
4. **Atlassian MCP server** (`rovo:mcp`): the same three tools for Claude, Cursor, VS Code and
   any MCP client, plus an open-source **skill.md** that tells third-party agents how to use them well.

## How we built it

- **Forge, Node.js 24 runtime**. Modules: `jira:projectPage`, `jira:issuePanel` (UI Kit /
  `@forge/react`), `rovo:agent`, three `action` modules (`get-sprint-risk`,
  `explain-issue-risk`, `suggest-rebalance`, all `actionVerb: GET`) and a `rovo:mcp` module
  that exposes those same actions as MCP tools.
- **Jira access** through `@forge/api` `requestJira` **asUser()**, so every result respects
  the caller's Jira permissions. The app discovers the site's custom field ids (Sprint, Story
  Points, Flagged) from `/rest/api/3/field`, then queries the **enhanced JQL search endpoint
  `POST /rest/api/3/search/jql`** with token pagination and `expand=changelog`. Kanban projects
  without sprints fall back to open project work.
- **A pure risk engine** (`src/engine/*.js`, zero Forge imports): normalizer, seven detectors,
  capped scoring, explanations, rebalancer. A thin service layer takes an injected Jira
  client, so the whole pipeline is unit-tested against raw Jira JSON fixtures (risky sprint,
  healthy sprint, Kanban project): **50 node:test tests**, deterministic thanks to an injected clock.
- **Security by design**: one scope (`read:jira-work`), no storage, no egress; LLM-supplied
  project and issue keys are validated before they reach JQL, so no JQL injection.
- Thresholds (stale days, WIP limit, overload factor...) are configurable with
  `forge variables`.

## Challenges we ran into

- **Link direction.** Jira's `inwardIssue` / `outwardIssue` naming is easy to read backwards.
  We built the blocker graph from both sides, de-duplicated it, and made chain depth
  cycle-safe (A blocks B blocks A happens in real backlogs).
- **"When was this added to the sprint?"** isn't a field. We reconstruct it from the Sprint
  field's changelog (comma-separated sprint id lists), with a grace window for planning stragglers.
- **Site-specific fields.** Story points live in different custom fields on company-managed
  and team-managed projects, so field ids are resolved at runtime instead of hard-coded.
- **Making a score people trust.** A single number is useless if nobody believes it. Every
  point is capped per signal and traceable to an issue key and a rule, and the UI shows the breakdown.
- **One brain, four surfaces.** Keeping UI, Rovo and MCP consistent pushed us to put all logic
  in one pure engine and keep the Forge layer to a few dozen lines.

## Accomplishments that we're proud of

- The same three actions power a Rovo agent *and* an MCP server, with no duplicated logic.
- Fully explainable output: every risk says why, which issues, and what to do next.
- Read-only, single-scope app that a security-conscious Jira admin can approve in a minute.
- 50 fast, deterministic tests on realistic Jira payloads.

## What we learned

- `rovo:mcp` makes "build once, use in every agent" real: Forge actions become tools for
  Rovo Studio and external clients with a few lines of manifest.
- Agents give much better answers when tools return pre-ranked, explained findings instead of
  raw issues. The LLM only has to communicate, not compute.

## What's next for Sprint Risk Radar

- **Trend line**: store a daily score snapshot (Forge storage) and alert on jumps.
- **One-click fixes** behind confirmation: assign, move to next sprint, add a blocker comment
  (with a separate write scope the admin opts into).
- **Teamwork Graph**: pull deployments, PRs and incidents to spot "code done, not deployed" risk.
- **Per-team tuning**: learn stale/overload thresholds from the team's own history.
- **Confluence sprint-report macro** and a scheduled Slack/Teams digest.

## How it meets the requirements

- **Forge app** with a manifest and five module types (`jira:projectPage`, `jira:issuePanel`,
  `rovo:agent`, `action`, `rovo:mcp`), integrating **Jira** and **Rovo**.
- **Best Agents (Rovo)**: `rovo:agent` "Sprint Risk Coach" plus three reusable `action`
  modules that other Rovo agents can also add as tools.
- **Best app with Atlassian MCP**: `rovo:mcp` exposes `get-sprint-risk`,
  `explain-issue-risk`, `suggest-rebalance` through the Atlassian MCP server, combined with an
  open-source `skill.md` for third-party agents.
- **Best Marketplace published app**: _(only if submitted: paste listing or review ticket link)_

## Testing instructions (for judges)

1. Open the installation link: **`<PASTE PRODUCTION INSTALL LINK>`** and install on a Jira
   Cloud site where you are a site admin (Rovo must be active for the agent/MCP parts).
2. You need a **Scrum** project with an **active sprint** that has a few issues. To get the
   full demo picture quickly, run our seed script against your site (creates ~11 issues, blocker
   links, a sprint started 5 days ago, and mid-sprint additions):
   `JIRA_BASE_URL=... JIRA_EMAIL=... JIRA_API_TOKEN=... PROJECT_KEY=<KEY> node scripts/seed-demo.mjs`
   (repo: `<PASTE GITHUB URL>`). Any existing sprint works too.
3. **Project page**: Jira → your project → sidebar **Apps → Sprint Risk Radar**.
4. **Issue panel**: open any sprint issue → **Delivery risk** panel.
5. **Rovo agent**: Rovo → Agents → **Sprint Risk Coach** → "How risky is the `<KEY>` sprint?"
6. **MCP**: Atlassian Administration → Apps → Sites → your site → Connected apps → Sprint Risk
   Radar → Tools → enable all three. Then add `https://mcp.atlassian.com/forge/<APP_ID_UUID>`
   as an HTTP MCP server in your client (e.g. `claude mcp add --transport http sprint-risk-radar <url>`)
   and ask it to run `get-sprint-risk` for `<KEY>`.
7. The "stale" signal needs in-progress issues with no update for 3 days. On a freshly
   seeded site it appears after that time (our demo site uses a lower threshold via
   `forge variables`, as noted in the video).
