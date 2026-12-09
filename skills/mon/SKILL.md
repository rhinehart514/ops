---
name: mon
description: Monetization (mon) for your products. Decides what to charge for, who pays (a person, an organization or an agent) and when the paywall appears, using every other skill's ledger block to find where value actually happens. It lists the product's promises about what's free first and never proposes charging for them. Then it checks the pricing, checkout and waitlist pages in a cold browser, pulls real money counts from Stripe or the product's billing tables (aggregates only), measures unit cost per workflow from provider billing, reads rivals' pricing pages and their Wayback history, and pitches sourced bets (packaging, metering, upgrade_trigger, checkout). Each bet has a ledger signal, a receipt, a pass bar and a kill date, and a script judges it. Nothing about prices, Stripe, checkout or metering ships without the owner's yes. Keeps a `mon` block in the shared presence ledger. Use when the owner asks about pricing, monetization, "what should we charge", "who pays", paywalls, upgrade prompts, plans and tiers, metered or usage billing, outcome pricing, charging agents or API use, Stripe revenue, checkout starts, unit economics, margins, "is this profitable per user", or "money week". Boundaries: cro owns whether arrivals finish the core job (mon owns the moment after the first win where paying is offered); plg owns shared outputs; out owns outreach (mon never contacts buyers); aao owns tool quality (mon owns what agent use costs and earns).
---

# MON

`seo` gets a product found, `geo` gets it named, `aao` gets it used by agents, `cro` converts arrivals, `plg` spreads it, `ret` brings users back and `out` reaches people on purpose. `mon` gets it paid for: it charges where value actually happens, by the payer who gets that value, right after they've seen a verified result, and never for anything the product promised free.

It starts outside. The measure and pitch steps read only the live site, the ledger, `facts/<id>.json`, the repo's AGENTS.md (the promises file) and real money and cost sources. They read none of the product's source code. Product code comes in only when the owner approves a bet.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg` (`plg`), `ret` (`ret`) and `out` (`out`). `mon` owns `mon`. It reads every other block, skips the ones that don't exist yet, and writes `opportunities` tagged `"skill": "mon"`, or tagged with another skill when the opening is theirs.
- Runs: `$OPS_HOME/presence/<id>/mon-readiness-<date>.json` with screenshots in `mon-shots-<date>/`, plus `mon-counts-<date>.json`, `mon-cost-<date>.json` and `mon-verdict-<date>.json`, with `-2` and up for later runs the same day.
- Per-product config, read and never written by an agent (`$OPS_HOME/presence/<id>/config/`):
  - `conversations.json`: buyer conversations the owner logs, as `{ "entries": [{ "date", "kind", "segment" }] }` with no names. Only the owner writes it.
  - billing receipts (any file name a `receipt` cost provider points at): a saved billing response for a host whose billing is only readable through a dashboard or connector, shaped `{ "source", "fetched", "rows": [{ "start", "end", "service", "amount_usd" }] }`.
- Keys, by env var name, from the environment or `$OPS_HOME/.env`: a read-only Stripe restricted key, a read-only database URL, and provider admin keys. The names go in the ledger (`key_env`, `url_env`); the values are never printed, logged or written to a run file.
- Pricing models, agent billing, the law and how to read rivals, each with a dated source: [references/playbook.md](references/playbook.md).
- Product list and owners: `$OPS_HOME/projects.json` (with `path` to the repo, for AGENTS.md). Promises: `$OPS_HOME/facts/<id>.json`. The inbox is `$OPS_HOME/reports/<date>/INBOX.md`, or `MON.md` when no weekly run is going.

## Scripts

Node 22+ (it drives system Chrome over the DevTools protocol with the built-in WebSocket) and nothing to install. Run them from this skill's directory; they import the repo's shared `lib/`. Each reads the ledger and writes a dated run file. Only `verdict.mjs --write` touches the ledger, and only `mon.bets[].verdict`.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/readiness.mjs" <id> [--devices=desktop,phone] [--peers=on|off|only] [--from=2025]
node "${CLAUDE_SKILL_DIR}/scripts/counts.mjs" <id> [--days=28] [--since=YYYY-MM-DD] [--until=YYYY-MM-DD] [--only=a,b]
node "${CLAUDE_SKILL_DIR}/scripts/unitcost.mjs" <id> [--days=28]
node "${CLAUDE_SKILL_DIR}/scripts/verdict.mjs" <id> [--write]
```

A script that has nothing to work with says so in one line and exits cleanly: "not configured" (no block, no metrics, no source), "not measurable" (a metric with no source), or a network error with nothing loaded.

