---
name: aao
description: Agent action optimization (AAO) for your products. Makes each product's MCP server and agent endpoints something outside agents (Claude, ChatGPT/Codex) actually complete tasks with. It runs a fixed suite of real tasks through real agents against the live server, reads production MCP usage logs, fixes what makes agents fail, retry or waste tokens, and judges every change by re-running the suite. Keeps an `agent` block in the shared presence ledger so each run picks up where the last stopped. Use when the owner asks whether agents can use a product, about MCP tool quality, tool descriptions or schemas, "can ChatGPT/Claude do X with our MCP", agent task success, tool-call errors, MCP usage, AAO, or "agent week". Listing the server in directories belongs to `geo`; llms.txt and on-site agent pages belong to `seo`.
---

# AAO

`seo` gets a product found by search. `geo` gets it named by AI. `aao` gets it used by agents: an outside agent with only the product's MCP server should finish the jobs people hand it, on the first call, without guessing. This skill measures that with real agents on the live server, fixes what breaks it, and keeps score.

The only score is the suite. A rubric or a file count is not evidence. A change is kept when the suite says it helped.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (owns `items`), `cro` (owns `conversion`), and `plg`, `ret`, `mon` and `out` (each owns the block with its name). `aao` owns `agent`. All of them write `opportunities`, tagged `"skill": "aao"` for this one.
- Task suite: `$OPS_HOME/presence/<id>/agent-tasks.json`. Runs: `$OPS_HOME/presence/<id>/surface-<date>.json`, `suite-<date>.json`.
- Facts: `$OPS_HOME/facts/<id>.json`. How-to for every item, with evidence and dates: [references/playbook.md](references/playbook.md).
- Product list and owners: `$OPS_HOME/projects.json`. Only products whose ledger has `agent.endpoints`.

