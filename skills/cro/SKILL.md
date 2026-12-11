---
name: cro
description: Conversion and activation (CRO) for your products. Gets a visitor who lands on a product from search, an AI answer or a shared link to finish the product's core job (sign up and do the first task, book, find a listing and act on it) in fewer clicks and seconds. It runs a stranger run (a browser agent with no context tries the core jobs from the pages real traffic lands on, on desktop and on a phone) as the repeatable baseline, pulls funnel counts from the sources the product really has (request logs, its database, GA4), finds where people stall, and judges every change by the stranger run and, once volume allows, by the funnel against a minimum sample and unchanged steps. Keeps a `conversion` block in the shared presence ledger. Use when the owner asks about conversion, activation, sign-ups, onboarding, drop-off, funnels, time to first value, "why aren't people signing up", empty states, form friction, "does this work on a phone", CRO, or "conversion week". On-page SEO, titles and indexing belong to `seo`; listings and directories to `geo`; whether agents can use the MCP server to `aao`.
---

# CRO

`seo` gets a product found. `geo` gets it named by AI. `aao` gets it used by agents. `cro` gets the person who lands there to finish the job they came for. It measures that two ways: a stranger run that drives a real browser like a first-time visitor, and the production funnel from the sources the product actually logs. It fixes what makes people stall, and keeps score.

The stranger run is the baseline and catches broken flows the day they ship. Production numbers are the verdict, but only once there's enough volume to beat the noise. Until then the funnel's answer is "inconclusive", and the skill says so.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `plg` (`plg`), `out` (`out`), `mon` (`mon`) and `ret` (`ret`). `cro` owns `conversion`. All of them write `opportunities`, tagged `"skill": "cro"` for this one. Count sources live once in the ledger's top-level `sources`.
- Core jobs: `$OPS_HOME/presence/<id>/stranger-tasks.json`. Runs: `stranger-<date>.json` and `funnel-<date>.json` in the same folder.
- How-to for every checklist item, with dated evidence: [references/playbook.md](references/playbook.md).
- Product list and owners: `$OPS_HOME/projects.json`. Entry pages come from `seo`'s latest Search Console and GA4 pulls.

## Scripts