- `readiness.mjs` opens a throwaway headless Chrome profile (lib's cold browser), never the owner's windows. It sets Global Privacy Control and blocks every form submit. It reads each page in `mon.pages` on desktop and on a phone: status, rendered prices, free lines, every control that leads to paying (found, never clicked), form field types and JS errors, plus a screenshot. It opens on-site doors such as a waitlist with a GET only. It records off-site checkout links (Stripe Checkout, Payment Links and the like) by host and never opens them, because opening one can create a real checkout session in the owner's Stripe. It collects free promises from facts, the rendered pages and AGENTS.md on `origin/main` (by `git show`, never a checkout). It flags a priced page that leads to a form not labelled as a waitlist or price-interest page. It lists every other block's signals as exact ledger paths. With peers on, it reads each `mon.peers` pricing page, counts its Wayback capture days since `--from`, and compares price amounts against the earliest capture.
- `counts.mjs` counts each `mon.metrics` entry for the window and the one before it. A metric names a source in the ledger's `sources` (top level, or `mon.sources` to override). Besides the shared kinds (`gcloud-logging`, `access-log`, `firestore`, `ga4`, `sql`, `json`, `monitoring`, `log-file`), mon reads two of its own:
  - `stripe`: `key_env` names a restricted read-only key. Stats: `revenue`, `charges`, `refunds`, `checkout_started`, `checkout_completed`, `active_subscriptions`, `new_subscriptions`, `upgrades`, `downgrades`. Amounts are summed per currency, in minor units
  - `conversations`: the owner's log in `config/conversations.json`
  - `missing`: with a why, never estimated

  A window older than a source's retention is marked `out-of-retention`, not 0.
- `unitcost.mjs` reads provider billing: the Anthropic Admin cost report (`anthropic-admin`), OpenAI organization costs (`openai-admin`), a GCP BigQuery billing export (`gcp-billing-export`, through `bq`), or a saved billing receipt (`receipt`). It attributes that cost to each workflow in `mon.costs.workflows` by the workflow's share of traffic from `counts`. A workflow it can't measure is `basis: unmeasured` and `flat_or_unlimited: forbidden`.
- `verdict.mjs` counts each shipped bet's metric before and after its ship date against STANDARD's minimum sample: 100 exposures and 10 conversions per window. A pass bar under 10 is flagged, because it can only read `inconclusive`. A bet is `kept` only when it beats an unchanged control over the same dates. A bet past its `kill_date` that wasn't kept is marked `kill`.

## Ledger block

```json
"mon": {
  "mode": "readiness | loop",
  "payer": { "person": "", "organization": "", "agent": "" },
  "commitments": [ { "quote": "", "source": "URL or file:line @ commit", "seen": "YYYY-MM-DD", "covers": "what this promise rules out" } ],
  "pages": [ { "id": "pricing", "url": "/pricing", "kind": "pricing | about | page" } ],
  "peers": [ { "name": "", "url": "https://…/pricing", "why": "" } ],
  "sources": { "stripe": { "kind": "stripe", "key_env": "<ENV VAR NAME>", "status": "ok | missing | n/a", "note": "" } },
  "metrics": [ { "id": "revenue", "source": "stripe", "stat": "revenue" }, { "id": "x", "source": "missing", "why": "" } ],
  "costs": { "providers": [ { "id": "anthropic", "kind": "anthropic-admin | openai-admin", "key_env": "<ENV VAR NAME>" }, { "id": "gcp", "kind": "gcp-billing-export", "table": null, "project_id": "" }, { "id": "host", "kind": "receipt", "file": "<file in config/>" } ], "workflows": [ { "id": "", "providers": [ { "provider": "gcp" } ], "volume_metric": "", "share_of_metric": "", "price_usd": null } ] },
  "readiness": {}, "counts": {}, "cost": {},
  "openings": [ { "id": "mon-o1", "rank": 1, "status": "open", "what": "", "source": "", "receipt": "URL + quote + date", "reach_effort": "" } ],
  "dropped": [ { "what": "", "reason": "" } ],
  "bets": [ { "id": "mon-001", "status": "proposed | approved | shipped | kept | harmed | inconclusive | killed", "type": "packaging | metering | upgrade_trigger | checkout",
    "what": "", "payer": "", "ledger_context_signal": [ { "path": "agent.scores.<suite>", "value": 0 } ], "receipt": { "url": "", "seen": "", "quote": "" },
    "pass_bar": { "metric": "", "exposure_metric": "", "min_count": 10, "source": "" }, "control": { "metric": "" }, "proposed": "", "shipped": null, "window_days": 14,
    "kill_date": "14 to 28 days after proposed", "honest_odds": "", "isolated_paths": [], "needs_approval": "" } ],
  "items": { "commitments": { "status": "todo", "date": null, "note": "" } },
  "updated": ""
}
```

Item status values are `todo`, `waiting-owner`, `held` (a bet is measuring it), `done` (checked live, with the run file) and `n/a` (with a reason). Items:

- `commitments`
- `pricing-readiness`
- `money-source`
- `db-source`
- `unit-cost`
- `rivals`
- `paywall-placement`
- `agent-billing`

## Checklist by type

What's chargeable and who pays. Every row starts with the commitments: a promise rules a cell out.

| Type | What can be charged | Who pays | Where the paywall goes | Usually free |
|---|---|---|---|---|
| `software` | Verified outcomes (a shipped change, a resolved ticket), metered agent runs or outcome packs for heavy agent and MCP use, team approvals, custom domains and white-label output when shared outputs get outside opens | The team or company. An agent triggers the unit and a person agrees to terms | Right after the first verified result cro measures, on the result itself | Trying the core job once; the first manual run when ret shows reliance on background runs |
| `local` | Booking deposits, packages, memberships | The customer, at booking | At the booking step, never before the price is shown | Finding, hours, calling |
| `content` | Archives, data downloads, alerts, sponsorship placements labelled as ads | Readers who return (ret) or organizations | After a reader returns, not on the first visit from search | What search and AI cite (seo and geo traffic) |
| `listings` | Organization-side tools: reach reports, verified profiles, workflow tools. Never placement that changes what a source said | The organization behind the listings | After the organization sees its own verified numbers | Finding and acting on a listing, for people |
| `consumer-app` | Subscriptions for repeat use, one-time unlocks, family plans | The person, through the app store or the web | After the first repeat use ret sees, never at install | The first session's core loop |

For Shelfwise (`software`, shelfwise.example): if the home page promises "the first store is free forever", that rules out a per-store fee for one-store owners. What's left is the organization side: multi-store chains, or a metered agent run that reorders stock, charged after the first reorder the owner approved.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, readiness, counts, cost, rival research, drafts of terms | the agent's | the agent's |
| Any price, plan, paywall, upgrade prompt, Stripe product or price, checkout, webhook, meter or billing code | the owner's, always, with the evidence in the inbox | the owner's |
| A waitlist or price-interest page | the owner's: it must say plainly that it's a waitlist and never take a card | the owner's |
| Starting a checkout with a real card, creating accounts, contacting buyers | never by an agent | never |
| Changing an existing customer's price | never: existing customers keep their price | never |

`owner: self` only widens what the agent may merge for other skills; for mon, nothing about billing merges without the owner's yes either way. Keys are read by env var name and never printed, logged or written to a run file.

Price tests run one after another or by segment, never as different prices to similar buyers at the same time without disclosure. Anything personalized gets the disclosures in the playbook.

## The run

Done: every product in scope has a `mon` block with its commitments listed and receipted, a fresh readiness run on desktop and phone, counts and cost from real sources (or each named missing source, with the fix), the hunt ranked to the top 5 with the rest dropped for a reason, 1 to 3 bets as `proposed` (each with a type, `ledger_context_signal`, receipt, pass bar and kill date), every open bet judged by `verdict.mjs`, and one inbox section. Nothing about billing has shipped without the owner's yes.

1. Load. Read the whole ledger. Use every other block, and skip a block that doesn't exist yet. No `mon` block: create it with `pages`, `peers` (2 to 4 rivals who charge the payer you're considering), `sources` and `metrics`, by a read-modify-write of the `mon` block only. Leave every other block byte-identical.
2. Promises first. Run `readiness.mjs`, then read its `promises`. These sources count: `facts/<id>.json`, the rendered `/about`, `/pricing` and home page, and AGENTS.md on `origin/main`. Write each promise to `mon.commitments` with what it rules out. Whatever is promised free is off the table. The payer and every opening come from what's left.
3. Readiness. From the same run, check:
   - Is there a price? Does a stranger see it on a phone?
   - Where does each pay control lead, and is any form a disclosed waitlist?
   - Did anything get flagged?

   A missing `/pricing` is correct when nothing is sold.
