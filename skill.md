---
name: sprint-risk-radar
description: Assess Jira sprint delivery risk with the Sprint Risk Radar MCP tools (get-sprint-risk, explain-issue-risk, suggest-rebalance). Use when someone asks how risky a sprint is, what might slip, why an issue is flagged, who is overloaded, or what the team should do today to land the sprint.
license: MIT
---

# Sprint Risk Radar skill

This skill teaches an AI agent (Claude, Cursor, VS Code Copilot, any MCP-compatible client) to
use the **Sprint Risk Radar** Forge app's tools through the Atlassian MCP server, and to turn
their output into a short, actionable answer for a software team.

## Setup (once)

1. A Jira site admin installs Sprint Risk Radar (Forge app) on the site.
2. The admin enables external MCP access for the app: **Atlassian Administration > Apps >
   Sites > _your site_ > Connected apps > Sprint Risk Radar > Tools**, then turns on
   `get-sprint-risk`, `explain-issue-risk` and `suggest-rebalance`.
3. Add the MCP server to your client. The URL uses the app id UUID from the app's
   `manifest.yml` (`app.id: ari:cloud:ecosystem::app/<appId>`):

   ```bash
   # Claude Code
   claude mcp add --transport http sprint-risk-radar https://mcp.atlassian.com/forge/<appId>
   ```

   Other clients: add an HTTP (streamable) MCP server with the same URL. Sign in with your
   Atlassian account when the client starts the OAuth flow. Tools run with **your** Jira
   permissions and only on the site where the app is installed.

## Tools

| Tool | When to call | Inputs | Key output fields |
|---|---|---|---|
| `get-sprint-risk` | "How is the sprint going?", "What might slip?", stand-up prep | `projectKey` (e.g. `ENG`), optional `sprintId` | `score` (0-100), `level`, `summary`, `risks[]` (`severity`, `title`, `explanation`, `action`, `issueKeys`), `actions[]`, `breakdown[]`, `stats` |
| `explain-issue-risk` | "Why is ENG-42 risky?", "Should I worry about ENG-42?" | `issueKey`, optional `projectKey` | `level`, `facts[]`, `explanation`, `actions[]`, `sprintScore` |
| `suggest-rebalance` | "Who is overloaded?", "How do we spread the work?" | `projectKey`, optional `sprintId` | `moves[]` (`issueKey`, `from`, `to`, `reason`), `loads[]`, `note` |

All tools are read-only. They never change Jira.

Score levels: 0-24 low, 25-49 moderate, 50-74 high, 75-100 critical. If the project has no
active sprint, `scope` is `"project"` and sprint-only signals (scope creep, schedule lag) are
skipped.

## How to answer

1. **Get data first.** Always call a tool before making any claim about a sprint. Never invent
   issue keys, names, numbers or dates.
2. **Project key.** Use the key the user gave. If none, ask. Do not guess. Keys are uppercase
   letters/digits (`ENG`, `MOBILE2`).
3. **Lead with the verdict:** "Sprint 42 is at **high risk (65/100)**."
4. **Top 3 risks**, each one line with issue keys, highest severity first.
5. **Do today:** up to 3 numbered actions taken from `actions[]` / `risks[].action`.
6. **Rebalance** only when asked or when an overload risk exists. Say clearly that these are
   proposals, nothing was changed, and the team should agree before reassigning.
7. Keep it under ~150 words unless the user asks for detail. Frame overload as a planning
   problem, never as someone's fault.
8. If a tool returns `{ "error": ... }`, explain it (invalid key, no permission, app not
   installed or MCP access not enabled) and how to fix it.

## Example

User: "How risky is ENG's sprint?"

Call `get-sprint-risk` with `{ "projectKey": "ENG" }`, then answer:

> **ENG Sprint 42 is at high risk (65/100).** 29% of the time is gone, 6% of points are done.
>
> 1. **ENG-3 is a bottleneck**: it blocks ENG-2 and ENG-4 and is itself blocked by ENG-9,
>    which is outside the sprint.
> 2. **ENG-1 hasn't moved for 7 days** (In Progress, Alice).
> 3. **ENG-5 (Highest) has no owner** and was added after the sprint started.
>
> **Do today:** swarm on ENG-9/ENG-3; status check on ENG-1 at stand-up; assign ENG-5
> (Cara has the most capacity). Want a full rebalance proposal?

## Combining with other tools

- Pair with the Atlassian Rovo MCP server's Jira tools to *act* on a proposal (assign, comment,
  move to next sprint) **only after the user explicitly confirms** each change.
- For a daily digest, call `get-sprint-risk` each morning and post only when the score moves
  by 10+ points or a new high-severity risk appears.
