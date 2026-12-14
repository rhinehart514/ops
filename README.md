# ops

Claude Code skills that shape and grow a product. Each one keeps score with outside data (Search Console, real AI answers, real agents, a cold browser), never its own opinion.

Not sure where to start? Say "ask jacob". He's four coffees deep and texts back the skills that fit, best first.

## Install

```
/plugin marketplace add rhinehart514/ops
/plugin install ops@ops
```

Tell it about your product:

```bash
mkdir -p ~/.ops/facts ~/.ops/presence
curl -fsSL https://raw.githubusercontent.com/rhinehart514/ops/main/examples/projects.json -o ~/.ops/projects.json
```

Replace the example product in `~/.ops/projects.json` with yours ([fields](docs/ledger.md#projectsjson)). `owner: self` lets the agent merge and deploy once your checks pass. `other` stops every change at a PR.

Then ask: "ask jacob", "seo week", "why doesn't ChatGPT mention us", "can agents use our MCP server", or a skill by name (`/ops:seo`). The first run builds the product's ledger from your live site and repo. Nothing is posted, sent or submitted until you confirm it.

## The skills

| Skill | Gets the product | Scored by |
|---|---|---|
| `seo` | found by search | Search Console, experiments against pages that didn't change |
| `geo` | named by AI, picked by agents, found in the app stores | your off-site footprint, a panel of real Gemini answers, fresh Claude and Codex agents sent to pick a product, and App Store and Google Play listings scored against the apps that rank |
| `aao` | used by agents | Claude Code and Codex running real tasks on your live MCP server |
| `cro` | converted on arrival | a stranger in a cold browser on desktop and phone, your funnel counts |
| `plg` | shared | how your links preview and open for someone new, shares that bring people in |
| `ret` | returned to | re-entry links opened cold, returning users and agents from your logs |
| `mon` | paid for | Stripe or billing totals, unit cost per workflow, pricing pages read cold |
| `out` | reached on purpose | replies credited to the signals that triggered them. Drafts only, never sends |
| `prd` | worth building | your accept and reject calls, then whether the skill that built each move kept it |
| `use` | worth using | your reactions, cold reads by a reader with no context, `cro`'s finish rate |

They share one ledger per product, so each run knows what the others did. Every change is an experiment with a before and after, and what hurt gets reverted. You get one inbox with only the decisions that need you. The rules every skill follows are in [STANDARD.md](STANDARD.md).

## Requirements

Claude Code and Node 20+. Nothing to install. Some skills need more:

- `seo`: Search Console access. Its `seo` CLI isn't in this repo yet, so run [those steps](skills/seo/references/cli.md) by hand for now.
- `geo`: `GOOGLE_GENERATIVE_AI_API_KEY`, a Gemini key with Search grounding (needs billing), and the `claude` and `codex` CLIs signed in for agent search.
- `aao`, `cro`: the `claude` CLI signed in. `aao` can also run `codex`.
- `plg`, `ret`, `mon`, `out`, `use`: Node 22+ and Google Chrome. `use` also needs your repo on disk.
- `prd`: your repo on disk and a browser to walk the live product.

Keys go in your environment or `~/.ops/.env`. A source that isn't set up reads "not measured", never an estimate.

## Limits

- The answer panel measures Gemini only. Check ChatGPT, Claude and Perplexity by hand.
- One run proves nothing. The skills wait for three runs and a 30-day window.
- Copying what a winning site ships doesn't prove that's why it wins, so every copied tactic is an experiment.

## Hack on it

Clone and link (don't copy), since the scripts import `lib/` by relative path:

```bash
git clone https://github.com/rhinehart514/ops
mkdir -p ~/.claude/skills
for s in ops/skills/*/; do ln -s "$PWD/$s" ~/.claude/skills/"$(basename "$s")"; done
```

Linked skills run as `/seo`, not `/ops:seo`. `examples/` holds a fictional product, Shelfwise, to point `OPS_HOME` at.

### Adding a skill

```bash
node lib/family.mjs new <name> "<the stage it owns>"
```

That writes `skills/<name>/SKILL.md` from the family template and adds TODO rows to this README, [STANDARD.md](STANDARD.md), [docs/ledger.md](docs/ledger.md) and `ask-jacob`. Fill every TODO, then `node lib/family.mjs check` passes. CI runs the same check, so a half-registered skill can't merge. What a skill needs to earn its place is in [STANDARD.md](STANDARD.md#earning-a-place).

MIT. See [LICENSE](LICENSE).
