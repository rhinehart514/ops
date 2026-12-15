# The shared ledger

The skills share one set of files under a single root, `OPS_HOME` (env var, default `~/.ops`). Each product has one ledger. Each skill owns one block of it and reads the others, so a run started by any skill knows what the rest already did.

```
$OPS_HOME/
  projects.json                 the products and who merges
  facts/<id>.json               confirmed facts every page and listing copies from
  presence/<id>.json            the ledger
  presence/<id>/                run files: panel, footprint, surface, suite, forensics, stranger, funnel,
                                plg-*, ret-*, mon-*, out-*, use-*, prd-*, kits, agent-tasks.json, stranger-tasks.json
  presence/<id>/config/         per-product config the owner writes and the scripts only read
  experiments/<id>.json         seo experiments (written by the seo CLI)
  known-false-positives.json    findings checked and rejected, with reason and date
  PLAYBOOK.md                   keepers and losers by site type
  reports/<date>/INBOX.md       the one inbox (WEEK.md, week.json, GEO.md, AAO.md, CRO.md, PLG.md,
                                RET.md, MON.md, OUT.md, USE.md, PRD.md alongside when a skill runs on its own)
  taste/                        optional, private: your own taste model for use (taste.md, voice.md,
                                references.md, predictions.log, reactions.md); without it use's default applies
  .env                          optional keys, e.g. GOOGLE_GENERATIVE_AI_API_KEY (never commit it)
  google.json                   optional Google credential for GA4 (or OPS_GOOGLE_CREDENTIALS)
```

## projects.json

```json
{
  "projects": [
    {
      "id": "shelfwise",
      "name": "Shelfwise",
      "domain": "shelfwise.example",
      "repo": "your-org/shelfwise",
      "path": "~/code/shelfwise",
      "kind": "product",
      "owner": "self",
      "goal": "rank and get named for 'inventory software for independent bookstores'"
    }
  ]
}
```

- `kind`: `product` (yours) or `client` (a site you work on for someone else; every change stops at a PR).
- `owner`: `self` means the agent may merge and deploy after the repo's release gate. `other` (or any other value, such as a collaborator's name, or no owner at all) means it opens a PR and the owner merges. Anything that posts publicly, creates an account or spends money waits on a person either way; each skill's trust table says exactly what.
- `path` (optional): the local checkout of `repo`. Skills that read the repo's rules (AGENTS.md on `origin/main`, by `git show`, never a checkout) look here. Without it, those checks report "not configured".
- `goal`: one line. A product without one gets a goal question in the inbox.

## facts/<id>.json

```json
{
  "name": "Shelfwise",
  "oneLiner": "Inventory and reorder software for independent bookstores.",
  "audience": "independent bookstores with 1-5 locations",
  "pricing": [{ "plan": "Free", "price": 0 }, { "plan": "Store", "price": 39, "per": "month" }],
  "support": "support@shelfwise.example",
  "founded": "2025",
  "profiles": { "github": "https://github.com/shelfwise-example", "x": "", "linkedin": "" },
  "confirmed": false
}
```

`confirmed: false` facts can be drafted into kits and pages but never submitted or shipped as claims. The owner flips it.

## presence/<id>.json

| Block | Owner skill | What it tracks |
|---|---|---|
| `type`, `brand`, `domain`, `category`, `competitors`, `prompts`, `slugs` | shared, created by whichever skill runs first | who the product is and what buyers ask |
| `prd` | `prd` | the ICP, the map of flows and objects, every move shown to the owner with their call, its handoff and the building skill's verdict |
| `site` | `seo` | on-site checklist items (`ssr`, `robots-named`, `agent-markdown`, ...) |
| `items` | `geo` | off-site checklist items (`wikidata`, `review-sites`, `claude-directory`, `app-stores`, ...) |
| `agent_jobs` | `geo` | jobs a person would hand an agent ("find me something that…"), run by `agents.mjs` |
| `apps` | `geo` | the product's App Store id and Play package, store search keywords and named peers, read by `aso.mjs` |
| `agent` | `aao` | endpoints, usage command, suite scores, checklist items, experiments |
| `sources` | shared | where counts come from: one entry per source, read by every skill that counts |
| `conversion` | `cro` | whether visitors finish the core jobs once they land: funnels, stranger-run baseline, experiments |
| `plg` | `plg` | shared surfaces, link-preview and recipient checks, share and recipient counts, bets |
| `ret` | `ret` | return loops and whether they fired, re-entry surfaces, returning-user and agent counts, bets |
| `mon` | `mon` | free promises, pricing pages, payer, money and unit-cost sources, rivals, bets |
| `out` | `out` | rules check, sending domain, scouts, scoring, plays, learning from replies |
| `use` | `use` | the product repo and its verdict log, core screens with intent, the floor's lint and index, peers, what was shown to the owner, predictions, experiments |
| `opportunities` | all | ranked openings, each tagged with the skill that found it |
| `updated` | all | date of the last write |

