# SUBMIT.md: owner checklist for Codegeist 2026

> **No Node upgrade needed:** Forge CLI 16 runs via `npx -y -p node@24 -p @forge/cli@16 forge <command>` (verified 2026-11-27, prints 16.0.0).

Deadline: **Tuesday 22 December 2026, 12:00 PT** (= 23 Dec 05:00 KST). Aim to submit by
**18 Dec** to leave time for install-link testing.
Devpost: <https://codegeist2026.devpost.com>. Category: **Apps for Software Teams**.

Everything below needs your own accounts, so nothing here has been done yet. The code, tests,
docs and git history are ready.

---

## 0. Before you start (state of the build)

| Item | Status |
|---|---|
| Unit tests (`npm test`) | 50/50 pass (node:test, raw Jira JSON fixtures) |
| `forge lint` | See "Lint result" at the bottom. Re-run after `forge register` |
| `app.id` in `manifest.yml` | **Placeholder**: `forge register` replaces it |
| Deployed / installed | No. Steps 2-4 below |
| Screenshots / video | No. Steps 5-6 |

### Unverified points (check during step 3)

1. **`rovo:mcp` is in Preview.** Manifest follows the official reference
   (developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/, checked
   27 Nov 2026): `key`, `name` (≤ 30 chars), `tools` = action keys. Only one `rovo:mcp` per app.
2. **`app.rovo` block is commented out in `manifest.yml`.** The manifest reference says it is
   required for `rovo:mcp` apps (mandatory from 5 Jan 2027), but the newest published schema,
   `@forge/manifest` 13.9.1 (the one Forge CLI 16.0.0 uses), still rejects it: *"app should NOT
   have additional property 'rovo'"*. Before 5 Jan 2027 (judging starts that day), run
   `npm i -g @forge/cli@latest`, uncomment the block, and run `forge lint`. If it passes,
   `forge deploy -e production`. If it doesn't, leave it out. Deploys done before the cut-off keep working.
3. **Action `inputs` with `required: false` and `type: integer`** match the action reference,
   but the hackathon tutorials only show required string inputs. If an action rejects an
   optional input, make `projectKey` required.
4. **Rovo `payload.context` shape** (where Rovo puts the current project/issue key) is not
   fully documented. `projectKeyFrom()` in `src/service.js` checks `context.jira.projectKey`,
   `context.jira.issueKey`, `context.projectKey`, `context.issueKey`. If the agent asks for the
   project key even when you're on a Jira page, it's this. Just give the key.
5. **External MCP endpoint**: `https://mcp.atlassian.com/forge/<appId>` (from the official
   hello-world-rovo-mcp tutorial). The older RFC used `/v1/forge/<appId>`.
6. **`scripts/seed-demo.mjs` was never run** (it needs your Jira site + API token). It verifies
   link direction itself, but team-managed projects can name issue types or priorities
   differently. Fix the names in the script if a create call fails.
7. Forge CLI 15/16 need **Node ^22.23.4 or ^24.22.1**. This PC has Node 24.19.0, so upgrade
   Node (`winget upgrade OpenJS.NodeJS.LTS` or nodejs.org) before installing the CLI.

8. **Nothing has run on Forge yet.** The UI Kit pages, resolver, Rovo actions and Forge
   bundling have not been deployed. Only the engine/service layer is covered by tests, using a
   fake Jira client. Expect one round of fixes after the first `forge deploy` + `forge logs`.
9. Marketplace URLs in step 8 were correct per docs at time of writing. If one moved, start
   at <https://developer.atlassian.com/platform/marketplace/>.

---

## 1. Accounts (free)

1. **Atlassian account**: <https://id.atlassian.com/signup> (or use an existing one).
2. **Free developer site with Jira + Rovo**: <https://developer.atlassian.com/platform/forge/getting-started/>
   → "Create your free developer site" (or go.atlassian.com/cloud-dev). Pick Jira. You get a
   `https://<name>.atlassian.net` site.
