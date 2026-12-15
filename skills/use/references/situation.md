# The situation

Write this before you open the screen. Every later judgment traces back to it. If you can't fill a line from evidence, say where you'd find it and don't guess: an unfilled line is low confidence, and it goes back to the owner ([confidence.md](confidence.md)).

## First, load the product

Before the situation, and before any judgment of a screen or screenshot:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/context.mjs" (<id> | --url=<url> | --shot=<path> --product=<id>) [--screen=<screen-id>]
```

It finds the product and screen (from a URL's host and path), then prints what's already decided: the taste in effect, the verdicts for this screen and the newest accepts and rejects, the cases, `DESIGN.md`, the peers and how old they are, open predictions, unreconciled verdicts, the blind gate's calibration, and a **Return to the owner** list. Read it. Then open the shots of the verdicts for the same kind of screen ([verdicts.md](verdicts.md)) and name in one line what the accepts share and what the rejects share.

If the screen on the page contradicts an accepted direction (one product's projects page was accepted as a dotted canvas on 2026-12-09, and what was live was a centred form on near-white), say so first. That's drift, and it outranks every defect on the screen. Whether the accepted direction still holds is the owner's call: ask.

With no ledger and no repo, say so and continue; everything you conclude is at most medium confidence.

## The situation

```md
## Situation: <screen or flow>, <product>, <date>

Who: the person who lands here, in their words, not ours (a store owner checking what to reorder before the distributor's cutoff).
How they arrive: search, a shared link, an agent's answer, a bookmark, a notification. Take it from the `seo` and `cro` blocks in the ledger, or the repo's analytics.
How often: once, now and then, or daily. Once means it has to explain itself. Daily means it has to get out of the way.
Stakes: what it costs them if this goes wrong, and what it's worth if it goes right.
The job: the one thing they came to get done, as a verb and an object.
Who does the job: the person, their own agent (Claude, ChatGPT, Codex) acting for them, or both. Where the work crosses from one to the other, read [craft/handoff.md](craft/handoff.md).
What deserves to lead: the capability that most changes what this person can get done. The other ways to do the same job. Which one the product is betting on, and the evidence (a dated verdict, `PRODUCT.md`, data). What the current screen emphasises, said separately from what the product intends. If it isn't settled, write "unresolved" and vary it across the directions instead of assuming it.
Their mental model: the words and shapes they already use for this job, before they ever saw our product. How would they draw it on a napkin? What do they expect to find first?
Our nouns they'd have to learn: every word or object on the screen that exists only because of how we built it. Each one is a cost.
Read or work: are they mostly reading this page, or working through it?
What they should feel: one line (in control, relieved, impressed, curious).
```

Record `who_does_job`, `lead_capability`, `alternatives`, `lead_evidence` and `lead_unresolved` on the screen in the ledger ([ops.md](ops.md)), so the cold read and the blind read can check them.

Where the evidence comes from: the repo's product docs and glossary (the one that maps code words to plain words), the verdict log and cases for the same kind of screen, `cro`'s stranger runs (where first-time visitors stall), and real users' own words when the repo has them.

Two questions do most of the work:

- Would this person understand the screen if all the sentences were deleted?
- If every cell were read aloud to them, which would they want to hear?

A third keeps the first two honest:

- Is the screen's purpose the same as its focus? A screen can have one purpose, several good ways to do it, and a confused hierarchy. Name each separately (the words are in the main skill file).

(Learned 2026-12: on one product's "Start a project", the screen had one purpose, and the agent call was demoted in every direction because nobody had asked which way of starting should lead. The owner wanted the agent handoff to lead.)