4. Counts and cost. Run `counts.mjs` and `unitcost.mjs`. Revenue, checkout starts, paid conversions and upgrades come only from Stripe or the product's billing tables, as aggregates. Unit cost comes only from provider billing attributed through logs. For each missing source, record the exact fix (key name, export or connector) and the date.
5. Judge. Run `verdict.mjs <id> --write` for shipped bets. Roll back only a clear harm, and the owner does the rollback.
6. Hunt. This runs every time. Read each source and write what it shows:
   - Where value concentrates, across the ledger:
     - agent suite scores and usage (`agent.scores`, `agent.usage`): heavy agent use points to metered runs or outcome packs, not seats
     - cro's first-win jobs (`conversion.baseline.jobs`): where a verified result lands
     - plg's external opens of shared outputs: custom domains, white-label output and team approvals
     - ret's reliance on background work: the first manual run is free and automating it is paid
     - seo and geo demand (`prompts`, query openings)
   - Where cost concentrates: the heaviest workflows and clients, from `counts` and `agent.usage`. Never amplify unprofitable use: one agent-heavy client can cost many times a normal one.
   - What buyers ask to pay for: support threads, replies and out's responses (`out` block), plus the owner's conversation log. Reading the owner's mailbox (through the mailbox connector) waits for the owner's approval of first use, the same way `out` waits.
   - Why people leave: ret's churn reasons, when the block exists.
   - Rivals, monthly (`--peers=only`): their pricing pages, plus Wayback changes in tiers, meters and free limits.

   Each opening gets a receipt (URL, quote, date) and a rank, reach divided by effort. Keep the top 5 `open` and drop the rest with a reason. Never re-propose a dropped opening. If nothing turns up, write "none found" and list the sources you checked.