3. **Turn on Rovo** on the site if it isn't already: admin.atlassian.com → your org →
   Settings / Rovo → activate for the site. Rovo agents and `rovo:mcp` need it.
4. **API token** (for `forge login` and the seed script):
   <https://id.atlassian.com/manage-profile/security/api-tokens> → *Create API token* (classic
   "without scopes" works for the Forge CLI). Keep it in a password manager, never in the repo.
5. **Devpost account** → <https://codegeist2026.devpost.com> → **Join hackathon**.

## 2. Install the Forge CLI and log in

```powershell
node -v                          # must be ^22.23.4 or ^24.22.1
npm install -g @forge/cli@latest
forge --version
forge login                      # email + API token from step 1.4
cd C:\Users\albor\.orca\bots\money-maker\deliverables\codegeist-sprint-risk-radar
npm install
npm test                         # expect 50 pass
```

## 3. Register, lint, deploy, install

```powershell
forge register                   # name: "Sprint Risk Radar"; writes the real app.id into manifest.yml
forge lint                       # must be clean; see "Unverified points" if it complains
forge deploy                     # development environment
forge install                    # product: Jira; site: <name>.atlassian.net
```

Then `git add manifest.yml && git commit -m "Register Forge app id"`.

Smoke test on the dev site:

1. Create a **Scrum** project (key e.g. `SRR`, Software → Scrum, team-managed is fine).
2. Seed demo data (optional but recommended for video + judges):
   ```powershell
   $env:JIRA_BASE_URL="https://<name>.atlassian.net"; $env:JIRA_EMAIL="<you>"; $env:JIRA_API_TOKEN="<token>"; $env:PROJECT_KEY="SRR"
   node scripts/seed-demo.mjs
   forge variables set SRR_STALE_DAYS 0.02   # demo only: "stale" after ~30 min instead of 3 days
   forge deploy
   ```
   For production/judging, leave the default (unset = 3 days), or set it on purpose and say
   so in the testing instructions.
3. Jira → project SRR → left sidebar **Apps → Sprint Risk Radar**: score, risks, actions.
4. Open a blocked issue (e.g. "Checkout address form validation") → **Delivery risk** panel.
5. Rovo (top bar **Rovo** / Ask Rovo) → agents → **Sprint Risk Coach** → "How risky is the SRR sprint?"
6. MCP: admin.atlassian.com → **Apps → Sites → <site> → Connected apps → Sprint Risk Radar →
   Tools** → enable the 3 tools. Then:
   ```powershell
   claude mcp add --transport http sprint-risk-radar https://mcp.atlassian.com/forge/<appId-uuid>
   ```
   Run `/mcp`, finish OAuth, ask "Use get-sprint-risk for project SRR".
7. `forge logs` if anything fails.

## 4. Production deploy + installation link (required by the rules)

```powershell
forge deploy -e production
forge install -e production      # on your own site, to test exactly what judges get
```

1. <https://developer.atlassian.com/console/myapps/> → Sprint Risk Radar → **Distribution** →
   **Edit** under Distribution controls.
2. Choose **Sharing** (not "Sharing within organization", which judges can't use and which
   blocks a Marketplace listing). Fill in app details (name, vendor = you, privacy policy URL:
   use the GitHub README "Privacy and security" section, contact email) → **Save**.
3. Select **Jira** as the product → copy the **installation link**. This goes in Devpost.
4. Test the link in a private window on a second free dev site if you can. The installer must be
   a site admin.

> **Marketplace conflict:** the docs say apps *submitted for Marketplace listing* (or with
> licensing in the manifest) can't be shared by installation link. If you go for the
> Marketplace bonus, keep the judges' link on a **separate copy**: copy the folder, run
> `forge register` in the copy (name "Sprint Risk Radar (Codegeist)"), deploy to production,
> share it, and put **that** link in Devpost. List the original on Marketplace.

