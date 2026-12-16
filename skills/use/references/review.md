# Review: a screen in conversation

Load this when the owner shows a screen or screenshot and asks what's wrong, how it feels, or how it could be better, and nothing is being built yet. It's the short path through the loop. The full loop is for building.

## The order

1. **Load the product** (`context.mjs`, [situation.md](situation.md)). Which product and screen this is, what's already accepted and rejected for it, and whether what you're looking at matches what was accepted. Drift from an accepted direction is the first finding when it's there.
2. **Three lines of situation:** who, the job, who does it (the person or their agent), and what deserves to lead. If what leads isn't settled, say so: it's the first question back to the owner.
3. **The whole frame** ([use-it.md](use-it.md), section 1), with the overlay from `compose.mjs` (or `--shot` with regions for a supplied screenshot). One diagnosis: what leads, what should, and why the composition says otherwise.
4. **Then the defects that matter**, ranked by what they cost the person, each in one or two lines. Naming and state problems are real findings; they come after the frame, not instead of it.
5. **The call, rendered** ([decide.md](decide.md)): sketch the candidates, cut them, judge them, and show the one you'd ship in the product's own look and real content, beside the runner-up it beat. Say "I'd ship this", not "here are options". When what leads is unresolved (a one-way door), the candidates vary it and that one question goes under **Your call** with your pick. A review edits nothing until the owner says fix or build.
   - **The candidates always include one that cuts, and one that weighs an outside part** ([reframe.md](reframe.md)): name what goes and what it did; for the lead part, say ours or which library and why.
   - **And one that questions the layout itself**: a different shape for the job than the one on screen, from the layout table ([craft/layout.md](craft/layout.md)). If an accepted direction for this screen isn't live (an accepted canvas for a projects page), render that one. Fixing the hierarchy inside the current layout is a fine move, but never the only kind.
6. **Beyond what you asked** ([beyond.md](beyond.md)). One to three things the owner didn't ask about and would want to, ranked across layout, flow, interaction, states, words, motion, structure, what the product hides, agents, phone and other screens: the layout question ("should Projects be a form, a canvas or a shared board?"), the step that could disappear, what could answer the person while they type. Each rendered or storyboarded, as a decision with your pick, never as a change made.
7. **Your call** (one-way doors only) and **Not done** ([confidence.md](confidence.md)). If no candidate questioned the layout, that goes under **Not done**, with why.

## What a review reply looks like

- Lead with the diagnosis, in a sentence the owner can repeat. Answer the question asked first; the unasked things come after it, under their own heading.
- Show the overlay or the rendered moves in the thread; don't describe a picture.
- Every claim says what it rests on: measured, seen live, from the screenshot only, from precedent.
- When the owner asks a follow-up ("but this is one focus?"), answer the question asked and correct your earlier read if it was wrong. Say what changed.
- When the owner reacts, record the reaction ([verdicts.md](verdicts.md)). A reaction in chat is a verdict like any other.

## What a review doesn't need

A review skips peers captured that day, the blind read, the floor and the ledger write, and says so under **Not done**. The rendered moves it shows are sketches: an accept of one is an accept of the direction at sketch stage, and building it goes through the full loop.

## Rendering moves fast

- On a live page, render the move on the page itself: `move.mjs` injects CSS or a script and shoots before and after on desktop and phone, so it's in the product's real fonts, colours and data by construction.
- When the move is a new layout the page can't be bent into, hand-build it, but take the type, colours, spacing and content from the product: `DESIGN.md`, the live CSS (`material.mjs spec --ours=<url>` with no peers measures it), the real copy and counts. A mock in a generic system sans on near-white is the look the owner has rejected before; it makes a good idea look bad.
- Say plainly what's real (captured, running) and what's sketched.