```json
{
  "id": "shelfwise",
  "type": "software",
  "brand": ["Shelfwise"],
  "domain": "shelfwise.example",
  "category": "inventory software for independent bookstores",
  "competitors": ["Rival A", "Rival B", "Rival C"],
  "prompts": ["what's the best inventory system for a small bookstore"],
  "slugs": { "alternativeto": "", "saashub": "", "g2": "", "producthunt": "" },

  "site": {
    "ssr": { "status": "done", "url": "https://shelfwise.example/", "date": "2026-12-01", "experiment": null, "note": "curl shows FAQ text" }
  },

  "items": {
    "review-sites": { "status": "kit-ready", "url": null, "date": "2026-12-08", "note": "kits/review-sites.md" }
  },

  "agent": {
    "endpoints": [{ "name": "public", "url": "https://shelfwise.example/mcp" }],
    "usage": { "cwd": "<path to repo>", "cmd": "<your usage summary command> --since 30d --json", "needs": "whatever that command signs in to" },
    "scores": { "date": "2026-12-08", "suite": "suite-2026-12-08.json", "claude": 70, "codex": 80 },
    "items": { "task-suite": { "status": "done", "url": null, "date": "2026-12-08", "experiment": null, "note": "" } },
    "experiments": [
      { "id": "aao-001", "date": "2026-12-08", "change": "empty search results name the next call", "commit": "abc1234", "tasks": ["find-low-stock"], "before": "suite-2026-12-08.json", "after": null, "verdict": "pending" }
    ]
  },

  "opportunities": [
    { "skill": "seo", "found": "2026-12-08", "source": "GSC: 'bookstore reorder spreadsheet' 900 impr, no page", "what": "free reorder calculator page", "status": "open" },
    { "skill": "geo", "found": "2026-12-08", "source": "panel: 'best bookstore POS' cites a trade blog roundup", "what": "pitch inclusion", "status": "kit-ready", "url": null },
    { "skill": "geo", "found": "2026-11-10", "source": "panel: a forum thread", "what": "answer draft", "status": "dropped", "reason": "thread locked" }
  ],
  "updated": "2026-12-08"
}
```

### Statuses

- `site` and `agent.items`: `todo`, `in-pr`, `held` (an experiment is measuring it), `done` (checked live on prod), `n/a` (with a reason).
- `items` (geo): `todo`, `kit-ready`, `waiting-owner`, `pending-review`, `done` (shown live by footprint or a fetch), `n/a`.
- `opportunities`: `open`, `kit-ready`, `waiting-owner`, `done`, `dropped` (with `reason`). A dropped opening is never proposed again.

Never mark anything `done` from memory. Done means a check on the live thing.

### Ranking openings

Every skill ranks openings by reach divided by effort, keeps the top 5 per product `open`, and drops the rest with a reason.

- `seo`: impressions or prompts touched ÷ hours to build.
- `geo`: prompts touched × how often engines cite that source ÷ minutes to do.
- `aao`: tasks fixed × real-usage weight ÷ hours.
- `cro`, `plg`, `ret`, `mon`: people or agents the opening reaches (from counts or demand) ÷ hours to build.
- `use`: people affected (entry traffic, how often the screen is used) × how much it would move the owner's reaction or the cold read ÷ hours.
- `out`: accounts with two or more signals ÷ hours of finished work per account.
- `prd`: people reached by the move (from counts or demand) ÷ hours to build, with moves that delete a step or field ranked ahead at equal score.

