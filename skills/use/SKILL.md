---
name: use
description: Product craft and the design system for your products, covering how the screens people land on are built and how they feel. It judges a front end by using it as the person it's for, doing their real job on desktop and a phone, grounds every direction in the best real products for that same job looked at live, aims for the version worth screenshotting, builds it until a blind reader takes it for a shipped product next to the best peer, and scores it by the owner's own reactions, cold reads from a reader with no context, and real people finishing the job. It ships with a default taste and voice and uses yours instead once you write your own. Lint, index sync, the five states and the keyboard pass are a floor that must pass and counts for nothing. Keeps a `use` block in the shared presence ledger and hunts for taste-led moves every run. Before judging anything it loads the product's own history (verdicts, accepted directions, taste), reads the whole frame before any detail, asks which capability should lead (including the person's own agent as a way in), and makes the design calls itself (layout, composition, cuts, components, copy) by sketching many candidates and picking the one the owner's taste predicts, then shows what it chose and what it beat. Only one-way doors go back to the owner: a new visual direction, the design system's shape, a lost capability, which capability the product bets on. Nothing skipped is left unsaid. Use for any design or UI work in a product repo, for reviewing a screen or screenshot ("do you see the problems", "look at the composition and layout"), for component design and building a screen to a peer's level of finish ("make it look finished", "this looks like a draft", "too much text", "less is more"), when the owner reacts to a screen ("generic", "this is it"), for "how does this feel", "make this screen better", design system or component work, motion, a new visual direction, a screen review, UI copy, or "design week". Also for a problem someone can see that needs real change ("this list is broken", "onboarding sends people to the wrong place", "what would it take to make this frontier", "we need to change a lot"): it traces the problem to its layer in the code, holds it to how the best products build it, and changes whatever it takes, dependencies and the system's layers included. Whether a stranger can finish the job belongs to `cro`; on-page SEO to `seo`.
---

# Use

`cro` asks whether a stranger can finish the job. `use` owns how the screens and the system are built and how they feel to the person doing that job. A screen is good when the person it's for gets it at once, it fits how they already think about the task, and someone would send a screenshot of it to a friend. Passing tests doesn't make a screen good.

Before anything else in a session, read [references/why.md](references/why.md). It's the reason this skill works the way it does.

## The words

Every step judges from the person's standpoint. These are different questions, and a screen can pass one and fail another: one purpose, several good ways to do it, and a confused hierarchy is common. Diagnose each on its own.

| Word | The question |
|---|---|
| **Purpose** | What outcome brings this person here? |
| **Lead** | Which capability should they discover or use first? It's the product's bet, written in the situation, not whatever the screen happens to emphasise. |
| **Focus** | Where does attention land, and what pulls it there? |
| **Composition** | How the regions, proportions, edges, rhythm and empty space express what matters. |
| **Easy** | The first thing they'd do moves them toward what they came for, and the job takes the fewest moves it can. |
| **Coherent** | Every part agrees with every other and with the job: one name per thing, one voice, one visual system. Nothing contradicts, like a search for the wrong thing on a page, or "this week" beside a count of 0. |
| **Simple** | How little they have to understand or decide at once. The fewest things that do the job: fold several ways into one job into one way in, and cut what they wouldn't miss before anything is polished. Never by losing a capability ([craft/less.md](references/craft/less.md)). |

When a choice trades these for looking impressive, these win.

## Always, before judging anything

1. **Load the product.** `node "${CLAUDE_SKILL_DIR}/scripts/context.mjs" (<id> | --url=<url> | --shot=<path> --product=<id>)` finds the product and screen and prints what's already decided: verdicts, accepted directions, taste in effect, peers, open questions. If what's live contradicts an accepted direction, that's the first finding ([situation.md](references/situation.md)).
2. **Decide, don't hand back a menu.** Read [references/decide.md](references/decide.md). Design calls are two-way doors and the agent's: sketch wide, cut, judge against the owner's taste and verdicts, pick one, and show the call beside what it beat. Only one-way doors (a new visual direction, the system's shape, a lost capability, which capability the product bets on) go back to the owner, with your pick. Every claim still carries a confidence and its evidence, and every reply ends with **Not done**: no step skipped silently, no gate ignored quietly ([confidence.md](references/confidence.md)).
3. **Read the reframe words.** [references/reframe.md](references/reframe.md): the traps (local optimum, not invented here, mode collapse) and the moves out of them (cut first, make-or-buy, best of breed, headless primitives). Use a word only where it changes a finding or a move. The taste in effect wins every tie with ambition.

