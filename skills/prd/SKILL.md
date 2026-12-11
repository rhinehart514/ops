---
name: prd
description: Product shape (PRD) for your products. Upstream judgment on what the product should be before anyone builds or polishes it. It questions what exists, cuts and merges flows, fields and objects nobody needs to finish the job, scouts real capabilities (public APIs, datasets, MCP and A2A endpoints, current model abilities) that make a manual step vanish, finds zero-friction wedges, and gates every new surface. It never edits production code. Every move reaches the owner as a decision with evidence and a rendered current-vs-proposed view. The owner's accept, reject or defer is the score, then whether the sibling skill that built it kept it. Accepted moves go to the right sibling as a handoff brief. Keeps a `prd` block in the shared presence ledger. Use when the owner asks what to build, cut or merge, "why does this exist", "this feels bloated", "what should this become", scope or roadmap calls, a wedge or a free tool to pull people in, "what could we leapfrog with", an area deep-dive (`prd <area>`), `prd explore`, or "product week". Boundaries: how screens look and feel is `use`; whether a stranger finishes the job is `cro`; shared outputs are `plg`; return loops are `ret`; agent tool parity is `aao`; what gets charged is `mon`.
---

# PRD

Every other skill makes the product that exists better at one stage. `prd` decides what should exist. It runs upstream of `use` and the rest of the family, and it hands them accepted moves, never code.

