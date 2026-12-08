# ops

Claude Code skills that get a product found, named, used and converted, and keep score with outside data instead of grading their own work.

- `seo`: found by search. On-site checklist, Search Console, experiments judged against unchanged pages.
- `geo`: named by AI. Off-site footprint (review sites, Wikidata, AI app directories, lists, Reddit, YouTube) and a Gemini answer panel.
- `aao`: used by agents. Real agents (Claude Code and Codex) run real tasks against the product's live MCP server.
- `cro`: converted once people land. Coming soon.

## One ledger per product

The skills share one file per product. Each skill owns one block and reads the others, so whichever skill runs knows what the rest already did. All of them write ranked `opportunities`.

```json
{
  "id": "shelfwise",
  "type": "software",
  "domain": "shelfwise.example",
  "site":       { "ssr": { "status": "done", "date": "2026-12-01" } },
  "items":      { "review-sites": { "status": "kit-ready" } },
  "agent":      { "scores": { "claude": 70, "codex": 80 } },
  "conversion": {},
  "opportunities": [
    { "skill": "seo", "what": "free reorder calculator page", "status": "open" },
    { "skill": "geo", "what": "answer draft for a forum thread", "status": "dropped", "reason": "thread locked" }
  ]
}
```

`seo` owns `site`, `geo` owns `items`, `aao` owns `agent`, `cro` will own `conversion`. The full schema is in [docs/ledger.md](docs/ledger.md).

## The loop

Every skill runs the same loop:

1. Measure with an outside scoreboard: Search Console, an AI answer panel, real agents doing real tasks, checks on the live page. Never the agent's own opinion.
2. Work the checklist: the things every product of its type should have, in order, each backed by dated evidence from sites that win.
3. Hunt for openings once the checklist is done, rank them by reach divided by effort, keep the top 5, drop the rest with a reason, and never re-propose a dropped one.
4. Ship by trust: a table in each skill says what the agent may ship itself and what waits on the owner.
5. Register every change as an experiment with a before and after.
6. Judge it before keeping it. Revert what the numbers say hurt.
7. Write one inbox: only the decisions that need a person, each with the exact action and the minutes it takes.

Each skill's gotchas carry the date they were learned, so a later run can check whether they still hold.

## Install

```bash
git clone https://github.com/rhinehart514/ops
mkdir -p ~/.claude/skills
ln -s "$PWD/ops/skills/seo" ~/.claude/skills/seo     # or cp -R
ln -s "$PWD/ops/skills/geo" ~/.claude/skills/geo
ln -s "$PWD/ops/skills/aao" ~/.claude/skills/aao

export OPS_HOME=~/.ops                                 # the default; set it to put the ledgers elsewhere
mkdir -p "$OPS_HOME/facts" "$OPS_HOME/presence"
cp ops/examples/projects.json "$OPS_HOME/projects.json" # then replace the example product with yours
```

Then ask Claude Code something like "seo week", "why doesn't ChatGPT mention us" or "can agents use our MCP server". The first run creates each product's ledger from `projects.json`, the live site and `facts/<id>.json`.

`examples/` holds a full set of files for a fictional product, Shelfwise, at `shelfwise.example`. Point `OPS_HOME` at a copy of it to try the scripts.

## Requirements

- All skills: Claude Code and Node 20 or later. The scripts have no dependencies.
- `seo`: Search Console access for your sites. The workflow calls an `seo` CLI whose commands are documented in [skills/seo/references/cli.md](skills/seo/references/cli.md). The CLI is coming to this repo in a follow-up; until then you can implement those commands yourself or run the steps by hand with Search Console.
- `geo`: the answer panel (`scripts/panel.mjs`) needs `GOOGLE_GENERATIVE_AI_API_KEY` for a Gemini key with Google Search grounding, which needs billing on the key's Google Cloud project. Put it in the environment or in `$OPS_HOME/.env`. The footprint script (`scripts/footprint.mjs`) needs no key and uses the `gh` CLI for GitHub checks when it's signed in.
- `aao`: the `claude` and/or `codex` CLIs installed and signed in. The suite runs on those subscriptions; no API key.

## Limits

- The answer panel only measures Gemini with Google Search. ChatGPT, Claude and Perplexity cite different sources, so check the top prompts in each by hand before claiming movement across engines.
- AI answers and rankings are noisy and slow. One run proves nothing; the skills ask for three runs and 30-day windows before calling a result.
- The agent suite tests Claude Code and Codex, not the ChatGPT or Claude apps, which load tools differently.
- Copying what a winning site ships doesn't prove that's why it wins. Every copied tactic is an experiment, not a fact.
- Anything that posts publicly, creates an account, emails a person or spends money waits on the owner. The skills prepare it; a person sends it.
- The evidence in the playbooks is dated. Some of it comes from vendor studies and is correlation. Re-check anything older than a few months.

## License

MIT. See [LICENSE](LICENSE).
