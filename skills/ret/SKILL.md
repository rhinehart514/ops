---
name: ret
description: Retention (RET) for your products. Brings existing users and their agents back to do the product's core job again, with four moves and no "we miss you" drips, calendar newsletters or fake streaks. The four moves are work done while the user is away (they return to a finished result they approve or skip), state that compounds (day 30 is worth more than day 1), notifications that fire only when something outside changed, and agent wake loops (the user's own agent comes back without anyone opening a browser). It checks re-entry links in a cold browser and checks whether each return loop actually fired, from the log that proves it. It counts returning users, 4-week retention by signup week and agent callers who return, from the product's own database and logs, aggregates only. It hunts for openings in what retained users do, what the product computes but tells nobody, and what peers ship. It pitches bets, each with a receipt, a pass bar and a kill date, and a script decides kept or killed. Keeps a `ret` block in the shared presence ledger. Use when the owner asks about retention, churn, "why don't people come back", returning users, cohorts, re-engagement, digests, alerts, saved searches, notifications, lifecycle email, unsubscribes, "work while I'm away", agents that come back, webhooks or feeds for users, RET, or "retention week". Boundaries: cro covers arrival through the first win, plg covers pulling in new people, aao owns every tool an agent calls (including "what changed since" tools), and out owns email to people who didn't ask. ret covers existing users and their agents coming back.
---

# RET

`cro` gets a visitor to their first win. `plg` gets that user to bring someone new. `ret` gets the people who already won, and their agents, to come back and do the core job again. It doesn't nag them. It does one of four things:

1. Work while away. The product does real work between sessions (re-checks, matches, reads), and the user returns to a finished result waiting for one click: approve or skip.
2. Compounding state. Verified history, the user's own baselines and learned preferences make day 30 worth more than day 1, and leaving means losing it.
3. Delta triggers. A notification fires only when something outside the product changed: a new listing that fits, a check that broke, a quieter week than usual. Silence is the default.
4. Agent wake loops. The user's own agent comes back on its own (a scheduled task, a feed it polls, a webhook, a long-poll tool) and nobody has to open a browser.

Never build "we miss you" emails, weekly newsletters sent because it's Monday, streaks, or badges. A message with nothing new in it trains people to ignore the next one.

The skill has two modes. In readiness mode (the default, at zero traffic) it checks that the loops exist, fire and land somewhere a person can act, and it instruments what nobody counts. Loop mode starts once the headline retention metric has `min_sample` users and returns. From then on, bets are judged on real counts.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg` (`plg`), `out` (`out`) and `mon` (`mon`). `ret` owns `ret`. All of them write `opportunities`, and this skill tags its own `"skill": "ret"`.
- Runs: `$OPS_HOME/presence/<id>/ret-readiness-<date>.json`, `ret-counts-<date>.json` and `ret-verdict-<date>.json`, with `-2` and up for later runs the same day.
- Per-product config, read and never written (`$OPS_HOME/presence/<id>/config/`):
  - `test-login.json` (optional, owner-made): `{ "storage_state": "<path>", "made_by": "owner", "date": "…" }`. It points at a browser storage state (cookies and localStorage, Playwright's format) for a test account the owner created for this check.
  - `self-callers.json` (optional): the owner's own MCP caller hashes, as a list of strings or `{ "caller": "…" }` objects, so the owner's agents never count as returning.
- How to do each checklist item, plus peers and agent-wake facts with sources and dates: [references/playbook.md](references/playbook.md).
- Product list and owners: `$OPS_HOME/projects.json`. The inbox is `$OPS_HOME/reports/<date>/INBOX.md`, or `RET.md` when no weekly run is going.

## Scripts

Node 20+ (22+ to drive system Chrome directly), nothing to install. Run them from this skill's directory; they import the repo's shared `lib/`. Each reads the ledger and writes a dated run file. Only `ledger.mjs` writes the ledger.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/readiness.mjs" <id> [--no-browser] [--only=surfaces,loops,agent,email]
node "${CLAUDE_SKILL_DIR}/scripts/counts.mjs" <id> [--days=28] [--only=a,b]
node "${CLAUDE_SKILL_DIR}/scripts/verdict.mjs" <id> [--today=YYYY-MM-DD]
node "${CLAUDE_SKILL_DIR}/scripts/ledger.mjs" <id> --block=<file> | --merge=<file> | --opportunities=<file>
```