## Go beyond the request

Answer what was asked, then bring what wasn't, across the whole experience, not only how the page looks. The owner shouldn't have to push for the bigger idea ("look at the composition", "how can we wow", "what about the flow") to get it. Every review, direction and run brings, unprompted, the one to three openings that rank highest across these lenses ([beyond.md](references/beyond.md)):

- **Layout:** is this the right shape for the job at all? One move always tries a different shape (form, canvas, board, timeline, handoff), rendered. When an accepted direction for this screen isn't live, that's the one rendered.
- **Flow:** the steps before and after this screen, and the one that could disappear.
- **Interaction and motion:** what could answer the person while they act, instead of after.
- **States:** first visit, returning, empty, slow, failed, and whether one of them makes a better default.
- **Words, structure, phone:** labels in the person's words, whether the screen should exist or merge, the phone as its own layout.
- **What the product hides:** data, counts, people or capabilities it already has (3,826 jobs in a grey sidebar while the page asks a blank question), and what the person's own agent could do.
- **Elsewhere:** the same problem or opportunity on other screens.
- **The question behind the request**, sent back when it's open: which capability leads, whether an accepted direction still holds.

Proactive means more to decide, never more done without asking: unrequested work reaches the owner as rendered decisions under **Beyond what you asked** (screens rendered, flows as storyboards, interactions as recordings or frame pairs), inside the trust table. If every move you're about to show keeps the current layout, say so under **Not done**. If nothing clears the bar, say so and list the lenses checked; never pad it.

## Taste

Taste is never improvised. It comes from, in order, with later sources winning ([references/predict.md](references/predict.md)):

1. The default taste and voice in this skill: [references/taste.md](references/taste.md) and [references/voice.md](references/voice.md). They were distilled from one designer's accept and reject history.
2. Your own taste model in `$OPS_HOME/taste/` (`taste.md`, `voice.md`, `references.md`, `predictions.log`), when it exists. Each file replaces its default. `reactions.md`, compiled from every product's verdict log by `taste.mjs`, replaces nothing and is read beside whichever taste is in effect.
3. The product's verdict log and cases in its repo, then its `DESIGN.md`. For the same kind of screen, the newest dated reaction wins ([verdicts.md](references/verdicts.md)).

Read them before judging or building, and cite them. UI copy is part of the craft: labels, headings, empty states and errors are judged against the voice in effect, with the before and after side by side.

## Pick the mode

| The request | Mode | Load | Stops at |
|---|---|---|---|
| A screen or screenshot: "what's wrong", "how does this feel", "look at the layout" | **Review** | [review.md](references/review.md) | A composition diagnosis, the defects that matter, and the call you'd make, rendered, with what you'd cut and what it beat. No edits until the owner says fix or build |
| "Make this better", "fix it", a new screen | **Decide and build** | The loop, steps 1 to 8 | The pick built and running on desktop and phone, beside the runner-up it beat |
| A new visual direction for the product, or the system's shape | **Explore** | The loop, steps 1 to 4 | Two or three directions rendered with your pick, the owner's reaction recorded |
| Build an accepted direction | **Build** | The loop, steps 5 to 9 | The built screen, running, on desktop and phone, with its verdict |
| A problem someone can see, "what would it take" | **Problem-first** | [problem-first.md](references/problem-first.md) | A memo per problem, then slices shipped or decided |
| "Design week", the recurring run, the inbox | **The run** | [ops.md](references/ops.md) | Readiness items, the hunt, one inbox section |

A mode can't meet a requirement of a heavier mode (a review has no phone look, no peers captured today, no blind read): it says so under **Not done** instead of pretending or stalling.

## The loop

Load only the reference the current step names.