## sources

Every skill that counts reads its sources from one place. A metric or funnel step names a source (`"source": "requests"`), and the source's config lives once in the ledger's top-level `sources`. A skill's own block may carry its own `sources` to override one. The config's `kind` picks the adapter (the name itself when no kind is set). Keys and credentials are named by env var, read from the environment or `$OPS_HOME/.env`, and never written to a file. Every adapter returns aggregates only.

| Kind | Config | Step fields |
|---|---|---|
| `gcloud-logging` | `project`, `filter` (the base filter, e.g. resource type and service), `limit`, `retention_days`, `drop_params` | `needle` (RE2 on the full URL), `path` (JS regex), `query` (`none`, `any` or a param), `status`, `method` |
| `access-log` | `file` (an Apache or nginx combined log), `retention_days` | same as `gcloud-logging` |
| `firestore` | `project` | `collection`, `field`, `where`, `group`, `scan`, `count`, `date_field`, `sum` |
| `ga4` | `property`, `credentials_env` | `event`, `page`, `metric`, `dims: [{ field, regex }]` |
| `sql` | `url_env` (a read-only Postgres URL) | `sql`: one SELECT returning one row of numbers, with `:since` and `:until` filled in |
| `json` | `url`, `token_env` | `query`, `pick` (a dot path) |
| `monitoring` | `project` | `filter`, `aligner` |
| `log-file` | `dir`, `files`, `line` (named groups summed), `flags` | same, per step |
| `vercel` (cro) | `team`, `project`, `host` (optional): read through the Vercel CLI, about 14 days kept, no query strings | `path`, `method`, `status`, `human` (default true), `document` (default true)
| `stripe` (mon) | `key_env` (a restricted read-only key) | `stat`: `revenue`, `charges`, `refunds`, `checkout_started`, `checkout_completed`, `active_subscriptions`, `new_subscriptions`, `upgrades`, `downgrades` |
| `conversations` (mon) | none: `config/conversations.json` | `kind`, `segment` |
| `missing` | none | `why`: reported as not measured, never estimated |

Cloud Logging reads a regex's backslashes exactly as written: `\.` stays `\.`. Never double them.

```json
"sources": {
  "requests": { "kind": "access-log", "file": "/var/log/nginx/shelfwise.access.log", "retention_days": 30 },
  "db": { "kind": "sql", "url_env": "SHELFWISE_DB_URL" },
  "ga4": { "kind": "ga4", "property": "properties/000000000" },
  "stripe": { "kind": "stripe", "key_env": "SHELFWISE_STRIPE_RK" }
}
```

Our own checks mark themselves: every script that loads a product's pages first requests `/robots.txt?ops-check=<run>-start` and ends with `-end`, so counts drop that run's traffic. `self_windows` (top level or in a block) lists time ranges of our own traffic from before markers existed.

## The newer blocks

Each block's full field list is in its skill's `SKILL.md` under "Ledger block". These are the Shelfwise examples from `examples/presence/shelfwise.json`, trimmed.

`conversion` (cro):

```json
"conversion": {
  "jobs_file": "stranger-tasks.json",
  "min_sample": { "entrants": 100, "conversions": 10 },
  "funnels": [ { "id": "signup", "label": "landing to first reorder list", "steps": [
    { "id": "landing", "source": "requests", "path": "^/$", "query": "none" },
    { "id": "account-created", "source": "db", "sql": "select count(*) from stores where created_at >= :since and created_at < :until" },
    { "id": "first-reorder", "source": "missing", "why": "reorder lists aren't logged yet" } ] } ],
  "items": { "instrument-funnel": { "status": "todo", "url": null, "date": null, "experiment": null, "note": "" } },
  "experiments": []
}
```

`plg`:

```json
"plg": {
  "mode": "readiness",
  "surfaces": [ { "id": "shared-reorder-list", "kind": "public", "url": "/l/demo", "cta": "^start free$", "wait_s": 2, "min_text": 80, "signin_ok": false } ],
  "metrics": [
    { "id": "lists-shared", "loop": "share created", "source": "db", "sql": "select count(*) from shared_lists where created_at >= :since and created_at < :until" },
    { "id": "recipient-start", "loop": "recipient start", "source": "missing", "why": "signups don't record the list they came from yet" } ],
  "items": { "link-previews": { "status": "todo", "date": null, "url": null, "note": "" } },
  "bets": []
}
```