7. Pitch. Write 1 to 3 bets as `proposed`. Each one has:
   - a type: `packaging`, `metering`, `upgrade_trigger` or `checkout`
   - `ledger_context_signal`: the exact ledger path and value it rests on
   - a receipt
   - a pass bar of at least 10 conversions, with its source
   - a `kill_date` 14 to 28 days out
   - `isolated_paths`

   The bets follow these rules:
   - Outcome or proof first. Charge per verified outcome, use a base plus usage, or completion-based terms.
   - Paywall placement. The trigger goes right after the payer sees a concrete, verified result, never before.
   - Margin. No flat or unlimited tier on a workflow whose cost is `unmeasured`.
   - Agent billing. Agents can read prices and remaining allowance, and a person agrees to spend.

   In readiness mode, honest signals count: a disclosed waitlist or price-interest page (never a fake checkout), checkout starts, and conversations the owner logs.
8. Inbox. Write `## Money (mon)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the seo weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/MON.md`. It has four parts:
   - decisions, cheapest first, with minutes: keys to create, bets to approve
   - shipped (nothing about billing ships without the owner)
   - movement: revenue, checkout starts and conversions against the last run
   - not measured: each missing source and its fix
9. Save. Write the `mon` block with `updated`.

It runs weekly inside `seo`'s weekly run (step 6). Rivals run monthly.

## Judging what worked

- The verdict is the script's, from Stripe, the database or the owner's log. A typed number never counts.
- Below 100 exposures or 10 conversions per window, the verdict is `inconclusive`. Low-volume products will mostly read `inconclusive`. Say so up front in the bet's `honest_odds` instead of lowering the bar.
- A money change is `kept` only against an unchanged control over the same dates, so launches and seasons don't read as wins.
- At the kill date, a bet that isn't `kept` is killed. Existing customers keep whatever price they had.

## Gotchas

- Promises cover more than the obvious page (2026-12). The about page and the home page can each carry free promises the other doesn't, and a promise of free agent access rules out the usual "meter heavy agent use" move. Read every promise source before naming a payer; often the only room left is the organization side.
- Promises shape the unit (2026-12). A free-software promise plus a no-take-rate promise plus "terms before you pay" together rule out seats, subscriptions and a take rate, and leave per-verified-outcome pricing.
- Wayback caps rows (2026-12). The CDX API returns at most the `limit` you ask for, so one query with a small limit can make the "latest" capture years old. The script asks for the earliest and the latest separately and counts capture days.
- Raw HTML against rendered text is noisy (2026-12). "$50" against "$50/mo" can read as a price change, and script-drawn prices show up as "new". The script compares normalized price amounts, and a change is a lead to confirm in both captures, never a finding on its own.
- Unreachable money sources read as "unknown", never 0 (2026-12). A missing restricted key, a connector that needs re-authorizing, or a database in a different account than the CLI is signed into all leave revenue unmeasured. Record the fix.
- A host's billing API can refuse a team on a plan without billing charges (2026-12). Save a receipt by hand through the host's dashboard or connector, or mark the cost unmeasured.
- Retention reads as zero (2026-12). Request logs keep a limited window, and a previous window past it reads 0. Counts mark it `out-of-retention`.
- No billing export, no workflow cost (2026-12). A linked cloud billing account without a BigQuery billing export means no workflow cost can be measured until the owner turns one on, and it only collects data from then on.
- Never click pay controls (2026-12). A click on "Subscribe" or a visit to a Stripe Payment Link can create a checkout session in the owner's Stripe and inflate `checkout_started`. Readiness finds them and records their hosts only.
