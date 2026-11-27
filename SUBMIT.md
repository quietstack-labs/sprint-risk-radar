# SUBMIT.md: owner checklist for Codegeist 2026

> **No Node upgrade needed:** Forge CLI 16 runs via `npx -y -p node@24 -p @forge/cli@16 forge <command>` (verified 2026-11-27, prints 16.0.0).

Deadline: **Tuesday 22 December 2026, 12:00 PT** (= 23 Dec 05:00 KST). Aim to submit by
**18 Dec** to leave time for install-link testing.
Devpost: <https://codegeist2026.devpost.com>. Category: **Apps for Software Teams**.

## 0. Status (updated 27 Nov 2026, done autonomously)

| Item | Status |
|---|---|
| Unit tests (`npm test`) | **53/53 pass** |
| `forge lint` (Forge CLI 16.0.0, logged in) | **No issues found**, with `app.rovo` enabled |
| Forge app | Registered as **Sprint Risk Radar**, app id `c937ef91-c02c-41df-9ae2-b5e2813fec23`, Developer Space `quietstack-labs` |
| Dev site | <https://quietstack-labs.atlassian.net> (Jira + Rovo active) |
| Deployed | development + **production** (latest code) |
| Installed on dev site | development **and** production installations (Jira) |
| Demo data | Project **SRR "Checkout Squad"** (company-managed Scrum, board 3), active sprint "SRR Demo Sprint 2026-11-27" seeded with `scripts/seed-demo.mjs` + 2 mid-sprint additions (SRR-12, SRR-13). Demo users `dana.kim` and `maya.lopez` (@ratingplay.cc) were created on the site |
| Dev env variables | `SRR_STALE_DAYS=0.005` (~7 min) and `SRR_SCOPE_GRACE_HOURS=0.05` (3 min) **on development only**, for the same-day demo. Production uses defaults |
| Rovo agent | **Verified**: Sprint Risk Coach answers "How risky is our current sprint?" and "Who is overloaded and how should we rebalance?" from the page context, using the actions |
| MCP tools | Enabled for the development installation in admin.atlassian.com (Connected apps → Sprint Risk Radar → Tools). **No external MCP client was connected yet** (needs interactive OAuth) |
| Distribution | **Sharing with anyone**, Jira. Install link below (opens the install page, verified) |
| Screenshots | `docs/screenshots/*.png`, referenced in README |
| Demo video | `video/demo.mp4` (2:11, 1080p, TTS voice-over + captions). Git-ignored. **Not uploaded** |
| Devpost | **Not started**: the browser was not logged in to devpost.com |

**Production installation link (Jira):**

https://developer.atlassian.com/console/install/c937ef91-c02c-41df-9ae2-b5e2813fec23?signature=AYABeIF2CEXOvKVpFBpW51lyKYwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbBck%2F0F5VtbeXLKxG9AM4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCCKO4BjyhzSMBlCMwIBEIA7Q5MIkc2ZpxPIA2dk%2BVQZeOr9xyhEsaImm7KINObsxoDj3Z02iPlX%2BYCPmiipJOZ61oa5lpVcoDfUSpYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEl9QoFxXXBh3%2Bt4bh8344pAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM%2B8H8StaldqwztxxaAgEQgDs3pXfxRcgYwC7U0p7fqBkObKtPMJdHPSOMwWwx47kd3fHpHSrupkFjnf02yqKzNxZkHeQw2xn4d7D1rQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAb9lquSBbHGydpsxcomnOu4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzYrdRqkYCk9QlmRzcCARCAOx21%2BaR2Na7dvccMFi2MbCszuOKZrP69E%2BMNMkyKrjqOyhrJnWaZwP8ZSN%2BpCoRU%2FO8k8CSk2kzajf%2BEAgAAAAAMAAAQAAAAAAAAAAAAAAAAAE%2B7Hj7jywiARDGRdSPsBY%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8OrvnSJTfEicgQjl81hRjBwfUIDxN5YY%2B7tLw1kHU5Q2xDbHAIQFhhFX5KdCYKXv0lh3P0Z1GkzTa9YgPg02%2BL%2Bc%3D&product=jira

### What you still need to do

1. **Devpost**: log in at <https://codegeist2026.devpost.com>, **Join hackathon**, create the
   project from DEVPOST.md (step 7 below), tick *Apps for Software Teams* + bonus *Rovo Agents*
   and *Atlassian MCP*. Paste the install link and repo URL.
2. **Video**: watch `video/demo.mp4`; upload it to YouTube as **Public** (or re-record with your own
   voice using the same shots) and paste the URL in Devpost and DEVPOST.md.
3. Optional: test the install link on a second free dev site; connect an MCP client
   (`claude mcp add --transport http sprint-risk-radar https://mcp.atlassian.com/forge/c937ef91-c02c-41df-9ae2-b5e2813fec23`,
   then `/mcp` to finish OAuth) and grab a screenshot for the MCP bonus.
4. **Final submit** on Devpost before **22 Dec 2026 12:00 PT**.

### Remaining unverified points

1. **External MCP client call** (`mcp.atlassian.com/forge/<appId>`) has not been exercised; only the
   admin "Expose tools" toggle was turned on. The same actions work through Rovo.
2. **Rovo `payload.context`**: the agent resolved the project from the board/page context in our
   test, so `projectKeyFrom()` works for that case. Issue-context resolution in Rovo was not tested.
3. Team-managed projects were not tried (the demo project is company-managed).
4. The demo site's dev environment has lowered thresholds (see table). Do not point judges at the
   dev install; the install link is production with defaults.

### Fixes made during the live run

- Action descriptions shortened to ≤ 255 chars (CLI 16 lint); `app.rovo` block now accepted and enabled.
- Scope creep: a backdated sprint start no longer turns the whole planned scope into "creep"
  (baseline = later of start date and first sprint addition).
- Top actions: one "swarm on X" action per shared blocker; no duplicate bottleneck action.
- Stale durations shown in days / hours / minutes; issue panel facts on one line; clearer
  rebalance wording.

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

## Lint result (27 Nov 2026, Forge CLI 16.0.0 via npx node@24, logged in)

- `forge lint`: **No issues found** (manifest includes `app.rovo`, `rovo:agent`, `rovo:mcp`,
  3 `action`s, `jira:projectPage`, `jira:issuePanel`).
- Earlier CLI 16 lint errors and fixes: action `description` max 255 characters (shortened).