- `readiness.mjs` builds every URL as `https://` plus the ledger's `domain`. It runs four checks:
  - Re-entry surfaces. It loads each public and email-link surface in the family's cold browser (`lib/browser.mjs`: system Chrome with a throwaway profile, Playwright through npx only as a stated fallback), with Global Privacy Control on so analytics leaves it out. It stores a quote of what rendered, with the date. A 200 alone (`--no-browser`) counts as "unverified", and a 403 or 429 counts as "unknown". A signed-in surface needs the owner's test login, and without one it records "needs test login". Every URL carries `ops-check=<date>`, and the run sends the family's start and end markers, so no count reads our own loads.
  - Return loops. For each loop it checks whether the loop fired, from the record that proves it: a request-log source for a scheduled route, the product's own job logs, a feed's newest item, or a switch that is off.
  - Agent surface. It calls `initialize` and `tools/list` on each live MCP endpoint in `aao`'s `agent.endpoints`, looking for wait, since and changes tools and for capabilities. A health endpoint says nothing about agents coming back, so it is never the check.
  - Email. It checks SPF, DMARC and MX, and DKIM when it knows a selector (otherwise "unknown"). It reuses `out`'s DNS result when `out` checked the same domain in the last 7 days. It checks one-click unsubscribe on a real message the owner saved as `.eml`, and never sends one to find out.
  It writes `mechanical` (broken re-entry links, missing unsubscribe headers, dead scheduled calls and webhooks) apart from `needs_owner`.
