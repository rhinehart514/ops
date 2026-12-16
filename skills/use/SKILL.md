---
name: use
description: Product craft and the design system for your products, covering how the screens people land on are built and how they feel. It judges a front end by using it as the person it's for, doing their real job on desktop and a phone, grounds every direction in the best real products for that same job looked at live, aims for the version worth screenshotting, builds it until a blind reader takes it for a shipped product next to the best peer, and scores it by the owner's own reactions, cold reads from a reader with no context, and real people finishing the job. It ships with a default taste and voice and uses yours instead once you write your own. Lint, index sync, the five states and the keyboard pass are a floor that must pass and counts for nothing. Keeps a `use` block in the shared presence ledger and hunts for taste-led moves every run. Before judging anything it loads the product's own history (verdicts, accepted directions, taste), reads the whole frame before any detail, asks which capability should lead (including the person's own agent as a way in), and brings everything it isn't highly confident about back to the owner instead of guessing or silently skipping. Use for any design or UI work in a product repo, for reviewing a screen or screenshot ("do you see the problems", "look at the composition and layout"), for component design and building a screen to a peer's level of finish ("make it look finished", "this looks like a draft", "too much text", "less is more"), when the owner reacts to a screen ("generic", "this is it"), for "how does this feel", "make this screen better", design system or component work, motion, a new visual direction, a screen review, UI copy, or "design week". Also for a problem someone can see that needs real change ("this list is broken", "onboarding sends people to the wrong place", "what would it take to make this frontier", "we need to change a lot"): it traces the problem to its layer in the code, holds it to how the best products build it, and changes whatever it takes, dependencies and the system's layers included. Whether a stranger can finish the job belongs to `cro`; on-page SEO to `seo`.
---

# Use

`cro` asks whether a stranger can finish the job. `use` owns how the screens and the system are built and how they feel to the person doing that job. A screen is good when the person it's for gets it at once, it fits how they already think about the task, and someone would send a screenshot of it to a friend. Passing tests doesn't make a screen good.

## The words

Judge from the person's standpoint, each question on its own: a screen can pass one and fail another.

| Word | The question |
|---|---|
| **Purpose** | What outcome brings this person here? |
| **Lead** | Which capability should they discover or use first? The product's bet, not whatever the screen happens to emphasise. |
| **Focus** | Where does attention land, and what pulls it there? |
| **Composition** | How regions, proportions, edges, rhythm and empty space express what matters. |
| **Easy** | The first thing they'd do moves them toward what they came for, in the fewest moves. |
| **Coherent** | Every part agrees with every other and with the job: one name per thing, one voice, one visual system. |
| **Simple** | How little they have to understand or decide at once. Cut what they wouldn't miss before polishing anything, never by losing a capability. |

When a choice trades these for looking impressive, these win.

## Before judging anything

