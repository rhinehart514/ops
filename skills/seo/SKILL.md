---
name: seo
description: SEO runner for your products and client sites. Runs the weekly product run across every product (measure, fix what broke, build the next items on each product's site checklist, hunt for openings once the checklist is done, ship to prod, register experiments, hand the owner one inbox), works on the one project you're in (`seo analyze`, then ship), studies rival sites that win (sitemaps, Wayback, repos, what bots get), and audits client sites. Pulls Google Search Console, GA4 and Bing, judges shipped changes against unchanged pages, and checks tags, schema, robots.txt and llms.txt. Use when the owner asks about SEO, rankings, search traffic, impressions, Search Console, GA4, Bing, tags or schema, says "seo week", or wants a site (or every product) audited, optimized or checked on. Off-site AI visibility belongs to `geo`; whether agents can use the MCP server belongs to `aao`.
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: 'f=""; for c in "${CLAUDE_PLUGIN_ROOT:-/nonexistent}/skills/seo/scripts/guard.mjs" "$HOME/.claude/skills/seo/scripts/guard.mjs" "$HOME/.agents/skills/seo/scripts/guard.mjs"; do [ -f "$c" ] && { f="$c"; break; }; done; [ -z "$f" ] || node "$f"'
  Stop:
    - hooks:
        - type: command
          command: 'f=""; for c in "${CLAUDE_PLUGIN_ROOT:-/nonexistent}/skills/seo/scripts/guard.mjs" "$HOME/.claude/skills/seo/scripts/guard.mjs" "$HOME/.agents/skills/seo/scripts/guard.mjs"; do [ -f "$c" ] && { f="$c"; break; }; done; [ -z "$f" ] || node "$f"'
---

# SEO

Everything lives under one root, `OPS_HOME` (env var, default `~/.ops`). The site list is `$OPS_HOME/projects.json`: each product has `id`, `domain`, `repo`, `kind` (`product` or `client`), `owner` and `goal` (the owner's one-line search target). `owner` is `self` when you may merge and deploy, or `other` when you open a PR and someone else merges. The schema is in the repo's `docs/ledger.md`.

The run calls an `seo` CLI (`seo week`, `seo analyze`, `seo experiment add`, `seo tags`, `seo audit`, `seo inbox` and a few more). Its interface is in [references/cli.md](references/cli.md). This repo doesn't ship one yet, so use the one you have: the command in `SEO_CLI` if that's set, otherwise `seo` on your PATH (`command -v "${SEO_CLI:-seo}"`, then `seo doctor` to see what it reaches). Use every extra command it offers (`seo extensions`, `seo history`, `seo experiment noise`, `seo plan`) where a step below calls for a deeper check. With no CLI, run each step by hand with Search Console and the checks described there, and say in the inbox which steps were manual.

Three branches. Pick by what the owner asked:

- **Weekly run**: "seo week", a weekly schedule, or "check on all the products". Follow [The weekly run](#the-weekly-run).
- **One project**: you're in a repo and the owner asks how it's doing, what to fix, or to optimize it. Follow [One project](#one-project).
- **Client site**: `kind: client`. Same as One project, but every change stops at a PR and the report is for the client.

## Trust

The same marks in every branch.

| Action | `owner: self` | `owner: other` |
| --- | --- | --- |
| Merge and deploy | the agent's, after the repo's release gate passes; verify on prod and roll back if the check fails | PR with a preview link; the owner merges |
| Submit URLs (IndexNow, Google Indexing API, sitemap ping) | the agent's, after the prod check | the owner's |
| Bigger levers, including new page types | the agent's, aimed at `goal` | proposed in the PR for the owner |
| Revert after a clean `harmed` verdict | the agent's | revert PR |
| Content facts (prices, claims, support email, team) | the agent's when `$OPS_HOME/facts/<id>.json` has them; otherwise a question in the inbox | same |
| Outreach, account and production settings (Search Console, DNS, verification, prod env vars, indexing quota), paid keys | the owner's: write the exact step into the inbox | same |

Facts come from the site, the repo and `$OPS_HOME/facts/`. A missing fact becomes an inbox question.

## Ledger

Each product has one ledger, `$OPS_HOME/presence/<id>.json`, shared with the `geo`, `aao`, `cro`, `plg`, `ret`, `mon`, `out` and `use` skills. `seo` owns its `site` block; `geo` owns `items`; `aao` owns `agent`; `cro` owns `conversion` (whether visitors finish the core jobs once they land); `plg` owns `plg` (shared outputs that bring someone new); `ret` owns `ret` (users and their agents coming back); `mon` owns `mon` (what's charged, who pays, when); `out` owns `out` (outreach to people who didn't ask); `use` owns `use` (how the screens are built and how they feel). All of them write to `opportunities`, tagging each entry with their own skill name. The ledger is what makes the run proactive: it says what each product should have built, so the run doesn't wait for a measured defect.

```json
{
  "type": "software | local | content | listings | consumer-app",
  "site": { "agent-markdown": { "status": "todo", "url": null, "date": null, "experiment": null, "note": "" } },
  "opportunities": [ { "skill": "seo", "found": "2026-12-08", "source": "GSC: 'inventory app for bookstores' 1.2k impr, no page", "what": "category landing page", "status": "open" } ]
}
```

- **Items.** The `site` items for each type, and how to build each one, are in [references/site-playbook.md](references/site-playbook.md).
- **Statuses.** `todo`, `in-pr`, `held` (an experiment holds the pages), `done` (live on prod and checked) or `n/a` (with a reason).
- **No ledger yet.** If the file doesn't exist, the first run creates it with `type` and every item for that type. If `geo` created it first, add the `site` block.
- **Done means checked.** An item is `done` only after a check on the production URL: a curl, `seo tags` or a fetch.

Ownership comes from the repo's remote; when it changes, fix `owner` in `projects.json`.

## The weekly run

**Done:** every product measured this week with live Google data; every product with a ledger whose `site` statuses are current; at most 5 moves per site, each tracing to a measured defect, a checklist item, a query, a wrong AI answer or a forensics finding; every move on an `owner: self` repo live and verified on its production URL, every move on an `owner: other` repo in a PR with a preview; every shipped change registered with `seo experiment add`; one inbox written. Each part is checkable from the files below. On a scheduled run nobody is watching: the inbox is the only message.

1. **Measure.** Run `seo week`. It measures every product, syncs Search Console history, scores one page per template, judges every experiment, drops `$OPS_HOME/known-false-positives.json` matches, and writes `$OPS_HOME/reports/<date>/WEEK.md` and `week.json`. An `ALARM` line (dead Google sign-in, a source unreachable) goes first in the inbox; keep going on everything else.
2. **Revert losers.** For each experiment marked `harmed`: revert its commit (on an `owner: other` repo, open a revert PR) and note it for the inbox.
3. **Decide each site**, all sites in parallel, using subagents when there are many (give each one this skill, its site's section of WEEK.md, its ledger, the trust table and the gotchas below). Read the site's Search Console data and logs, not only the candidate list. Fill up to 5 moves in this order, and stop when there are 5:
   1. **Breakage first.** Regressions, dropped pages, indexing errors and measured defects from WEEK.md. Check every candidate against the live page and the repo, and name both (prod URL, repo file) on each move you ship. A wrong finding goes into `known-false-positives.json` with the reason and date, so it never comes back.
   2. **Checklist.** The next open `site` items in the ledger, in table order, each built the way [references/site-playbook.md](references/site-playbook.md) describes it.
   3. **Openings.** These are the whole run once the checklist is done. Look for:
      - **Gaps.** Search Console queries with impressions but no page that answers them: a new page or a new template.
      - **Near misses.** Striking-distance queries, and snippets with low click-through.
      - **Wrong AI answers.** Wrong facts in AI answers, fixed at the source page.
      - **Goal levers.** Anything aimed at `goal`, such as indexing speed or pages Google is dropping. On Nov 19, 2026 the levers that mattered for one listings product (past items keeping their pages, new hub pages, the indexing quota) came from Search Console and the refresh logs, not from the plan.
      - **Rivals.** Tactics rival sites have and we don't. Once a month per product, or when a query has a winner we can't explain, run [references/forensics.md](references/forensics.md) on the top 2 rivals. Each tactic we lack becomes an opening.
      - **Ranking.** Rank openings by impressions or prompts touched, divided by the hours to build. Keep the top 5 `open`, mark the rest `dropped` with a reason, and never re-propose a dropped one.
   - Each site's section lists at least one move that came from Search Console, logs or forensics rather than the candidate list, or says "none found".
   - Leave pages alone while a pending experiment holds them (`seo experiment` says "Pages are held until …"); mark those items `held`.
   - A site with no `goal` still gets breakage and checklist moves, plus a goal question in the inbox.
4. **Ship.** For each site with a repo: read its AGENTS.md, make the changes, run its release gate.
   - `owner: self`: release by the repo's own rule, then run `seo tags --url=<prod>` and `seo audit --url=<prod>` and check the changed pages. Submit the changed URLs. Register each change: `seo experiment add --project=<id> --name=… --pages=… --shipped=<date> --commit=<sha>`.
   - `owner: other`: open a PR with a preview link, verify on the preview, and register the experiment with the planned ship date.
   - No repo: report only.
   - When the release gate fails for a reason specific to the repo, add the fix to that repo's AGENTS.md with the change.
5. **Draft missing facts.** For each site without `$OPS_HOME/facts/<id>.json`, draft it from the site and repo (what it is, who it's for, pricing, support contact, profiles) with `"confirmed": false`, and list it in the inbox for the owner to confirm.
6. **Off-site and agents.** Run the `geo` skill's run for the same products, and the `aao` skill's run for every product whose ledger has `agent.endpoints`. Their `## Off-site (geo)` and `## Agents (aao)` sections and decisions go into this week's inbox. Then run each of `cro`, `plg`, `ret`, `mon`, `out` and `use` that is installed, for every product whose ledger has that skill's block (`conversion`, `plg`, `ret`, `mon`, `out`, `use`), and add their sections too: `## Conversion (cro)`, `## Spread (plg)`, `## Retention (ret)`, `## Money (mon)`, `## Outbound (out)` and `## Design (use)`.
7. **Write the inbox** at `$OPS_HOME/reports/<date>/INBOX.md`, then `seo inbox` to render it, and publish it wherever the owner reads it (a page, a chat message, an email to themselves). If `projects.json` has a top-level `inbox` (`{ "page": "<url>", "notify": true }`), republish `inbox.html` to that same page every week (read it first so the publish isn't refused) and, with `notify`, send a push notification when it's up: on a scheduled run that is the only message. Sections in this order:
   - `## Your decisions`: only what needs the owner, each a `- [ ]` item with the exact action and the minutes it takes.
   - `## Shipped this week`: a table of site, change, prod check, experiment number; then the revert commands in a code block.
   - `## Verdicts`: kept, harmed and reverted changes, with the lift.
   - `## Checklist`: one line per product with `site` items done out of total, and the next item.
   - `## Watch`: alarms, regressions, not measured, sites with no repo.
8. **Remember.** Write each ledger's `site` statuses and `opportunities` back, with `updated`. After the owner's turn: an undo they make becomes a note in the experiment's ledger entry and, when it's a pattern, a `known-false-positives.json` entry. Keepers and losers by site type go into `$OPS_HOME/PLAYBOOK.md`. When a forensics finding or a keeper is new to [references/site-playbook.md](references/site-playbook.md), add it there with its evidence and date. If `OPS_HOME` is a git repo, commit `projects.json`, `known-false-positives.json`, `facts/`, `presence/` and `PLAYBOOK.md` by path.

## One project

1. `seo analyze --fresh` in the project's repo: verdict, the biggest leak, numbers, and what isn't measured. When the owner asks how it's doing, answer from this like an analyst and stop.
2. To optimize: steps 3 to 5 of the weekly run (and step 6 when the owner wants off-site too) for this one site, with the same trust table and its ledger. "What else can we do" means the openings step, with forensics on the top 2 rivals. For a deep pass, also run `seo index` (Google's index status per sitemap URL), and `seo extensions` when your CLI has it (one page per template, scored by its browser extensions on prod).
3. Report what changed for someone searching, the before and after scores, the experiments registered, and what waits on the owner.

## Gotchas

- An audit scored on a local-business scale (address, LocalBusiness schema) reads low for software products. Skip address, testimonial and trust-badge moves for products, and put those findings in `known-false-positives.json`.
- "No GA4" from an HTML scan means no GA4 tag, not no analytics. First-party tracking and consent-gated GA4 are invisible to a scan.
- A blocked site's scores grade the block page. Say so.
- Search Console reaches only the properties the signed-in Google account can see (`seo doctor` lists them). If your Google OAuth app is in Testing mode, its refresh token expires after about a week; `seo login` renews it.
- Never print a key. Mask `AIza…` and `AQ.…` values in anything you read back. Store new keys through a hidden prompt, never on the command line. The skill's hooks (`scripts/guard.mjs`) hold a reply that prints one, and block `seo audit` with a localhost `--url`.
- Browser work happens in a browser window you open yourself and target by id, never the owner's active tab.
- Forensics shows what a winner ships, not why it wins. Copy a tactic as a registered experiment, never as a fact.
- Rankings and AI citations move over weeks; the experiment ledger decides what worked, so register every change.
- Experiments come back undecidable when later changes land on the same pages inside their windows. Six experiments on one product in October 2026 did. Hold the pages.
- Never audit `localhost` by pointing a tool that expects a public URL at it: a tool that silently falls back to the live site overwrites that day's report with the wrong page. Grade an unreleased build through a quick tunnel (for example `cloudflared`) with one page, and expect the tunnel's robots.txt to cost a few points.