- `counts.mjs` queries each metric's real source in place and writes aggregates only. No names, emails, ids or caller hashes leave the source. A metric names a source from the ledger's `sources` (the shared adapters: request logs, Firestore, GA4, SQL, a JSON endpoint, Cloud Monitoring, a job's log folder) and may add `compute`:
  - `active` (Firestore): records whose `field` is in the last `days`, a point-in-time number. The weekly run files make the series.
  - `cohorts` (Firestore): signup week against "active again 28+ days after signup", from `created` and `last` on the user record.
  - `split` (Firestore): what retained users have that the rest don't, as shares of each group.
  - `agent-returns` (Cloud Logging): the product's MCP usage lines (`prefix`, default `[mcp-usage]`, then one JSON object per call with a hashed `caller`), giving callers per week and callers seen in 2 or more weeks. The owner's own caller hashes are dropped.
  - `missing`: reported as "not measurable" with the fix.
  It also says `readiness` or `loop`, with the reason.
- `verdict.mjs` gates and judges bets.
  - Proposed bets. A bet is approvable only when its receipt has a URL or run file, a quote and a date; its pass-bar metric has a source and the latest counts run could read it; its kill date is 14 to 28 days out; and it lists isolated paths.
  - Live bets. It measures the pass-bar metric from the ship date to today, compares it with the same span before shipping and with the control metric over the same dates, and says `kept`, `killed`, `harmed`, `pending` or `inconclusive`.
- `ledger.mjs` writes only `ret` and `ret` openings (`lib/ops.mjs` `writeBlock` and `upsertOpportunities`). It re-reads the file just before writing, refuses if any other key would change, and leaves other blocks byte-identical.

A script that has nothing to work with says so in one line and exits cleanly: "not configured" (no block, no metrics, no source), "not measurable" (a metric with no source), or a network error with nothing loaded.

## Ledger block

```json
"ret": {
  "mode": "readiness | loop",
  "core_repeat_job": "what a returning user does again (from the type matrix below)",
  "coming_back": "how this product defines a return, from a source that knows identity",
  "headline": "<metric id that decides the mode>",
  "min_sample": { "users": 100, "returns": 10 },
  "sources": {},
  "test_login": { "status": "needs test login | ok | n/a" },
  "self_windows": [ { "from": "…Z", "to": "…Z", "note": "our own loads before markers existed" } ],
  "surfaces": [ { "id": "", "kind": "public | email-link | signed-in", "url": "/path", "expect": "<regex the rendered page must show>", "ok_status": "^2\\d\\d$", "wait_s": 3 } ],
  "loops": [ { "id": "", "shift": "work-while-away | compounding | delta-trigger | agent-wake", "channel": "email | in-app | mcp | feed | webhook", "trigger": "", "status": "",
               "probe": { "kind": "requests | log-file | feed | switch | none", "days": 7, "…": "" } } ],
  "agent": { "wake_tool_pattern": null, "private_endpoints": [ { "name": "", "url": "", "wake_tools_from_code": [] } ] },
  "email": { "used": true, "sending_domain": "", "dkim_selector": null, "sample_eml": null, "code_says": "", "preferences": "" },
  "metrics": [ { "id": "", "shift": "", "label": "", "source": "<a sources name or missing>", "compute": "active | cohorts | split | agent-returns", "value": "<path into the result, default count>" } ],
  "items": { "instrument-returns": { "status": "todo", "date": null, "url": null, "note": "" } },
  "hunt": { "date": "", "sources_checked": [], "dropped": [ { "what": "", "why": "" } ] },
  "bets": [ { "id": "ret-001", "type": "work-while-away | compounding | delta-trigger | agent-wake | mechanical", "status": "proposed | approved | live | kept | killed | harmed",
              "what": "", "receipt": { "url": "", "file": "", "quote": "", "date": "" }, "pass_bar": { "metric": "", "min_count": 0 }, "control": "<metric id>",
              "proposed": "", "shipped": null, "kill_date": "", "paths": [] } ]
}
```

Loop probes:
- `requests`: `source` (a request-log source, default `requests`), `needle`, `path`, `method`, `status`, `days`, and `secret` (the env var name a fix would touch, so the fix is the owner's).
- `log-file`: `dir`, `files`, `line` (named groups summed), `flags`, `delivered_key` (the group that proves delivery, such as `sent`), `days`.
- `feed`: `url` of an RSS, Atom or ICS feed; fired means its newest item is inside `days`.
- `switch`: the loop is built but off; `note` says which switch.

Item status is `todo | in-pr | kit-ready | waiting-owner | held | done | n/a`. `done` needs a run file or URL that shows it live. Openings go in `opportunities` with `skill: "ret"`, `rank`, `source` (the receipt), `reach` and `effort`.

## Checklist by type

Coming back means something different for each product type. The definition goes in `coming_back`, and it must come from a source that knows identity across visits: the product's database or logs, never consented GA4.

| | `software` | `local` | `content` | `listings` | `consumer-app` |
|---|---|---|---|---|---|
| Core repeat job | do the job again on new input (re-check, re-run, review what changed) | book again, reorder, come back for the next visit | read the next piece that fits | act on the next listing that fits a saved need | open last night's or today's result and act on it |
| Coming back means | an account active again 28+ days after signup, or an agent calling in 2+ weeks | a repeat booking or order from the same customer record | a subscriber opening or visiting in 2+ weeks (server-side, not pixels) | a saved search or interest owner acting on a match | the same account or device viewing results in 2+ weeks |
| Work while away | nightly checks, agent runs, drafts waiting for approve or skip | the next appointment held, a reorder ready to confirm | none needed; the delta is new writing | matching run nightly, the shortlist ready | the device or job ran overnight; the night is summarized |
| Delta trigger | a check broke or recovered, a dependency changed | an opening in the user's usual slot, a price drop on their usual order | a new piece on a followed topic, a correction to one they read | a new listing that fits, a saved one that moved or closed | an unusual reading against their own baseline, a device gone silent |
| Agent wake | a wait or long-poll tool, a since cursor, a webhook, Events (where clients support it) | a feed of openings (ICS or Atom) | RSS or Atom | Atom per saved search, ICS for events | webhook or feed of nightly results |

Items, in order. The first two always come first.

| Item | What done looks like |
|---|---|
| `instrument-returns` | `coming_back` and every bet's pass-bar metric have a source that knows identity, counted in aggregate. `counts.mjs` shows no `not measurable` on them |
| `test-login` | the owner made a test account and saved its storage state in `config/test-login.json`, or this is `n/a` because the product has no sign-in |
| `reentry-links` | every link a notification or email hands out renders the promised thing cold, and stale or used tokens say so with a way forward. Signed-in re-entry passes with the test login |
| `loops-fire` | every return loop shows that it fired in the last 7 days, from its log, and that it reached a person (delivered, not just rendered) |
| `delta-only` | every notification has a "nothing changed, so nothing sent" path, and none is sent on a calendar alone |
| `work-while-away` | at least one result is prepared between sessions and waits for approve or skip |
| `compounding-state` | the product shows the user's own history or baseline against today, so the longer they stay, the more it says |
| `agent-wake` | a user's agent can come back on its own: a feed, webhook, since cursor or wait tool, each documented. The tools themselves are `aao`'s; ret measures whether agents return |
| `email-hygiene` | if lifecycle email is used: SPF, DKIM, DMARC, RFC 8058 one-click unsubscribe headers checked on a real message, unsubscribes honored within 2 days, and a manage-preferences link |

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, readiness, counts, research, drafts | the agent's | the agent's |
| Mechanical fixes only: a broken re-entry link, missing unsubscribe headers, a dead webhook or scheduled call whose fix touches no secret | the agent's, through the repo's release gate, then readiness on prod | PR |
| Instrumentation that writes aggregate counts and no personal data | the agent's | PR |
| A new loop, a new notification, a feed, anything a user sees or gets | the owner's: a `- [ ]` inbox line with the bet and its receipt | the owner's |
| Turning on anything that emails or notifies a person, or changing who gets it | the owner's, always. ret prepares it; a person flips it | the owner's |
| Secrets (mail keys, scheduler secrets, tokens), DNS, release switches | the owner's | the owner's |
| Removing a notification, feed URL or parameter people or agents rely on | the owner's, with the counts | the owner's |

ret never signs in as anyone, never uses the owner's session or cookies, never creates an account, and never sends a message to find out whether sending works. Keys are read by env var name from the environment or `$OPS_HOME/.env` and never printed, logged or written to a run file.

## The run

Done: every product in scope has a fresh readiness, counts and verdict run. Its `ret` block holds the current mode, items, hunt and bets. Up to 5 openings are open and the rest are dropped with reasons. Every mechanical fix is shipped and re-checked on prod or sits in a PR. Every proposed bet passes `verdict.mjs` as approvable or names what blocks it. One inbox section lists what waits on the owner and what couldn't be measured.

It runs weekly inside `seo`'s weekly run (step 6) and whenever the owner asks.

1. Load. Read the ledger and the other skills' blocks: `cro`'s funnels and openings, `plg`'s surfaces, `aao`'s endpoints and suite, `geo` and `seo` openings. If there is no `ret` block, create it. Read the repo for what the product stores and logs (the checkout is the `path` in `projects.json`; use `git fetch` plus `git show origin/main:<path>`, and never check out or pull a shared checkout). Then write `core_repeat_job` and `coming_back` from the type matrix, the surfaces (the exact link shapes the product's emails and notifications hand out), the loops with a probe each, the email setup and the metrics with their real sources (added once to the ledger's `sources`), and set every item. Write it with `ledger.mjs --block`. The repo is read only here. Measuring and pitching use outside evidence.
2. Measure. Run `readiness.mjs`, then `counts.mjs`. Read the run files, not only the console. Check each zero against its raw source before believing it: a 0 can be a dead counter, a window past log retention, or our own loads.
3. Judge. Run `verdict.mjs`. A `killed` bet gets one PR that deletes its `paths`. Roll back a `harmed` bet only by the trust table. Change bet statuses in the block from the verdict file, never by hand.
4. Fix the mechanical. Ship each item in `mechanical` that touches no secret, then re-run `readiness.mjs --only=surfaces,loops` on prod. Anything that touches a secret goes to the inbox with the exact command.
5. Hunt. This runs every time, and it is the whole run once the checklist is clear. Read these sources, in this order, and list every one you checked in `hunt.sources_checked`:
   - What retained users do that the others don't. Read a `split` metric or its equivalent, in aggregate. Below 20 eligible users, note it and don't act on it.
   - What the product computes and tells nobody. Nightly checks, new matches, status changes, results that are "in-app only", and alerts that go only to the operator. Receipts come from the request logs of scheduled routes and from the code comment or config that keeps them quiet.
   - Delta channels that fire with no one acting. Digests that render but don't send, notifications behind a switch that's off, scheduled calls that fail, and sends with no clicks.
   - Replies, unsubscribes and support threads. Counts and themes only. Skip any source that holds personal data and has no count-only view, and say so.
   - The other skills' blocks. A `cro` first win that could repeat, a `plg` share that could become a subscription, an `aao` call that came back empty, a `seo` query that asks to be told when something is new.
   - Peers, monthly. How peers in the same type do work while away and delta triggers. Fetch their own pages and add what's real to the playbook with a quote and a date.
   Each opening carries a receipt (URL or run file, a quote, the date) and a rank of reach divided by effort. Keep the top 5 `open`. Mark the rest `dropped` with a reason, and never re-propose a dropped one. An opening that belongs to another skill goes to `opportunities` tagged with that skill. "What changed since X" tools are `aao`'s. If nothing turns up, write "none found" and list the sources.
6. Pitch. Pitch 2 or 3 bets from the top openings, as `proposed`. Each gets a type, a receipt, `pass_bar {metric, min_count}` on a metric with a source, a `control` metric the bet doesn't touch, a `kill_date` 14 to 28 days out, and `paths` that are new files only, so a kill is one delete PR. Run `verdict.mjs` and fix anything it marks "not approvable", or say why it stays blocked (usually instrumentation comes first). When a bet needs one more metric, add the metric to the block. Never type a number.
7. Inbox. Write `## Retention (ret)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/RET.md` and show it to the owner. It has four parts:
   - decisions: `- [ ]` lines, cheapest first, with minutes
   - shipped: mechanical fixes with their prod checks
   - movement: this counts run against the last, and the mode
   - not measured: each metric with its fix
8. Save. Write the block with `ledger.mjs` (`hunt`, `bets`, `items`, `mode`). If `OPS_HOME` is a git repo, commit `presence/` by path, unless the owner said not to.

## Judging what worked

- Real sources only. Every verdict reads the real source through `verdict.mjs`, never a number an agent typed.
- Pass bars are counts, not rates, so a 14-to-28-day bet at low volume can still say yes or no. A bet is `kept` only when it meets `min_count`, beats its own before-window, and beats its control's change over the same dates. It is `killed` when the kill date passes below `min_count`.
- Loop mode. Retention rates (4-week return by signup week) start counting only once the cohort table has `min_sample.users` eligible users and `min_sample.returns` returns. Until then, read the cohort rows as a list of what happened, not as a rate.
- Point-in-time metrics. For `active` and `cohorts`, the trend is the sequence of weekly run files. Compare run files, not windows.
- What a last-activity field proves. A user record with one last-active timestamp proves "active at least once 28+ days after signup", not "active every week". Say which one you mean.
- Rollbacks. Roll back only a `harmed` verdict or a broken flow. Never roll back on noise.

## Gotchas

Each carries the month it was learned, so a later run can check whether it still holds.

- Rendered is not sent (2026-12). A nightly digest ran every day for weeks and reached nobody, because the mail credentials were missing from the job's env file. Its log said it rendered the digest and skipped sending. Counting "digests generated" would have called the loop healthy. Count delivered (`delivered_key`), and treat a rendered-only loop as `dark`. Check that each return loop actually fired from its log, not that the code exists.
- Scheduled calls fail quietly (2026-12). A cloud scheduler got 401 from two scheduled routes on consecutive days, because the job's auth header no longer matched the route's secret. Only the request log showed it. Probe every scheduled route through the logs, because the scheduler's own status lives somewhere nobody reads.
- A switch can be off while the job runs (2026-12). A scheduled route answered 200 every hour while returning "skipped", because the env flag that turns it on wasn't set. A 200 from a scheduled route proves it ran, not that anyone heard.
- Backslashes in Cloud Logging filters (2026-12). A `=~` filter takes the regex exactly as written. Doubling backslashes (`\\.` for a literal dot) matched nothing and reported 0 where the real count was not. The shared adapter escapes quotes only.
- Log retention (2026-12). A request-log window older than the default 30-day bucket reads as 0. The adapter reports it as out of retention instead.
- Our own loads (2026-12). Early readiness runs loaded digest links (with their `utm_source`) before the marker existed, and they showed up as "digest landings" when no digest had ever been sent. Mark every load, and add a `self_windows` entry for anything earlier.
- Our own agents (2026-12). The only agent caller seen in 2 or more weeks on one product was the owner's own machine, and the same week held that day's `aao` suite runs. Drop self callers (`config/self-callers.json`) before calling an agent "returning".
- Re-entry has two doors (2026-12). A dashboard sent signed-out users to an old username-and-password form, while the sign-in emails landed on a page that offered an email link. Check where an expired session lands, not only where the email link lands.
- Stale-token pages (2026-12). Good products answer a bad token with a 400 and a clear page ("This link is not valid", with a way to get a new one). Set `ok_status` to accept 4xx, and judge the words.
- The wake surface depends on the server (2026-12). A product's wait tool and `since` cursor lived only on its signed-in agent server, which answers 401 cold; the public server had none. List both endpoints, and say which agents can come back.
- Tokens ret won't fetch (2026-12). A product's metrics endpoint needed a token only the owner's own tooling could read. ret records "no token", names the env var to set, and stops; the bets that depend on it stay not approvable until that read works.