1. **Read the product's history.** The verdict log (`design/verdicts/log.md`), its cases, then `DESIGN.md`. For the same kind of screen the newest dated reaction wins. `node "${CLAUDE_SKILL_DIR}/scripts/context.mjs" (<id> | --url=<url> | --shot=<path> --product=<id>)` prints all of it when the product has a ledger. If what's live contradicts an accepted direction, that's the first finding.
2. **Taste is never improvised.** It comes from, later winning: the default [taste.md](references/taste.md) and [voice.md](references/voice.md) (distilled from one designer's accept and reject history), your own `$OPS_HOME/taste/` files when they exist, then the product's verdict log. Cite what you lean on. UI copy is judged against the voice in effect, before and after side by side.
3. **Say what each claim rests on** (measured, seen live, the screenshot only, precedent) and end every reply with **Return to you** (what needs the owner, with your pick) and **Not done** (every step skipped, and why). Nothing is skipped silently.

## Pick the mode

| The request | Mode | Load | Stops at |
|---|---|---|---|
| A screen or screenshot: "what's wrong", "how does this feel" | **Review** | [review.md](references/review.md) | A composition diagnosis, the defects that matter, 1 to 3 rendered moves |
| "Make this better", a new screen, a direction to choose | **Explore** | The loop, steps 1 to 4 | Directions rendered, the owner's reaction recorded |
| Build an accepted direction | **Build** | The loop, steps 5 to 8 | The built screen, running, on desktop and phone |
| A problem someone can see, "what would it take" | **Problem-first** | [problem-first.md](references/problem-first.md) | A memo per problem, then slices shipped or decided |
| "Design week", the recurring run | **The run** | [ops.md](references/ops.md) | Readiness items, the hunt, one inbox section |

A lighter mode says what it couldn't do under **Not done** instead of pretending.

## The loop

1. **Situation.** Who arrives, the job, who does it (the person or their own agent), what deserves to lead, and how they already think about it, before you look at a pixel. [situation.md](references/situation.md)
2. **Use it.** The whole frame first: what the eye lands on, which region leads and which should. Then do the real job as that person on desktop and a phone, in a browser you launch yourself, and write what it was like. [use-it.md](references/use-it.md)
3. **Peers, live.** Three to five real products doing the same job, opened today, one from outside the category. Write down their layout and the components doing the work. Never from memory. [peers.md](references/peers.md)
4. **Aim.** Name the decision that matters most (usually which capability leads) and vary it across two or three directions, one a stretch. One questions the layout itself; one cuts something. Render each in the product's own fonts, colours and live data beside the live screen and the peer (`move.mjs` renders one on the live page). Never a grey wireframe, never words alone. [aim.md](references/aim.md)
5. **Build** the accepted direction so it holds up next to the peer at 2x, with real content from the first render and real parts (the repo's, a real library's, the peer's pattern) before hand-built ones. [material.md](references/material.md), [craft/components.md](references/craft/components.md)
6. **Floor.** The repo's lint, the five states, keyboard, no layout shift. It must pass and adds nothing to the score. [floor.md](references/floor.md)
7. **Show and record.** The built screen running, on desktop and phone, beside the peer. Record the owner's words in the verdict log before anything else, including reactions given in conversation. [verdicts.md](references/verdicts.md)
8. **Lock.** A winning pattern becomes a typed prop, a token, an index line or a lint rule. A reaction becomes a case, never a ban. [cases.md](references/cases.md)

Every review and direction set also brings one to three openings the owner didn't ask for (layout, flow, states, words, what the product hides, the person's own agent), each rendered as a decision with your pick, never as a change made ([beyond.md](references/beyond.md)).

Optional checks: a cold read by a reader with no context ([cold-read.md](references/cold-read.md)) says whether a stranger gets what the screen is for, and the blind read against the peer ([material.md](references/material.md)) names generic parts. Neither predicts the owner's taste (measured 2026-12-16: a cold reader's pick matched the owner's in 6 of 12 known pairs, and blind parity never passed a whole screen in 29 runs, including one the owner accepted), so never offer their result as a reason to pick a direction, and never hold work back on it. `eval-use.mjs` re-checks both against the verdict log every run.

## Hard stops

- Never score your own work, and never write a verdict the owner didn't give.
- Nothing built reaches the owner without a desktop and a phone look at it running. A review of a screenshot says what it couldn't see.
- Every move reaches the owner rendered, in the product's own look, beside the real screen now.
- No hand-rolled primitives, and no `any`. A rule broken twice becomes a lint rule whose message names the replacement.
- Docs (the index, `DESIGN.md`, `COMPONENTS.md`) ship in the same PR as the code.
- A new visual direction or a change to the design system's shape is the owner's call.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, judgments, cold reads, peer research, drafts and mocks | the agent's | the agent's |
| UI changes inside the accepted direction (copy, layout fixes, states, focus, a component built properly) | the agent's, through the repo's gate, plus a desktop and phone look at it running | a PR with before and after shots |
| A lint rule for a mistake made twice, index and doc updates | the agent's, through the gate | a PR |
| A new visual direction, a change to the design system's shape (layers, token families, a second signature component), a new font or accent | the owner's: an inbox line with the shots, the peer and the prediction | the owner's |
| Removing or renaming a component, token, route or accessible name people, tests or agents depend on | the owner's | the owner's |
| Writing a verdict or a case | only from the owner's own words | only from the owner's own words |

`use` never types into the owner's signed-in apps, never touches their running app or real data (it uses a throwaway build or the public site, signed out), and never edits a shared checkout's working tree.

## Where the rest lives

[ops.md](references/ops.md) has every script, its flags, the ledger block and the run. [gotchas.md](references/gotchas.md) is what went wrong before: read it before running a script for the first time in a session. [craft/](references/craft) holds layout by the shape of the job, cutting, handoffs, the lenses and the slop tells; load one when the step in hand needs it. [why.md](references/why.md) is the reasoning behind all of this.