`ret`:

```json
"ret": {
  "mode": "readiness",
  "core_repeat_job": "open this week's reorder list and approve or skip it",
  "coming_back": "a store active again 28+ days after signup, from the stores table",
  "headline": "returning-stores",
  "min_sample": { "users": 100, "returns": 10 },
  "surfaces": [ { "id": "weekly-list-link", "kind": "email-link", "url": "/reorder/latest", "expect": "reorder" } ],
  "loops": [ { "id": "weekly-reorder", "shift": "work-while-away", "channel": "email", "trigger": "new sales since the last list",
               "probe": { "kind": "requests", "source": "requests", "path": "^/cron/reorder$", "method": "POST", "days": 7 } } ],
  "metrics": [ { "id": "returning-stores", "source": "db", "sql": "select count(*) from stores where last_active_at >= :since and last_active_at < :until and created_at < :since" } ],
  "items": { "instrument-returns": { "status": "todo", "date": null, "url": null, "note": "" } },
  "bets": []
}
```

`mon`:

```json
"mon": {
  "mode": "readiness",
  "payer": { "person": "", "organization": "the store or chain", "agent": "a store's agent running reorders" },
  "commitments": [ { "quote": "Your first store is free, forever.", "source": "https://shelfwise.example/pricing", "seen": "2026-12-08", "covers": "no per-store fee for a single store" } ],
  "pages": [ { "id": "pricing", "url": "/pricing", "kind": "pricing" } ],
  "metrics": [ { "id": "revenue", "source": "stripe", "stat": "revenue" }, { "id": "mcp-calls", "source": "requests", "path": "^/mcp$", "method": "POST" }, { "id": "all-requests", "source": "requests", "path": "." } ],
  "costs": { "providers": [ { "id": "anthropic", "kind": "anthropic-admin", "key_env": "SHELFWISE_ANTHROPIC_ADMIN_KEY" } ],
             "workflows": [ { "id": "agent-reorder", "providers": [ { "provider": "anthropic" } ], "volume_metric": "mcp-calls", "share_of_metric": "all-requests" } ] },
  "bets": []
}
```

`out`:

```json
"out": {
  "status": "active",
  "accounts": "an independent bookstore or a small chain",
  "rules": { "status": "allowed-with-owner-yes", "file": "AGENTS.md", "quote": "" },
  "sending": { "domain": "mail.shelfwise.example", "dkim_selector": null },
  "scouts": { "careers": { "enabled": false, "role_pattern": "inventory|buyer|bookseller" } },
  "sources": { "proof_opens": { "source": "requests" }, "replies": { "kind": "mailbox", "status": "unapproved" } },
  "channels": { "email": { "status": "reachable-unapproved" } },
  "plays": [], "dropped": []
}
```

`use`:

```json
"use": {
  "mode": "readiness",
  "repo": { "path": null, "ref": null, "verdicts": "design/verdicts/log.md", "cases": "design/cases" },
  "serve": { "origin": "https://shelfwise.example", "how": "the live site, signed out" },
  "situation": { "who": "an owner of one to five bookstores", "how_often": "weekly, before the distributor's cutoff", "stakes": "a bestseller out of stock for a week, or money tied up in titles that don't move",
                 "job": "approve this week's reorder", "mental_model": "a list of titles running low, by section, with how many to order" },
  "core_screens": [ { "id": "reorder-list", "path": "/l/demo", "job": "approve this week's reorder",
                      "intent": "see which titles are running low and approve the order", "first_action": "approve the order", "focus_names": "approve",
                      "who_does_job": "person", "lead_capability": "approving the week's order in one pass",
                      "alternatives": ["editing quantities title by title"], "lead_evidence": "verdict 2026-12-08", "lead_unresolved": false } ],
  "floor": { "lint": { "kind": "eslint", "cwd": ".", "cmd": "pnpm exec eslint -f json src" },
             "index": { "file": "COMPONENTS.md", "dirs": ["src/components/ui", "src/components/patterns"] } },
  "peers": [], "shown": [], "predictions": [],
  "scores": { "date": "", "file": "use-score-….json" },
  "items": { "situation": { "status": "todo", "date": null, "url": null, "note": "" } },
  "experiments": []
}
```

