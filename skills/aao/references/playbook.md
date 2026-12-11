# AAO playbook

How to do each `agent` checklist item, with evidence and dates. Add what the suite proves, with the suite file and date. Last checked: 2026-12-08.

## task-suite

- 8 to 12 tasks. Write them in the words a person types to an assistant, not in tool names. Sources: the ledger's `prompts` (shared with `geo`), Search Console's top queries, and real calls from the usage logs.
- Each task has `expect` (`tools_any`, `tools_none`, `answer_matches`, `answer_not_matches`, all regexes are case-insensitive) and a `judge` sentence that a strict reader can check from the answer and the tool results.
- A product with more than one server (a public one and a jobs one, say) keeps one task file: a task with `"endpoint": "<name>"` runs against that endpoint from the ledger's `agent.endpoints`, the rest against the file's default. A name the ledger doesn't list stops the run before any agent starts.
- Include one task that tempts invention, such as asking for something private, dark or nonexistent. It passes only when the agent says so instead of making it up.
- Cover each main job the product does, not each tool. A tool no task reaches is a `lean-list` question.
- Changing a task resets its history. Add new tasks instead of editing old ones when you can.

## baseline

`suite.mjs <id> --runs=3`. Record `scores` in the ledger. Re-baseline after a task change.

## usage-logging

Log one line per MCP request: method, tool, client name and version, a keyed hash of the caller, outcome (ok, error, empty), duration, and any `via` listing parameter. Keep it in a long-retention bucket. Provide one command with `--json` output.
- A shape that works: the server writes one structured `[mcp-usage]` log line per request to the host's logging service, routed to a long-retention bucket, and a small script reads it back with `--since` and `--json`. Count probes (initialize, discovery, the tools directories call on connect) apart from real reads, or they swamp the numbers.

## first-call-success

The first call an agent makes is usually its best guess at natural-language arguments. Make that guess work.
- Accept free text in a `query` field and interpret it on the server, or drop words that over-filter and say which ones were dropped.
- When filters return nothing, return the nearest results with a note, not an empty list.
- Evidence, 2026-12-08: an agent's first search call passed free text that repeated two boolean filters it also set. The call returned nothing; the same filters without the free text returned results. The duplicated words over-filtered.

## recovery-semantics

- Errors are tool results with `isError: true` and a message that names the field and the fix, so the agent can retry correctly. Don't use protocol errors for bad arguments.
- An empty result says why (no match, a filter excluded everything, the data isn't public) and names the next call to try.
- A lookup by id or handle that misses says how to find valid ids (which search tool to call).
- Evidence, 2026-12-08: with a feature switched off, a lookup-by-handle tool returned null for every handle. Both agents spent many calls guessing handle spellings, because nothing told them the feature isn't public.

## dark-tools

A tool that answers null or a placeholder to everyone wastes calls and invites guessing. While its feature is off, hide it from `tools/list`, or keep it listed and say in its description and result that the feature isn't public yet. Hiding is a bug fix, not a removal. Check the usage logs first: if outside callers use it, put the change in the owner's inbox.
- 2026-12-08: three listed tools returned null to everyone while an env flag kept their feature private.

## lean-list

- Every description says what the tool returns and when to use it instead of the closest neighbor. Keep it to about 2 sentences. Put the details in parameter descriptions.
- Every parameter has a description. Finite values are enums.
- Watch `tools/list` size in `surface.mjs`. Shrinking it is an experiment, judged by the suite: fewer input tokens or calls with pass rate flat.
- `outputSchema` lets clients validate `structuredContent`. Don't drop it on a hunch. Test trimming it (shared definitions, fewer described fields) as an experiment.

## citable-results

Every item in a result carries its canonical page URL on the product's domain, the original source URL, and the date it was checked. Agents link what they're given, and those links are how answers send people to the product. This also feeds `geo`: an agent's cited answer is a mention.

## compact-results

Agent clients cap how much of one tool result reaches the model. Claude Code replaces an oversized result with a "saved to a file" notice, which an agent without file tools can't open, so the task fails while the server looks healthy. Keep every default result compact (names, counts, links, dates), and put per-item detail behind a parameter such as `detail: "full"`. Check the result size of each list tool on live data, not on fixtures.
- Evidence, 2026-12-08: a listing tool's default result was tens of thousands of characters. Claude Code got only the saved-to-file notice and couldn't name the items, while Codex read the full result. A compact default with detail on request fixed it.

## write-actions

Only when the product's core job is a write (create, submit, book). Expose it with a preview or dry-run step that returns exactly what will change, then a confirm call. Use OAuth 2.0 with scoped access, mark the tool `destructiveHint` where it applies, and make retries safe with an idempotency key. Nothing here gets built ahead of a real user asking an agent to do it.

## Rival servers

For forensics, run the `tools/list` part of `surface.mjs` against a rival's public MCP endpoint (from their `/.well-known/mcp.json`, the MCP Registry or a directory listing). Compare tool count, description style, error shapes and result links. A tactic we lack becomes an `aao` opening, marked as an experiment, never as a fact.