## 5. Capture screenshots

On the seeded site, capture these into `docs/` (PNG, 1600 px wide) and commit them. They are
referenced in README.md:

- `docs/screenshot-project-page.png`: score card, top actions, risk list
- `docs/screenshot-issue-panel.png`: issue panel on a blocked issue
- `docs/screenshot-rovo-agent.png`: Sprint Risk Coach chat
- `docs/screenshot-mcp-client.png`: Claude Code (or another client) calling `get-sprint-risk`

Use one of them (or a 3:2 cover with the logo + "65/100") as the Devpost thumbnail.

## 6. Demo video (< 3 min; rules allow < 5 min; public YouTube)

No copyrighted music. Screen-record at 1080p (OBS or Xbox Game Bar `Win+Alt+R`); voice-over
in English. Hide your email/API token. Upload to YouTube as **Public**.

| Time | Shot (screen) | Voice-over |
|---|---|---|
| 0:00-0:15 | Jira board of the seeded sprint, then zoom on a ticket stuck "In Progress" | "Sprints don't fail at the review. They fail on day three, in signals nobody adds up: a ticket that stopped moving, a blocker chain, a hotfix that slipped in." |
| 0:15-0:30 | Title card: **Sprint Risk Radar** + "Jira · Rovo · MCP" | "Sprint Risk Radar is a Forge app that turns those signals into one explainable risk score, and tells your team what to do about it today." |
| 0:30-1:10 | Project page: score 65/100 (high), breakdown table, scroll the risk list (blocker chain, stale, unassigned Highest bug, scope creep) | "Seven detectors read the active sprint with Jira's search API and the sprint changelog. Every point in the score traces back to an issue and a rule. Here: a two-level blocker chain behind the tax service, a Highest-priority bug nobody owns, and 23% of the load added after the sprint started." |
| 1:10-1:25 | Top actions + Rebalance table | "Each risk comes with a concrete next step, and a rebalance proposal that only moves not-started work. It never writes to Jira; the app is read-only." |
| 1:25-1:40 | Open the blocked issue → Delivery risk panel | "On any issue, the panel explains why that issue is at risk." |
| 1:40-2:15 | Rovo → Sprint Risk Coach: "How risky is our sprint?" then "Who is overloaded and how should we rebalance?" | "In Rovo, the Sprint Risk Coach agent uses the same three actions, so the answers are grounded in real data, not guesses." |
| 2:15-2:45 | Atlassian Admin → Connected apps → Tools toggles; then Claude Code terminal: `get-sprint-risk` for SRR → answer | "The same tools are exposed through the Atlassian MCP server with rovo:mcp. With our open-source skill.md, any MCP client, like Claude Code here, becomes a sprint risk coach, with the user's own Jira permissions." |
| 2:45-2:58 | Terminal `npm test` (50 passing), then end card with repo URL | "A pure, fully tested risk engine, one read-only scope, three surfaces. Sprint Risk Radar: know on day three what the review would tell you on day ten." |

## 7. Devpost submission form

Text for every field is in **DEVPOST.md**. Field by field:

1. **Project name**: Sprint Risk Radar
2. **Elevator pitch** (≤ 200 chars): see DEVPOST.md
3. **Thumbnail / image gallery**: screenshots from step 5
4. **About the project** (Markdown story): DEVPOST.md sections Inspiration / What it does /
   How we built it / Challenges / Accomplishments / What we learned / What's next
5. **Built with**: `forge`, `jira`, `rovo`, `mcp`, `ui-kit`, `react`, `javascript`, `node.js`
6. **Try it out links**: production **installation link** (step 4) + public GitHub repo URL
   (push this repo to your GitHub first. The repo has no remote yet; add one yourself)