Node 20+, no install. Run them from this skill's directory; they import the shared `lib/` at the repo root, so install by symlink, not by copying one skill. Both read the ledger and write a dated run file. Neither writes the ledger; the run does.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/stranger.mjs" <id> [--devices=desktop,phone] [--runs=3] [--only=a,b] [--origin=http://localhost:3000] [--model=sonnet] [--judge=off]
node "${CLAUDE_SKILL_DIR}/scripts/funnel.mjs" <id> [--days=7] [--since=YYYY-MM-DD] [--only=funnel-a,funnel-b]
```

`stranger.mjs` runs each job through the installed `claude` CLI on your own sign-in (no API key). Each run gets an empty directory, a neutral "first-time visitor" system prompt, none of your settings, and only a browser: the pinned Playwright MCP from the repo's `lib/browser.mjs` (`--isolated --headless`), which is its own throwaway browser, never your Chrome. This is the one place an agent drives the browser, so it needs Playwright's tools; every script-driven check in the family uses system Chrome instead. Phone runs emulate an iPhone 15; desktop is 1440×900. The shared init script loads into every page to:

- set Global Privacy Control, so the product's analytics ignore the run
- stop at counted outbound links (`conversion.outbound_path`, a regex on the path) before they add a production click, and mark the goal reached
- stop at `tel:` and `mailto:` links the same way: on a services site a call or an email is the conversion
- log each page's status and time to first byte
- log failed requests

A Haiku judge grades each run against the job's criterion. Per device the run reports finish rate, clicks (including links followed by address), fields typed, seconds to the goal, dead ends, console and network errors, crashes (pages matching `conversion.crash_pattern`) and median time to first byte. It sends a marker request at its start and end (`/robots.txt?ops-check=<run>`, with the user agent `ops-check/<run>-start|end` for request records that drop query strings) so counts can drop the run's own traffic. `--origin` runs the same jobs against a preview or a local production build, the "after" run before a merge. It checks first that the `claude` CLI is installed and the site answers, and stops with a one-line reason if not. `CRO_DEBUG=<file>` saves the raw agent stream and console for one run.

`funnel.mjs` counts each step of `conversion.funnels` for the window and the one before it. Every step names a source from the ledger's `sources`; the adapters are in `lib/sources.mjs`:

- `gcloud-logging` or `access-log`: request logs, full-page GETs only, prefetches dropped (`drop_params`)
- `firestore`, `sql`, `json`: the product's own stored records, as aggregate counts
- `ga4`: event counts through the Data API, consented visitors only
- `vercel` (in `scripts/vercel.mjs`): Vercel CDN request records through `npx vercel logs requests`, cached static pages included, about 14 days kept. It counts browser user agents only, and the source needs `team`, `project` and `host`. Records carry no query string, so stranger markers travel in the user agent.
- `missing`: a step the product doesn't track yet. It is reported as a gap, never estimated.

A source that isn't configured, or whose CLI or sign-in is missing, is listed under "not measured" with the fix. It writes counts only: no addresses people typed, no IPs, no emails, no ids. It also judges registered experiments.

## Ledger block

```json
"conversion": {
  "jobs_file": "stranger-tasks.json",
  "outbound_path": "^/out/",
  "crash_pattern": "Something went wrong|Application error",
  "min_sample": { "entrants": 100, "conversions": 10 },
  "funnels": [ { "id": "signup", "label": "…", "exclude_self": true, "steps": [
    { "id": "landing", "source": "requests", "needle": "<RE2 on the full URL>", "path": "<JS regex on the path>", "query": "none | <param> | any" },
    { "id": "account-created", "source": "db", "sql": "select count(*) from accounts where created_at >= :since and created_at < :until" },
    { "id": "page-view", "source": "ga4", "event": "page_view", "page": "<RE2 on pagePath>" },
    { "id": "first-task-done", "source": "missing", "why": "not logged" } ] } ],
  "self_windows": [ { "from": "…Z", "to": "…Z", "note": "our own test traffic before markers existed" } ],
  "baseline": { "date": "", "stranger": "stranger-….json", "funnel": "funnel-….json", "desktop": {}, "phone": {}, "funnels": {} },
  "items": { "instrument-funnel": { "status": "todo", "url": null, "date": null, "experiment": null, "note": "" } },
  "experiments": [ { "id": "cro-001", "change": "", "commit": "", "shipped": "YYYY-MM-DD", "funnel": "signup", "transition": "landing->account-created", "jobs": ["first-reorder"], "before": "stranger-….json", "window_days": 14, "verdict": "pending" } ]
}
```

A funnel with `counters: true` lists independent counts, not a sequence. `exclude_self` drops requests inside stranger-run windows. Use it only on low-volume steps, because on crawler-heavy pages it drops other traffic too. URLs carrying `ops-check=` are always dropped. Item status is `todo`, `in-pr`, `held` (an experiment is measuring it), `done` (live, and a stranger run or a production count shows it) or `n/a` (with a reason). Never mark `done` from memory.

## Checklist

How to do each item is in the playbook. Order: `instrument-funnel` and `stranger-baseline` first, then whatever the baseline shows fails most.

| Item | What done looks like |
|---|---|
| `instrument-funnel` | Every step of every core job is counted by a source that includes people who decline analytics, apart from crawlers and from our own runs. `funnel.mjs` reads it, and no step reads `missing` |
| `stranger-baseline` | 4 to 8 core jobs from real entry pages, each with a judge criterion. `stranger.mjs --runs=3` on desktop and phone, numbers in the ledger |
| `time-to-value` | From the entry page, a stranger reaches the first useful result in the fewest clicks the job allows, and every page in the path answers fast |
| `entry-paths` | Every top entry page (Search Console, GA4) has a visible path to its core job on the first phone screen |
| `no-premature-gates` | Value is shown before any sign-in, and every sign-in door offers the same way in that the job needs |
| `subtraction` | No field, step, choice or gate a stranger run shows nobody needs. Prefer deleting a step to explaining it |
| `empty-state-starters` | Every empty input or empty result offers a one-click start (an example, the nearest match) instead of a blank |
| `inline-recovery` | Every error a visitor can cause says what happened and the fix in place, and keeps what they typed |
| `phone-parity` | The phone run finishes every job the desktop run finishes, with no crash and no extra dead end |
| `deep-link-handoff` | Links an agent or a share hands to a person open in the right, pre-filled state (ties to `aao`'s `citable-results`) |

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, task file, stranger runs, funnel reads | the agent's | the agent's |
| Copy, layout, removing a step or field, empty-state starters, inline errors, crash fixes | the agent's, shipped through the repo's release rule, then a stranger run on prod | PR with the before and after stranger runs |
| Adding first-party counting (server logs, aggregate counters with no personal data) | the agent's | PR |
| New third-party trackers, session recording, consent changes, anything storing personal data | the owner's | the owner's |
| Removing or renaming a URL, query parameter or flow people or agents depend on | the owner's: one inbox line with the request-log evidence | the owner's |
| Release switches and visibility (for example an env flag that makes a feature public), auth and billing changes | the owner's | the owner's |
| Rollback | only a clear harm (the verdict says `harmed`) or a broken flow (a stranger job that passed now fails, or a crash). Never on noise | revert PR |

The stranger run never signs in, creates an account or submits anything under the owner's name. It stops at the sign-in page. Don't weaken that to reach a later step: measure later steps from production counts instead. Keys and credentials are read by env var name from the environment or `$OPS_HOME/.env` and never printed, logged or written to a run file.

## The run

**Done:** every product with a `conversion` block has a fresh stranger run (`--runs=3`, desktop and phone) and funnel pull, the ledger's `conversion` block is current with `baseline` and ranked openings, at most 3 moves per product are shipped and verified by a stranger run on prod or sit in a PR, every shipped move is an experiment with a `before` stranger file, and one inbox section lists what waits on the owner and what couldn't be measured.

1. **Load.** Read the ledger. No `conversion` block: create it from the repo (what is logged, what is stored, which analytics), with the funnels for each core job and every checklist item. Add any source it needs to the ledger's top-level `sources`. Say which steps are `missing`. No task file: write one (playbook, `stranger-baseline`), with entry pages from `seo`'s latest Search Console and GA4 pulls.
2. **Measure.** Run `stranger.mjs <id> --runs=3`, then `funnel.mjs <id>` for the last 7 days, plus `--since=<launch>` when something launched inside that window. Read each failing and slow run's trail and console in the stranger file, not only the summary.
3. **Verify before you believe.** Reproduce every crash, dead end and error in a browser of your own on the same path (a client-side click can break where a direct load works). Check every funnel anomaly against the raw source (a log line, a stored record), with counts only. A step that reads 0 may be a broken counter, not a dead flow.
4. **Judge open experiments** ([Judging what worked](#judging-what-worked)). Roll back by the trust table.
5. **Find the moves**, up to 3 per product, in this order:
   1. **Broken.** Crashes, error pages and jobs that passed before and fail now.
   2. **Blind.** Funnel steps that read `missing`, or a counter that stopped counting. Without it no later change can be judged, so instrumenting it comes first.
   3. **Stalls.** Jobs the stranger run fails or finishes slowly, with the cause named (page, element, file in the repo).
   4. **Checklist.** The next open item.
   5. **Openings.** This runs every time, and it is the whole run once broken, blind and the checklist are clear. Look for people who arrive and could finish a job but don't, not only for what's broken:
      - **Entry pages that leak.** `seo`'s top landing pages by traffic, each run cold by the stranger: where does a visitor from that query stall, and what job did the query imply?
      - **Jobs the site doesn't offer yet.** Search queries, `geo` panel prompts and `aao` calls that ask for something a visitor can't do on the page they land on (compare, save, filter, get alerted).
      - **Handoffs.** Links that `aao` tools and `plg` shares hand out: do they open on the exact item with its context, on desktop and phone, signed out?
      - **Devices and moments.** Phone-only failures, slow first loads, and steps that work only when you're signed in.
      - **Rivals' first minute.** Once a month, a stranger run on the top 2 rivals' same jobs: clicks, seconds and fields to the goal against ours.
      Each opening carries its receipt (stranger file, query or rival run, with the date). Rank by visitors affected (entry-page traffic from `seo`'s pulls) × jobs fixed ÷ hours. Keep the top 5 `open` in `opportunities` with `"skill": "cro"`, mark the rest `dropped` with a reason, and never re-propose a dropped one. If the hunt finds nothing, say "none found" and list the sources checked.
   Each move traces to a stranger run, a funnel count or a reproduced path.
6. **Ship.** Read the repo's AGENTS.md, make the change, run its gate, release by its rule. Then on prod run the affected jobs with `--only=<jobs> --runs=3`. Register the experiment with its `before` stranger file and its funnel transition. An `owner: other` product gets a PR with the before and after runs.
7. **Inbox.** Write `## Conversion (cro)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/CRO.md` and show it to the owner. It has four parts:
   - decisions: `- [ ]` lines, cheapest first, with minutes
   - shipped: the change, the prod stranger run, the experiment
   - scores: finish rate, clicks and seconds to the goal per device, this run against the last, plus the funnel steps with counts
   - not measured: each `missing` source or step and the exact fix
