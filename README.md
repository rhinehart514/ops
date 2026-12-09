# ops

Ten Claude Code skills that grow a product: get it found, named by AI, used by agents, converted, shared, kept, paid for and worth using. Each one keeps score with outside data (Search Console, real AI answers, real agents, a cold browser) instead of grading its own work.

Not sure where to start? Say "ask jacob" and it tells you which skills fit, best first.

## Quick start

1. Install the plugin in Claude Code:

   ```
   /plugin marketplace add rhinehart514/ops
   /plugin install ops@ops
   ```

   From a shell instead: `claude plugin marketplace add rhinehart514/ops && claude plugin install ops@ops`.

2. Tell it about your product. The skills keep their files in `OPS_HOME` (default `~/.ops`):

   ```bash
   mkdir -p ~/.ops/facts ~/.ops/presence
   curl -fsSL https://raw.githubusercontent.com/rhinehart514/ops/main/examples/projects.json -o ~/.ops/projects.json
   ```

   Open `~/.ops/projects.json` and replace the example product with yours:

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

   - `kind`: `product` if it's yours, `client` if it's someone else's site (every change then stops at a PR).
   - `owner`: `self` lets the agent merge and deploy after your repo's checks pass; `other` means it opens a PR and a person merges.
   - `path` is optional: your local checkout, for skills that read the repo.
   - `goal`: one line on what winning looks like.

   Every field is described in [docs/ledger.md](docs/ledger.md).

3. Ask Claude Code for something:

   - "ask jacob", or `/ops:ask-jacob`
   - "seo week", "why doesn't ChatGPT mention us", "can agents use our MCP server", "make this screen better"
   - any skill by name: `/ops:seo`, `/ops:cro` and so on

   The first run builds the product's ledger from `projects.json`, the live site and `facts/<id>.json` (the product's basic facts: one-liner, audience, pricing). If that facts file doesn't exist, the run drafts it from your site and repo and puts it in your inbox for you to confirm. Nothing gets submitted anywhere until you confirm it.

To update later: `/plugin marketplace update ops`.

## The skills

| Skill | Gets the product | How it keeps score |
|---|---|---|
| `ask-jacob` | pointed at the right skill | Jacob is four coffees deep. He texts back the skills that fit, best first, and he's honest about your odds. |
| `seo` | found by search | An on-site checklist, Search Console data, and experiments judged against pages that didn't change. |
| `geo` | named by AI | Your off-site footprint (review sites, Wikidata, AI app directories, lists, Reddit, YouTube) and a panel of real Gemini answers. |
| `aao` | used by agents | Real agents (Claude Code and Codex) run real tasks against your live MCP server. |
| `cro` | converted once people land | A stranger tries your core jobs in a cold browser on desktop and phone, plus funnel counts from your own sources. |
| `plg` | spread by users | It checks how a shared link previews and opens for someone new, and counts the shares that bring people in. |
| `ret` | coming back | It opens re-entry links cold, uses your logs to prove return loops actually fire, and counts returning users and agents. |
| `mon` | paid for | It lists your free promises first, reads pricing pages cold, and pulls revenue totals from Stripe and unit cost per workflow from provider billing. |
| `out` | reached on purpose | Outbound only after two independent signals on an organization. It does the work first and writes drafts. It never sends. |
| `use` | worth using | It uses the product as the person it's for and grounds each direction in live peer products. It scores by your reactions, cold reads and `cro`'s finish rate. |

`use` ships with a default taste and voice and switches to yours once you write your own in `$OPS_HOME/taste/`.

## Requirements

Every skill needs Claude Code and Node 20 or later. The scripts have no dependencies to install. Some skills need more:

| Skill | Also needs |
|---|---|
| `seo` | Search Console access. The workflow calls an `seo` CLI documented in [skills/seo/references/cli.md](skills/seo/references/cli.md). That CLI isn't in this repo yet, so until it lands, implement those commands or run the steps by hand in Search Console. |
| `geo` | `GOOGLE_GENERATIVE_AI_API_KEY` for the answer panel: a Gemini key with Google Search grounding, which needs billing on its Google Cloud project. The footprint check needs no key and uses the `gh` CLI for GitHub when it's signed in. |
| `aao` | The `claude` and/or `codex` CLI, signed in. It runs on those subscriptions, with no API key. |
| `cro` | The `claude` CLI, signed in. The stranger run drives the Playwright MCP through `npx`. |
| `plg`, `ret`, `mon`, `out` | Node 22+ and Google Chrome for the cold browser. Without Chrome it falls back to the Playwright MCP. |
| `use` | Node 22+, Google Chrome, the `claude` CLI signed in for cold reads, and the product's repo on disk. |