`repo.path` falls back to the project's `path` in `projects.json`. The verdict log lives in the product's repo, one entry per reaction, headed `## <date> · <screen> · accept | reject | mixed | direction`, optionally followed by `· sketch` or `· material` for whether the owner reacted to a sketch or a built screen, with the owner's words on a `>` line. `scores` points at the latest `eval-use` run. Material runs write `use-spec`, `use-crops` and `use-blind` files under `presence/<id>/`. `use` reads it and never writes a verdict the owner didn't give. Your own taste model, if you keep one, is in `$OPS_HOME/taste/` and replaces the skill's default file by file; `reactions.md` there is compiled from the verdict logs by `taste.mjs` and replaces nothing. The screen fields `who_does_job`, `lead_capability`, `alternatives`, `lead_evidence` and `lead_unresolved` are optional; the cold read and blind read report priority as `incomplete` without them. In a shared checkout a new verdict waits in `presence/<id>/use-verdicts-pending.md` until someone copies it into the repo log. `use` run files also include `use-context`, `use-compose` and `use-move` (with PNG folders), and checks report `pass | fail | incomplete | n/a`.

`prd`:

```json
"prd": {
  "mode": "readiness",
  "icp": { "who": "an owner of one to five bookstores", "job": "approve this week's reorder", "source": "the live homepage", "date": "2026-12-08" },
  "map": { "date": "2026-12-08", "file": "prd-map-2026-12-08.md", "flows": [ { "id": "reorder", "steps": 6, "objects": ["store", "title", "reorder-list"] } ], "objects": ["store", "title", "reorder-list", "supplier"] },
  "items": { "icp": { "status": "done", "date": "2026-12-08", "url": "https://shelfwise.example/", "note": "" } },
  "calls": [ { "id": "prd-001", "date": "2026-12-08", "area": "reorder", "track": "cut", "move": "fill supplier from the ISBN instead of asking",
               "evidence": "prd-map-2026-12-08.md, step 3", "deletes": "the supplier field", "call": "accept", "why": "nobody knows their distributor code",
               "handoff": { "skill": "use", "opportunity": "prd-001", "done_when": "reorder flow is 5 steps and cro's strangers finish it" }, "outcome": null } ],
  "hunt": { "date": "2026-12-08", "sources_checked": ["opportunities", "live walk", "an open ISBN metadata API"], "dropped": [] }
}
```

`calls` is the decision log: newer calls in the same area supersede older ones, and a rejected move isn't pitched again unless what's behind it changed. `outcome` is copied from the building skill's verdict, never typed.

## presence/<id>/config/

Per-product files the owner writes by hand. Scripts read them and never write them.

| File | Read by | Shape |
|---|---|---|
| `test-login.json` | ret | `{ "storage_state": "<path>", "made_by": "owner", "date": "" }`: a browser storage state for a test account the owner made |
| `self-callers.json` | ret | the owner's own MCP caller hashes, so their agents never count as returning |
| `conversations.json` | mon | `{ "entries": [{ "date", "kind", "segment" }] }`, no names |
| `<receipt>.json` | mon | a saved billing response: `{ "source", "fetched", "rows": [{ "start", "end", "service", "amount_usd" }] }` |
| `activations.json` | out | `{ "<account key>": count }`: activations by organization, aggregates only (used when `out.sources.activations.kind` is `file` with no `path`) |

## presence/<id>/agent-tasks.json

The `aao` suite. See `examples/presence/shelfwise/agent-tasks.json`.

```json
{
  "endpoint": "public",
  "tasks": [
    {
      "id": "find-low-stock",
      "prompt": "Which titles are about to run out at my store?",
      "expect": { "tools_any": ["search_inventory"], "answer_not_matches": ["I don't have access"] },
      "judge": "Names at least one title with its stock count, taken from the tool results."
    }
  ]
}
```

`expect` fields: `tools_any`, `tools_none`, `answer_matches`, `answer_not_matches` (case-insensitive regexes). `judge` is one sentence a strict reader can check from the answer and the tool results.
