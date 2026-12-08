# The shared ledger

The skills share one set of files under a single root, `OPS_HOME` (env var, default `~/.ops`). Each product has one ledger. Each skill owns one block of it and reads the others, so a run started by any skill knows what the rest already did.

```
$OPS_HOME/
  projects.json                 the products and who merges
  facts/<id>.json               confirmed facts every page and listing copies from
  presence/<id>.json            the ledger
  presence/<id>/                run files: panel, footprint, surface, suite, forensics, kits, agent-tasks.json
  experiments/<id>.json         seo experiments (written by the seo CLI)
  known-false-positives.json    findings checked and rejected, with reason and date
  PLAYBOOK.md                   keepers and losers by site type
  reports/<date>/INBOX.md       the one inbox (WEEK.md, GEO.md, AAO.md alongside)
  .env                          optional keys, e.g. GOOGLE_GENERATIVE_AI_API_KEY (never commit it)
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
      "kind": "product",
      "owner": "self",
      "goal": "rank and get named for 'inventory software for independent bookstores'"
    }
  ]
}
```

- `kind`: `product` (yours) or `client` (a site you work on for someone else; every change stops at a PR).
- `owner`: `self` means the agent may merge and deploy after the repo's release gate. `other` means it opens a PR and the owner merges. Anything that posts publicly, creates an account or spends money waits on a person either way; each skill's trust table says exactly what.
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
| `site` | `seo` | on-site checklist items (`ssr`, `robots-named`, `agent-markdown`, ...) |
| `items` | `geo` | off-site checklist items (`wikidata`, `review-sites`, `claude-directory`, ...) |
| `agent` | `aao` | endpoints, usage command, suite scores, checklist items, experiments |
| `conversion` | `cro` (coming soon) | whether visitors finish the core jobs once they land; its schema ships with the skill |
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