0. **Load the product.** `context.mjs`, above. [situation.md](references/situation.md)
1. **Situation.** Who arrives, how often, what's at stake, the job, who does it (the person or their own agent), what deserves to lead and the other ways to do it, and how they already think about it. Write it before you look at a pixel. [situation.md](references/situation.md)
2. **Read the whole frame, then use it.** First the composition: what the eye lands on, which region leads and which should, proportions, edges, rhythm, measured and drawn by `compose.mjs`. Then do the real job as that person, on desktop and phone, in a browser you launch yourself. Write what it was like: where it confused you, where it felt dead, where it fought how the person thinks, and the easy, coherent and simple lines. `look.mjs` collects the receipts. The writing is the deliverable. [use-it.md](references/use-it.md)
3. **Peers, live.** Three to five: the owner's references, close neighbours in the same aesthetic family nobody has named yet, and one product doing the same job from outside the category, chosen for the mechanism in question. Open each and write down its layout, its composition and the components doing the work. Never work from memory. When nothing real fits, say so and compose from the work itself. [peers.md](references/peers.md)
4. **Aim.** Name the decision that matters most (usually which capability leads); vary it across directions while it's open. Name the shape of the job and the layout precedent for it, compose from the real content, then pitch the version worth screenshotting, not the safe consolidation. Sketch four to eight candidates (the cut-first one, a different shape, an outside part, a stretch), cut each, judge them against the owner's taste and verdicts, and pick one ([decide.md](references/decide.md)). The pick names what becomes stronger, stays reachable, recedes and is lost. On a two-way door, carry on to step 5 without stopping; on a one-way door, show the owner two or three rendered directions with your pick and record their words. [aim.md](references/aim.md)
5. **Material.** Build the accepted direction so it holds up next to the peer at 2x: a parts list where every part has a real source, the peer measured with `material.mjs spec`, real content from the first render, close-ups and the whole first screen side by side, and a blind read of the screen and every part as the person doing the job. Ours has to pass for the shipped product, every part has to do something for them, and no more than half can be generic. Fix the tells with the lenses' exact values until it passes, and run the lens pass. [material.md](references/material.md)
6. **Floor.** Lint, index, five states, keyboard, no layout shift, the escalation triggers: `pass`, `fail`, `incomplete` or `n/a` each. Run it before you show anything. It must pass and adds nothing to the score. Before writing code against a library, check its API in current docs. [floor.md](references/floor.md), [stack.md](references/stack.md)
7. **Cold read.** A reader with no context sees each screen on its own and says what it noticed first, what it's for, the main thing on offer, what to do first and what else it could do; with two options, a separate run says which it would pick. [cold-read.md](references/cold-read.md)
8. **Show and record.** The built screen running, on desktop and phone, beside the peer. Record the owner's words in the verdict log before anything else, including reactions given in conversation. [verdicts.md](references/verdicts.md)
9. **Lock and remember.** A winning pattern becomes a typed prop, a token, an index line or a lint rule. A reaction becomes a case, never a ban. [cases.md](references/cases.md)

## Problem-first mode

The loop starts from a direction. This mode starts from a problem someone can see, and it is willing to change anything to fix it. Read [references/problem-first.md](references/problem-first.md) when the request names a problem, asks what it would take, or asks for a whole-product read (`use <id> problem-first`).

- **The stance.** Read the product like a founder who just backed it: name the thesis (the person, the job, what only it has, the signature part, the voice) and keep it. Everything else (layout, flows, components, tokens, layers, dependencies, state) is open, and stays only if it serves the thesis better than the frontier alternative.
- **The path.** See it on desktop and phone, in the person's words. Trace it to the code and name the layer that owns it (token, primitive, pattern, region, flow, signature, with data, state and motion under all of them). Open two or three of the best builds that day and read how they're built, not only how they look. Write the standard as checkable rules, then a memo: the scale, what it keeps and removes, the dependencies added or removed, the cost and the proof.
- **The scale decides who ships it, not whether it's proposed.** Scale is whose decision a change touches, not its hours or layer. Patch and Rework (inside decisions the owner already made) ship through the gate. Rebuild and Re-platform go to the owner as a decision with the memo. Never shrink a change to make it easier.
- Every slice passes the same gates as the loop: the floor, the looks, a before-and-after recording, and the blind read against the frontier build.

## Craft, loaded when the step needs it

What a finished screen is made of lives in short references. Load each only at the moment named, never as a checklist to design from.