Scripts (Node 20+, no install). Run them from this skill's directory. Both read the ledger:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/surface.mjs" <id>    # discovery files + tools/list per endpoint: size, output-schema share, lint
node "${CLAUDE_SKILL_DIR}/scripts/suite.mjs" <id> [--agents=claude,codex] [--runs=3] [--only=a,b] [--judge=off]
```

`suite.mjs` runs each task through the installed `claude` and `codex` CLIs on your own sign-ins (no API key). Each run gets an empty directory, only the product's MCP server, no web and no shell, a neutral system prompt, and none of your instructions, plugins or apps. Codex gets a throwaway `CODEX_HOME` holding only `auth.json`. A Haiku judge grades each answer against the task's criterion, using the tool results it was given. Per agent it reports pass rate, first-call success, calls, repeat calls, errors, empty results, input tokens and time.

## Ledger block

```json
"agent": {
  "endpoints": [{ "name": "public", "url": "https://example.com/mcp" }],
  "usage": { "cwd": "<path to the product repo>", "cmd": "<your usage summary command> --since 30d --json", "needs": "whatever that command signs in to" },
  "scores": { "date": "2026-12-08", "suite": "suite-2026-12-08.json", "claude": 70, "codex": 80 },
  "items": { "first-call-success": { "status": "todo", "url": null, "date": null, "experiment": null, "note": "" } },
  "experiments": [ { "id": "aao-001", "date": "", "change": "", "commit": "", "tasks": [], "before": "suite-….json", "after": null, "verdict": "pending" } ]
}
```

Item status is `todo`, `in-pr`, `held` (an experiment is measuring it), `done` (live and the suite or a live call shows it) or `n/a` (with a reason). Never mark `done` from memory.

## Checklist

For every product with an MCP server or agent API. How to do each one is in the playbook.

| Item | What done looks like |
|---|---|
| `task-suite` | 8 to 12 tasks in buyer words, from the ledger prompts, Search Console queries and usage logs, each with a judge criterion and one task that tempts invention |
| `baseline` | `suite.mjs --runs=3` on both agents, scores in the ledger |
| `usage-logging` | every tool call logged with tool, client, outcome and empty/non-empty; a command that summarizes it |
| `first-call-success` | the obvious first call works: natural-language arguments are tolerated or rejected with the exact fix |
| `recovery-semantics` | errors and empty results say why and which call to try next, as `isError` tool results, not thrown protocol errors |
| `dark-tools` | no listed tool that returns null or a placeholder; hidden while its feature is off |
| `lean-list` | every tool earns its place: overlapping tools merged, descriptions say when to use it instead of its neighbor, `tools/list` sized for agents |
| `citable-results` | every result carries the canonical URL, source and date so agents can link and cite (feeds `geo`) |
| `compact-results` | every default result fits inside agent clients' per-tool output limits; detail sits behind a parameter |
| `write-actions` | if the product's core job is a write, it's exposed with a preview or confirm step and OAuth; otherwise `n/a` |

Order: `task-suite`, `baseline`, `usage-logging`, then whatever the baseline shows fails most often.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, suites, surface, usage reads | the agent's | the agent's |
| MCP server code (descriptions, schemas, errors, hiding dark tools) | the agent's, shipped through the repo's release rule, then the suite on prod | PR with the suite result for the owner |
| Removing or renaming a tool or field outside agents may depend on | the owner's: one inbox line with the usage-log evidence (calls in 30 days) | the owner's |
| New write tools, auth changes, release switches (for example an env flag that makes a feature public) | the owner's | the owner's |
| Directory submissions | `geo`'s | `geo`'s |

Removing a tool counts as renaming what people depend on. Hiding a tool that returns null to everyone is a bug fix. Say which one it is.

## The run

**Done:** every product with an agent endpoint has a fresh surface and suite run, the ledger's `agent` block is current, at most 3 moves per product are shipped and verified on prod or sit in a PR, every shipped move is an experiment with a before suite, and one inbox section lists what waits on the owner.

1. **Load.** Read the ledger. No `agent` block: create it with the endpoints from the live site (`/.well-known/mcp.json`, the repo) and every checklist item. No task file: write one (playbook, `task-suite`).
2. **Measure.** Run `surface.mjs`, then `suite.mjs` (`--runs=3` whenever a verdict depends on it). Run the `usage` command and summarize real callers: which tools get called, by which clients, error and empty rates, and tools nobody calls.
3. **Judge open experiments.** Re-run the experiment's tasks with `--runs=3` on both agents. Compare with its `before` suite: `kept` when pass rate rises or calls, repeat calls or input tokens fall with pass rate flat; `harmed` when pass rate falls; otherwise `inconclusive`. Revert a `harmed` change by the trust table.
4. **Find the moves**, up to 3 per product, in this order:
   1. **Failures.** Every failing run. Read its calls and result excerpts in the suite file, find the cause in the server code, and name the tool and file.
   2. **Waste.** Passing runs that took repeat calls, hit empty results, or loaded far more tokens than the other agent.
   3. **Checklist.** The next open item.
   4. **Openings.** This runs every time, and it is the whole run once failures and the checklist are clear. Look for jobs agents could do with this product but can't yet, not only for what's broken:
      - **Asked, not answerable.** Questions people put to assistants that our data could answer: `geo` panel prompts where we weren't named, Search Console queries from `seo`, and real usage-log calls that came back empty. Each is a missing tool, a missing filter or a missing field.
      - **Callers who leave.** Clients that connect and list tools but never call one, or call once and stop. Find which tool they reached for and why it failed them.
      - **Tools nobody calls.** Merge, rename or describe them better, or hide them (the owner decides on removal).
      - **What the site does that agents can't.** Every page a person can use with no matching tool is an opening.
      - **Rivals' servers.** Once a month, run `surface.mjs` logic against the top 2 rivals' public MCP endpoints and compare tools, descriptions, errors and result links.
      - **New surfaces.** Once a month, check new agent clients, app directories and MCP spec changes (client output limits, deferred tool loading, new annotations). Hand listings to `geo`.
      Each opening carries its receipt (prompt, query, log line or rival URL, with the date). Rank by tasks it would unlock times real-usage weight, divided by hours. Keep the top 5 `open`, mark the rest `dropped` with a reason, and never re-propose a dropped one. If the hunt finds nothing, say "none found" and list the sources checked.
   Each move traces to a suite run, a usage-log line or a live call. A task can be wrong too: if the judge criterion is unfair, fix the task, note it, and don't count that run.
5. **Ship.** Read the repo's AGENTS.md, make the change, run its gate, release by its rule. Then on prod: run the failing tasks again (`--only`) and a live `tools/list`. Add the experiment with its `before` suite file and commit. An `owner: other` product gets a PR with the before and after runs.
6. **Inbox.** Write `## Agents (aao)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/AAO.md` and show it to the owner. Parts: decisions (`- [ ]`, cheapest first, with minutes), shipped (change, prod check, experiment), and scores (pass rate and first-call success per agent, this run against the last).
7. **Save.** Write the ledger's `agent` block with `scores` and `updated`. If `OPS_HOME` is a git repo, commit `presence/` by path.

## Judging what worked

- One suite run is noisy. Call movement only on `--runs=3`, and compare with the last three runs of the same tasks.
- The suite tests Claude Code and Codex. ChatGPT's and Claude's own apps load tools differently (deferred tool search, apps, carousels). When a change targets one of them, check the top 3 tasks there by hand and say so.
- Pass rate is the headline. First-call success, repeat calls and input tokens are what a good change moves while pass rate holds.
- Changing a task's prompt or criterion resets its history. Note it in the task file.

## Gotchas

- Codex reads the local disk even in its read-only sandbox. On Dec 8, 2026, it answered a repo question from a local checkout of the product instead of the server. The suite fails any run with shell or file actions. Never weaken that.
- A Codex account with ChatGPT apps may include the product's own app. Without the throwaway `CODEX_HOME` and `features.apps=false`, Codex calls the app instead of the server under test.
- The two agents pay very different costs for the same server. 2026-12: on one server whose `tools/list` was mostly `outputSchema`, Codex's median run loaded about three times the input tokens of Claude Code's, and Codex seems to load more of that list. The cause isn't confirmed, so test it as an experiment before acting on it.
- 2026-12: a tool whose full result exceeded Claude Code's per-tool output limit reached Claude only as a saved-to-file notice. Keep default results compact and put detail behind a parameter.
- The judge sees the first 4,000 characters of each result and fails an answer only for facts the results contradict or for missing the criterion. On Dec 8, 2026, at 1,200 characters it failed correct answers it could not verify. Still read the full run before calling a failure a product defect.
- The suite runs on your Claude and ChatGPT subscriptions. `cost_usd` in Claude runs is the list-price equivalent, not a charge. A 10-task, 2-agent, 3-run suite takes about 10 minutes.
