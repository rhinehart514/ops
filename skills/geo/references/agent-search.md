# Agent search: scoring and benchmarks

Last checked: 2026-12-14.

More and more buying starts with "find me something that does X" said to an agent, not typed into a search box. The agent searches, opens a few pages, compares and picks. Agent search optimization is getting picked in that loop. It sits in `geo` because the agent picks from the same off-site footprint the answer engines read: roundups, review and retail pages, Reddit, rivals' pages. `aao` starts after the pick, when the agent uses the product's MCP server.

`scripts/agents.mjs` is the measurement. It sends fresh Claude Code and Codex agents real jobs with only web search and fetch (no memory, settings, plugins or MCP). Each must research the job and commit to one pick. The script records, per run:

- whether the product was **picked**, **shortlisted**, only **mentioned**, or **absent**
- whether the agent opened or saw the product's site
- what it picked instead, and its shortlist
- the searches it ran and the domains it read

## Ledger

```json
"agent_jobs": [
  "I have <problem>. Find me a product or service that <does the job>, and tell me which one to get.",
  "..."
]
```

Write 3–6 jobs the way a person hands work to an agent: the situation and the outcome they want, never the product's name or its category jargon. Cover the main job, a specific buyer (a renter, a 3-person team, a clinic) and the comparison or proof case. Without `agent_jobs` the script uses `prompts`, which are written for chat answers and score lower.

`competitors` names the rivals to score. Products the agents pick that aren't listed join the board automatically, marked "not in the ledger's competitors". Add the top one to `competitors` after the run.

## The score

Per run: picked 1, shortlisted 0.6, mentioned 0.25, absent 0. **Agent search score** = the mean × 100 over every successful run. Every competitor, listed or found, is scored from the same runs. That board is the benchmark: the leader's score is the bar, and the gap is the size of the job.

Also reported: picked, shortlisted and mentioned shares, the share of runs that saw the product's site, the domains the agents saw most (where to show up), and the last three scores.

| Score | Reading |
|---|---|
| 60+ | Agents' default pick for the job |
| 30–59 | A regular pick; check which jobs or agents miss |
| 10–29 | Known but rarely chosen: look at what the leader has on the pages agents read |
| under 10 | Invisible to agents for this job |

## Benchmarks

### Live (2026-12-14)

A home pest-monitoring kit (one of our products), 3 jobs × Claude Code and Codex × 2 runs, 12 runs:

| Product | Score | Picked | Shortlisted |
|---|---|---|---|
| Leader: a UV tracking-station kit sold through pest-supply retailers | 57 | 42% | 25% |
| A consumer security camera (picked for the "prove where they get in" job) | 52 | 42% | 17% |
| Our product | 5 | 0% | 8% |
| The 3 rivals listed in the ledger | 0–8 | 0–8% | 0% |

What this run shows:

- Two of the three products agents chose weren't in the ledger at all. A run is how you learn who you're really up against.
- A 4-run panel the same day had our product picked once (score 25). The 12-run panel had it picked zero times (score 5). Single runs swing hard, so use `--runs=2` or more and compare medians.
- The domains agents read most were retailers and pest-supply shops (walmart.com, domyown.com), trade press (pctonline.com, qualityassurancemag.com) and how-to articles. Those are the openings.

Benchmark a new product the same way: run its jobs, and the board gives you the leader's score as the bar.

### Published numbers

There's no public, independent benchmark yet for how often agents pick a given product. Vendor "AI visibility" tools measure chat answers (the `panel.mjs` side), not agents completing a task. Treat this score as the product's own baseline over time, and the leader on the same runs as the bar.

## Cost and time

In the 12-run benchmark each run took 29–54 seconds, and each Claude run cost $0.11–0.19 (the run file records `cost_usd`; $0.87 for the 6 Claude runs). Codex runs on the signed-in ChatGPT plan. 12 runs took about 3 minutes at `--parallel=4`.

## Gotchas

- An agent that doesn't end with the `PICK:` and `SHORTLIST:` lines is read from its whole answer: the product counts as mentioned at most. `formatted: false` in the run file marks those.
- Brands group by the first word of the name, so "Victor Smart" and "Victor VLINK" merge in the found list. Listed rivals are matched by their full names and aliases (`{ "name": "...", "aliases": [], "domain": "..." }`).
- Codex reports fewer of the pages it read than Claude does, so `visited` undercounts for Codex.
- The agents use the signed-in Claude Code and Codex accounts, with settings, memories and plugins stripped. A run never touches the product or posts anything.