The counting skills (`cro`, `plg`, `ret`, `mon`, `out`) read from whatever sources the ledger names: request logs, Firestore, GA4, SQL or Stripe. Keys are referenced by env var name and live in your environment or in `$OPS_HOME/.env`. When a source isn't set up, the skill reports "not measured" and never estimates.

## How it works

### One ledger per product

All the skills share one file per product, `$OPS_HOME/presence/<id>.json`. Each skill owns one block, reads the others and adds ranked `opportunities`, so whichever skill runs knows what the others already did.

```json
{
  "id": "shelfwise",
  "type": "software",
  "domain": "shelfwise.example",
  "site":       { "ssr": { "status": "done", "date": "2026-12-01" } },
  "items":      { "review-sites": { "status": "kit-ready" } },
  "agent":      { "scores": { "claude": 70, "codex": 80 } },
  "conversion": { "mode": "readiness" },
  "plg":        { "surfaces": [] },
  "ret":        { "mode": "readiness" },
  "mon":        { "commitments": [] },
  "out":        { "plays": [] },
  "use":        { "mode": "readiness" },
  "opportunities": [
    { "skill": "seo", "what": "free reorder calculator page", "status": "open" },
    { "skill": "geo", "what": "answer draft for a forum thread", "status": "dropped", "reason": "thread locked" }
  ]
}
```

`seo` owns `site`, `geo` owns `items`, `aao` owns `agent` and `cro` owns `conversion`. `plg`, `ret`, `mon`, `out` and `use` each own the block named after them. The full schema is in [docs/ledger.md](docs/ledger.md).

### The loop

Every skill runs the same loop:

1. Measure with an outside scoreboard: Search Console, an AI answer panel, real agents doing real tasks, checks on the live page. Never the agent's own opinion.
2. Work through the checklist of what every product of its type should have, in order. Each item is backed by dated evidence from sites that win.
3. Once the checklist is done, hunt for openings. Rank them by reach divided by effort, keep the top 5, and drop the rest with a reason. A dropped opening is never proposed again.
4. Ship according to trust. A table in each skill says what the agent may ship itself and what waits on you.
5. Register every change as an experiment with a before and an after.
6. Judge each change before keeping it, and revert what the numbers say hurt.
7. Write one inbox with only the decisions that need a person, each with the exact action and how many minutes it takes.

Each skill's gotchas carry the date they were learned, so a later run can check whether they still hold.

## Try it on the example

`examples/` holds a full set of files for a fictional product, Shelfwise, at `shelfwise.example`. Copy it somewhere, point `OPS_HOME` at the copy and run the scripts against it without touching a real product.

## Install from a clone

Use this if you want to edit the skills. Link them rather than copying them, because the scripts import the repo's shared `lib/` by relative path:

```bash
git clone https://github.com/rhinehart514/ops
mkdir -p ~/.claude/skills
for s in ops/skills/*/; do ln -s "$PWD/$s" ~/.claude/skills/"$(basename "$s")"; done
```

Then do steps 2 and 3 of the quick start. Skills installed this way run as `/seo`, `/geo` and so on, without the `ops:` prefix.

## Limits

- The answer panel only measures Gemini with Google Search. ChatGPT, Claude and Perplexity cite different sources, so check your top prompts in each by hand before claiming movement across engines.
- AI answers and rankings are noisy and slow. One run proves nothing, so the skills ask for three runs and 30-day windows before calling a result.
- The agent suite tests Claude Code and Codex, not the ChatGPT or Claude apps, which load tools differently.
- Copying what a winning site ships doesn't prove that's why it wins. Every copied tactic is an experiment, not a fact.
- Anything that posts publicly, creates an account, emails a person or spends money waits on you. The skills prepare it, and a person sends it.
- The evidence in the playbooks is dated, and some of it comes from vendor studies that only show correlation. Re-check anything older than a few months.

## License

MIT. See [LICENSE](LICENSE).