8. **Save.** Write the ledger's `conversion` block with `baseline` (on the first run), `items`, `experiments` and `updated`. If `OPS_HOME` is a git repo, commit `presence/` by path.

## Judging what worked

- **The stranger run.** It is noisy: a single run per job can flip from fail to pass and back between two runs on the same day. Call movement only on `--runs=3`, and compare with the last three runs of the same jobs. A change is `kept` when the finish rate rises, or when clicks, fields or seconds to the goal fall while the finish rate holds. It is `harmed` when a job that finished now fails.
- **The funnel.** `funnel.mjs` compares the changed transition `window_days` before and after the ship date (with a 1-day settle). It says `inconclusive` unless both windows have at least `min_sample.entrants` (100) visitors and `min_sample.conversions` (10) conversions, and the two-proportion z-score clears 1.96. Even then, the change has to beat what the funnel's unchanged transitions did over the same dates (a difference in differences, the same idea as `seo`'s experiment math). With no unchanged transition, it says seasonality isn't controlled.
- **Rollbacks.** A broken flow is the only reason to roll back without a production verdict. Low volume is never a reason to call a winner.
- **Resets.** Changing a job's prompt, entry page or criterion resets its history. Add a new job instead when you can, and note it in the task file.
- **What the run is.** The stranger agent is a capable reader. It forgives labels a hurried person wouldn't, and it uses page search where a person scrolls. Count clicks and dead ends as a floor on real friction, not a measurement of it.