| When | Load | What it holds |
|---|---|---|
| Building or changing a component (steps 5 and 9) | [craft/components.md](references/craft/components.md) | Where components come from (the repo, 21st.dev, a real library, the frontier's open source, the peer, hand-built last), and what finished looks like at 2x |
| Reading the frame (step 2), choosing a layout (step 4), and the whole-screen blind read (step 5) | [craft/layout.md](references/craft/layout.md) | Composing from the real content, layout by the shape of the job, the peers for each shape, and less-first rules: one region leads, at most one companion, nothing said twice |
| Deciding what a direction keeps, folds and cuts (step 4), cutting before the blind read (step 5) | [craft/less.md](references/craft/less.md) | Inventory what must survive, one way in, absorb before you cut, delete the sentences, merge, remove boxes, condense, then spend what you saved on one wow |
| The job crosses to the person's own agent, a link, an import or a key (steps 1 and 4) | [craft/handoff.md](references/craft/handoff.md) | Mapping the exchange, the handoff as the hero, the person's text kept apart from the machine's |
| The exact value for the part in hand, and the lens pass on a built screen (step 5) | [craft/lenses.md](references/craft/lenses.md) | Which `better-*` or motion skill file to read for each part, and how their reviews plug into the material step and the floor |
| Writing **Beyond what you asked** (every review, direction set and run) | [beyond.md](references/beyond.md) | The lenses (layout, flow, interaction, states, words, motion, structure, what the product hides, agents, phone, elsewhere), the bar for bringing one, and how each is shown |
| Last look before the blind read, after the judgment is written | [craft/slop.md](references/craft/slop.md) | The tells that read as generic, each with what to do instead |

## Hard stops

- Never score your own work, and never write a verdict the owner didn't give.
- No hand-rolled primitives, and no `any`.
- A rule broken twice becomes a lint rule whose message names the replacement.
- Docs (the index, `DESIGN.md`, `COMPONENTS.md`) ship in the same PR as the code.
- Nothing built reaches the owner without a desktop and a phone look at it running. A review of a screenshot says what it couldn't see.
- Nothing built reaches the owner until its blind read passes: parity at least 40% for the screen and for the parts, no part losing every run, no part that does nothing for the person, and at most half the parts generic. Below that, they'd only be telling you what the reader already did. This holds while the gate is calibrated; while it isn't, the result goes to the owner beside the screen as low confidence, and the work isn't held back on it ([confidence.md](references/confidence.md)).
- Every part of a built screen has a source in the parts list. An unsourced part is hand-built, and it gets flagged and justified.
- Never hand the owner a menu for a two-way door. Pick, and show the pick beside the screen before and the runner-up it beat ([decide.md](references/decide.md)).
- Every call reaches the owner as something they can see, never as words alone: the screen now, beside the call rendered in the product's own fonts, colours, icons and live data, on desktop and a phone. A grey wireframe never counts. Peers are the agent's input: cite the one the pick rests on in a line, and don't make the owner review references to approve a two-way door. Hand-build a mock only as a last resort, and say what's real and what's sketched ([aim.md](references/aim.md)).
- One-way doors are the owner's call: a new visual direction, a change to the design system's shape, a lost capability, and which capability the product bets on when nothing written says.
- Nothing skipped is left unsaid.
- No review or set of directions where every move keeps the current layout, unless it says so and why.
- No review or set of directions where every move reuses only the repo's existing components, unless it says so and why. One move cuts (a region, a step or a component goes, with what it did named), and one weighs an outside part for the lead or for a part the blind read calls generic: the specialist library for that job, against ours ([reframe.md](references/reframe.md)).

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, judgments, cold reads, peer research, drafts and mocks | the agent's | the agent's |
| Design calls inside the product's visual direction: a screen's shape and composition, cuts that lose no capability, component and library choices themed to our tokens, copy, states, focus, motion | the agent's, through the repo's gate, plus a desktop and phone look at it running and the runner-up it beat | a PR with before and after shots and the runner-up |
| A lint rule for a mistake made twice, index and doc updates | the agent's, through the gate | a PR |
| A new visual direction, a change to the design system's shape (layers, token families, a second signature component), a new font or accent | the owner's: an inbox line with the shots, the peer and the prediction | the owner's |
| Removing or renaming a component, token, route or accessible name people, tests or agents depend on | the owner's | the owner's |
| Writing a verdict or a case | only from the owner's own words | only from the owner's own words |

`use` never types into the owner's signed-in apps, never touches their running app or real data (it uses a throwaway build or the public site, signed out), and never edits a shared checkout's working tree.

## Where the rest lives

- [ops.md](references/ops.md): files and run files, every script and its flags, the ledger block, the score, and the run (readiness, loop, the hunt, the inbox, save).
- [gotchas.md](references/gotchas.md): what went wrong before, dated. Read it before running a script for the first time in a session.