A good run removes more than it adds. The best move is usually a step, field or screen that vanishes because the product now does that work itself.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (`site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg`, `ret`, `mon`, `out` and `use`. `prd` owns `prd`. All of them write `opportunities`; this skill tags its own `"skill": "prd"` and tags handoffs with the sibling that will build them.
- Run files in `$OPS_HOME/presence/<id>/`: `prd-map-<date>.md` (flows and objects as they are), `prd-run-<date>.md` (the moves), `prd-shape-<date>.html` (the rendered view). A second run that day gets `-2`.
- The product repo comes from `path` in `$OPS_HOME/projects.json`. Read it through `git show origin/main:<file>` when it's a shared checkout. Never write to it.

## Ledger block

```json
"prd": {
  "mode": "readiness | loop",
  "icp": { "who": "", "job": "", "source": "repo doc, live copy or the owner's words", "date": "" },
  "map": { "date": "", "file": "prd-map-….md", "flows": [ { "id": "", "steps": 0, "objects": [] } ], "objects": [] },
  "items": { "icp": { "status": "todo", "date": null, "url": null, "note": "" } },
  "calls": [ { "id": "prd-001", "date": "", "area": "", "track": "cut | merge | modularize | deepen | wedge | new | upgrade",
               "move": "", "evidence": "", "deletes": "", "call": "pending | accept | reject | defer", "why": "the owner's words",
               "handoff": { "skill": "use", "opportunity": "", "done_when": "" }, "outcome": null } ],
  "hunt": { "date": "", "sources_checked": [], "dropped": [ { "what": "", "why": "" } ] }
}
```

`calls` is the decision log. Newer calls in the same area supersede older ones. A rejected move is never pitched again unless the capability or context behind it changed, and the new pitch names what changed.

## Boot

Before printing anything:

1. Read the `prd` block, its `calls` and every other block's `opportunities`, `cro`'s stalls, `aao`'s empty or failed calls and `use`'s rejects.
2. Read the repo: routes, core objects, data models, any product or ICP doc.
3. Walk the live product signed out in a browser you launch yourself (an owner-made test login if one exists), desktop and phone. Note real states, real data and where the job stalls.
4. Ask the owner a question only if the ICP or goal is genuinely unclear after all of that.

## Judgment

Apply these silently. Don't print them as checklist fields.

1. **The ICP decides.** Judge every move by what the target customer wants and will use. A one-click integration that saves them real work is in; weight they don't care about is out.
2. **One mental model.** Dissolve a new capability into an existing object or flow before adding a tab, settings page or sidebar.
3. **Do the work first.** Background execution, live data, external APIs and MCP or A2A tools should finish the job before the user asks. A 10-minute chore becomes one tap or none.
4. **Compounding pull.** Prefer what makes the product sharper every time someone returns. No fake streaks, badges or notification spam.
5. **Lightest form wins.** Push each idea down the ladder before showing it: invisible background upgrade, then in-place upgrade of an existing object, then on-demand, then a new surface. Price the hidden weight (OAuth walls, brittle APIs, empty states, upkeep). Kill bloated ideas before the owner sees them.

## Modes

### Question and cut (`prd`, the default)

For auditing what exists, fighting sprawl or prepping a build cycle.

1. Map the core flows and objects as they exist today, from the repo and the walk. Write `prd-map-<date>.md`.
2. Subtraction pass: the modules, steps, fields and options nobody needs to touch to finish the job.
3. Ask why each exists, then propose:
   - **Cut**: remove a module, step or option that adds weight without helping finish the job.
   - **Merge**: collapse duplicate pages, flows or objects into one.
   - **Modularize**: consolidate repeated one-offs, or split a bloated surface into clean parts.
4. Every cut and merge cites evidence: a file and line, a route, a shot from the walk, or a count from another skill's block.

### Explore and shape (`prd explore`)

For leapfrogging the current product.

1. **Work back from effort.** List every moment the user types, copy-pastes, waits, checks by hand or leaves the site to finish the job.
2. **Scout, live and dated.** Real, working capabilities that remove that work now: public APIs, open datasets and webhooks that already hold the answer; hosted MCP servers and A2A endpoints the product can call in the background; current model abilities (multimodal parsing, structured extraction, fast background runs) that turn a multi-step form into one paste; the best shipped products doing adjacent jobs, studied for which steps they deleted and what they hand the user before being asked. Open each one that day. Never from memory.
3. **Three tracks:**
   - **Deepen** (3 to 5): upgrade an existing flow or object with a stronger capability and little new UI.
   - **Wedge** (1 to 3): a zero-friction slice of the real product. It works from one paste, URL or click with no signup wall first, gives a real result in seconds, and leads naturally into a core object.
   - **New, gated** (0 to 2, empty is fine): only with a real capability shift, proof users leave to do it elsewhere, or an unfair existing asset. State the risk, what it replaces and the cheapest proof before building the whole thing.

### Area deep-dive (`prd <area>`)

For one surface, route or object (`prd builders`, `prd events`).

1. Map what the user can do there today against what they're trying to pull off.
2. Scout the data, tools and patterns that would let them do more right there.
3. Rank upgrades from lightest (automatic, in the background) to the biggest gain (an in-place tool or workflow), each naming the clutter it replaces.

## Output

The owner should be able to scan and decide in seconds.

- The full run, with every receipt (`file:line`, routes, scripts, shots, counts), goes in `prd-run-<date>.md` and the ledger. The chat reply is the board, not the receipts.

### Chat reply rules

- **No prose paragraphs. No flat numbered lists. No file paths or code jargon in chat.** Keep technical receipts (`file:line`, routes, scripts) in `prd-run-<date>.md` and the ledger.
- **Lead with 1 sentence:** the core finding and the net surface change.
- **Organize into sectioned tables by track** (`### Cut & Merge`, `### Deepen`, `### Wedge`, `### New (gated)`), with the columns that section needs (`Move | Area | What changes | Deletes | Handoff`, or `Bet | Entry | Instant result | Gate / proof | Handoff`). Skip an empty track. Keep every cell under 12 words so the owner can scan the whole run in 15 seconds.
- **Close with 3 short lines max:** Owner calls, Not verified, and links to `prd-shape-<date>.html` + `PRD.md`.

Shape of a reply, for the example product:

```markdown
The demo answers in seconds; a real store owner takes 14 steps to a first reorder. Accepting all 3 moves cuts that to 8.

### Cut & Merge
| Move | Area | What changes | Deletes | Handoff |
|---|---|---|---|---|
| Merge | Account entry | First reorder creates the account | Sign-up page, empty dashboard | use |

### Deepen
| Move | Area | What changes | Deletes | Handoff |
|---|---|---|---|---|
| Deepen | Setup | Supplier filled from the ISBN | Supplier field | use |
| Deepen | Monday | Low-stock list waits, ready to approve | Weekly manual count | ret |

Owner calls: the October board says chains, the live copy says single stores. Run followed single stores.
Not verified: signed-in dashboard (no test login), Stripe counts.
Files: prd-shape-2026-12-08.html · PRD.md
```

### The shape page

- Every run that compares structural options, maps flows or deep-dives an area also writes `prd-shape-<date>.html`: one standalone page, no build step, opened and checked in a browser before it's shown. Current against proposed flows side by side, a capability ladder, or a stripped-down screen showing where the new capability sits and what it removes. Cuts are drawn as removed, not described.
- Its look is editorial: warm paper (`#FAF9F6`, `#F5F4F0`), charcoal ink (`#191918`), muted text (`#6B6A66`), 1px hairlines (`#E5E3DC`), one restrained accent from the product, generous whitespace, tabular numbers. No neon gradients, dark-mode glow or bento grids.
- How the real screens should look is `use`'s call. The shape page shows structure; it never stands in for a design direction.

## The score

1. The owner's calls: accept, reject or defer, in their words, logged in `prd.calls`. Never score your own taste or write a call the owner didn't make.
2. Whether accepted moves shipped and held: the sibling's own verdict on the experiment or bet that built it (KEEP, KILL, INCONCLUSIVE), copied into `outcome` with its run file.
3. Net surface: routes, steps on the core flow and fields the user must touch, counted from the repo and the walk, before and after accepted moves. Fewer is the default goal; a move that adds surface says what it earns.

## Handoffs

When the owner accepts a move, log the call, then write an opening to `opportunities` tagged with the sibling that builds it, carrying a brief that stands alone:

1. The move, in plain words.
2. What changes and what gets deleted.
3. The approved shape page, by path, if there is one.
4. Done when: how we'll know the user got the capability, in terms the sibling already measures.

| Accepted move | Goes to |
|---|---|
| Cutting a module, merging views, building an accepted capability or screen | `use` |
| A wedge, or anything that makes an artifact people share | `plg` |
| A reason to come back (fresh live state, work done while away, alerts on change) | `ret` |
| A job agents should be able to do through MCP or A2A | `aao` |
| Friction or conversion exposed by a cut | `cro` |
| Distribution for a new wedge or public surface | `seo`, `geo`, `out` |
| A capability that justifies a paid tier or packaging change | `mon` |

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, maps, shape pages, scouting | the agent's | the agent's |
| Handoff openings for an accepted move | the agent's | the agent's |
| Any edit to the product repo | never: a sibling builds it | never |
| Cutting, merging or renaming anything people or agents depend on | the owner's call, then the sibling's trust table | the owner's |

## The run

**Done:** the map is current, 1 to 5 moves are in front of the owner as decisions with evidence and a shape page, every past accepted move has a handoff and an outcome or a reason it has none, and one inbox section lists it all.

**Readiness mode** (the default, works at zero traffic):

| Item | Done looks like |
|---|---|
| `icp` | Who and the job, from a repo doc, the live copy or the owner's words, with the source |
| `map` | `prd-map-<date>.md` from the repo and a live walk on desktop and phone |
| `subtraction` | One question-and-cut pass with evidence on every move |
| `frontier` | One explore pass with every capability opened live and dated |
| `calls` | Every move shown to the owner has a call, or sits `pending` in the inbox |

**Loop mode** starts once 5 accepted moves have a sibling verdict. From then on each run reports acceptance rate, how many accepted moves the siblings kept, and net surface against the last run.

**The hunt** runs every time and is the whole run once readiness is done. Sources, by weight:

1. Gaps between the other skills' blocks: a query `seo` found with no page, a call `aao` saw come back empty, a step where `cro`'s strangers stall, a screen `use` keeps getting rejects on.
2. Moments of manual effort in the walk (typing, pasting, waiting, leaving the site).
3. New capabilities this month: API and dataset releases, MCP and A2A servers, model releases, each opened live with the date.
4. Rivals and adjacent products, monthly: which steps they deleted, read from their live product and changelog.

Each opening carries a receipt and a rank (people reached ÷ hours to build). Keep the top 5 `open` tagged `"skill": "prd"`, drop the rest with a reason, never re-propose a dropped one. If the hunt finds nothing, write "none found" and list the sources checked.

**Inbox.** `## Product (prd)` in `$OPS_HOME/reports/<date>/INBOX.md` during a weekly run, otherwise `$OPS_HOME/reports/<date>/PRD.md`. Decisions (each move as a `- [ ]` line with its shape page), handed off (move, sibling, opening), movement (acceptance, kept, net surface), not measured.

**Save.** Write the `prd` block by reading the ledger, changing only `prd` and `opportunities`, and writing it back. If `OPS_HOME` is a git repo, commit `presence/` by path.

## Gotchas

None yet. `prd` joins under the standard's rule that a skill runs once on a real product before joining; add what that first run teaches here, with the month.