7. **Video demo link**: public YouTube URL (step 6)
8. **Category**: Apps for Software Teams
9. **Bonus prizes**: tick
   - [x] **Best Agents: Rovo/Assignable agents** (`rovo:agent` + 3 reusable `action` modules)
   - [x] **Best app with Atlassian MCP** (`rovo:mcp` + open-source `skill.md`)
   - [x] **Best Marketplace published app**, only if you completed step 8 (needs the listing link
     or the Marketplace review ticket link)
   - [ ] Teamwork Graph: not used, don't tick
   Note: one submission can win at most **one** Grand Prize + **one** Bonus Prize.
10. **Bonus write-ups / technology explanation**: DEVPOST.md "How it meets the requirements"
11. **Testing instructions for judges**: DEVPOST.md "Testing instructions" (paste the install
    link in it)
12. Team members: add if any. Accept the rules → **Submit**. Re-open afterwards to confirm the
    status says *Submitted*, not *Draft*.

## 8. Marketplace listing (for the Marketplace bonus; optional)

1. Production deploy done (step 4) and `forge lint` clean.
2. Create a **Marketplace partner (vendor) profile**:
   <https://marketplace.atlassian.com/manage/vendors/create> (free; needs name, contact email,
   and a support URL. A GitHub issues page is fine).
3. Developer console → app → **Distribution** → **Sharing** must be on (not "within organization").
4. Marketplace → **Publish a new app** (<https://marketplace.atlassian.com/manage/apps/create>)
   → choose **Forge app** → select Sprint Risk Radar from your console apps → hosting: Cloud.
5. Fill in the listing: name, tagline ("Explainable sprint delivery-risk score for Jira, Rovo
   and MCP"), summary, highlights (3 × title + screenshot), full description (reuse README),
   category *Project management*/*Agile*, logo 144×144 PNG, banner 1120×548, **Free** pricing
   (no licensing, so `app.licensing` stays out of the manifest), privacy policy + EULA links,
   support contact, documentation URL (GitHub README).
6. **Privacy & Security** tab: data storage: none; data egress: none; scopes: `read:jira-work`;
   no end-user data stored; uses Forge hosted runtime only.
7. **Submit for approval**. You get a review ticket in the Atlassian ecosystem service desk.
   Copy that ticket URL into Devpost (the rules accept the review ticket link).
8. Reminder: once submitted for listing, that app can't use an install link. Use the separate
   copy from step 4 for judges.

## 9. Final checks (day of submission)

- [ ] Install link works on a fresh site (private window, site admin)
- [ ] Video is **Public** on YouTube, < 3 min, shows all three surfaces working
- [ ] GitHub repo is public and README screenshots render
- [ ] Devpost: category + bonus prizes ticked, testing instructions include the link
- [ ] Status = Submitted before **22 Dec 2026 12:00 PT**

---

## Lint result (27 Nov 2026, build machine, not logged in)

- `npx @forge/cli@latest` (16.0.0) **won't start on this PC**: it needs Node ^22.23.4 / ^24.22.1, and
  this PC has 24.19.0.
- With Forge CLI **14.2.0** (last version that runs on Node 24.19), `forge lint`:
  - with `app.rovo` → **schema error** `app should NOT have additional property 'rovo'`
    (same with the latest `@forge/manifest` 13.9.1 schema swapped in);
  - without `app.rovo` (current manifest) → the **manifest schema validation passes** (all modules
    incl. `rovo:agent`, `rovo:mcp`, `action`, `jira:projectPage`, `jira:issuePanel`), then lint
    stops with `Error: Not logged in`. The code-level lint rules (scopes vs API calls) did
    **not** run.
- Extra checks done instead: all `.js/.jsx` files transpile cleanly (TypeScript transpiler, JSX);
  every `@forge/react` component used exists in `@forge/react` 12.6.0 typings; 50/50 unit tests pass.
- **To do after `forge login`:** `forge lint` (expect clean; if it flags a missing scope, run
  `forge lint --fix`, which adds it to `permissions.scopes`).