## Gotchas

Each carries the month it was learned, so a later run can check whether it still holds.

- **Console output** (2026-12). Playwright MCP 0.0.85 doesn't put console messages in its tool results. It writes them to `console-*.log` files in `--output-dir`, and page snapshots to `.yml` files there too. The script reads both before deleting the folder. If error counts read 0 after a Playwright MCP upgrade, check where it writes them.
- **Request logs can't see people** (2026-12). Some managed hosts log every request with the host's own user agent and a front-end proxy as the client address, which changes per request. Such logs can't tell people from crawlers, count distinct visitors, or recognize our own runs. Stranger runs are dropped by time window (markers plus `self_windows`), and only on funnels marked `exclude_self`.
- **Our own runs count** (2026-12). On a launch day, nearly all of a new flow's logged starts were our own test runs and another agent session's live check. Never report a low-volume step's count without dropping our windows, and say when a remaining count may be another session's check.
- **Prefetches** (2026-12). Framework link prefetches (Next.js `_rsc` requests, for one) outnumbered real page loads more than thirty to one on a page linked from the nav. List the prefetch marker in the source's `drop_params` so only full-page GETs count.
- **Listing pages are crawler traffic** (2026-12). Listing pages drew thousands of server loads a week while consented GA4 page views were in single digits, and the read hit the 50,000-row cap. Request-log counts on listing pages are a crawler number, not entrants. Use GA4 for the people funnel until the product counts people server-side (`instrument-funnel`).
- **Counters can die quietly** (2026-12). An outbound-click counter stopped writing for a week while its redirect route kept serving, with no log line and no stored count after a fix that was supposed to restore it. A step reading 0 needs its raw source checked before anyone calls the flow dead.
- **Backfills** (2026-12). A migration created every existing record in a ten-minute burst. A created-at count needs `not_before` past any backfill.
- **Firestore indexes** (2026-12). An aggregation with an equality filter plus a date range needs a composite index the product may not have. The adapter falls back to reading that range's documents, selecting only the filter and sum fields.
- **Agents navigate by address** (2026-12). The stranger agent often finds a link with `browser_find` and opens its URL instead of clicking it. A navigation to an address that appeared on an earlier page counts as a click. Any other address counts as typed and fails the run.
- **The goal placeholder** (2026-12). The judge failed runs that reached an outside link because it saw the placeholder page that keeps counted outbound clicks out of production counts. The judge prompt now says the placeholder means the goal was reached. Keep that line.
- **Crashes behind a path** (2026-12). A phone-only crash (React's maximum update depth error) happened only after a client-side click from an expanded group on a list page. The same item page loaded fine directly, and the same click on desktop worked. Reproduce the path, not the URL.
- **Calls are the conversion on a services site** (2026-12). Ask the agent to "tap the number": told to "call the office", it found the number every time and declined to tap, because a browser can't call. The init script stops at `tel:` and `mailto:` and marks the goal.
- **Run the after against a local build before a merge** (2026-12). `stranger.mjs --origin=http://localhost:<port>` against the production build (`next start`, for one). Keep `expect.url_any` host-agnostic (`://[^/]+/contact`).
- **CDN request records and scanners** (2026-12). Browser-looking scanners hit `/` hundreds of times a week on a small site's CDN logs. Read the landing step as an upper bound, and check deeper pages against whether the same visitor fetched the page's assets.
- **Analytics connectors** (2026-12). A product-analytics connector can fail auth while the product's events only reach it after consent anyway. Check which visitors a source can see before relying on it, and prefer the source that counts people who decline.
