# Material

Direction is what the screen is. Material is what it's made of: type, spacing, edges, colour, imagery, components, motion, the last 2px. Every part answers to the person using it: what does this do for me right now, and could it only be this product's? A layout that passes doesn't mean the screen does. Directions accepted at sketch stage often fail once built for real, on material: the owner takes the structure and rejects what it's made of ("the components are generic", "not aggressive enough"). An accepted direction isn't the finish line. It's where this step starts.

Load [craft/components.md](craft/components.md) before building, [craft/lenses.md](craft/lenses.md) for the exact values of the part in hand, [craft/less.md](craft/less.md) while cutting, and [craft/slop.md](craft/slop.md) as the last look before the blind read.

## 1. Parts list, before any code

Write one line per visible part of the accepted direction, the shell included (nav, search, sign-in): the person sees all of it.

```md
| part | for the person, right now | its flavour (what only we'd have) | source (URL, opened today) | what we take | what we change |
|---|---|---|---|---|---|
| reorder row | "is this worth reordering, and by when" | the book's own cover, the distributor's cutoff as the dark tile | 21st.dev/r/<id> (a list with covers, live) | cover left, two-line title, date as mono | our tokens |
| headline | "this is what to reorder this week" | the week's count set large over the shelf photo | linear.app (live) | 64px, -0.02em, two lines max | our display face, our ink |
```

- **For the person** is said in their words, from the job you did in the first read. If you can't write it, the part does nothing for them: cut it ([craft/less.md](craft/less.md)) before you finish it. A banner that's only mood, a count repeated from the nav and a search for the wrong thing all fail here.
- **Flavour** comes from the product's own subject, never from decoration: its real data, place, people and verbs, and the one signature part only it has. If the cell could be pasted into another product's table, the part is generic ([craft/components.md](craft/components.md)).
- Every part has a source: a 21st.dev component, a real library, a shader package, or the peer's own CSS read with `spec`. "I'll just make a div" isn't a source.
- A part with no source is hand-built. Flag it in the table and say why nothing real fit (taste #3).
- What you take is the composition, the interaction or the material, named. Never the look wholesale (taste #5).

## 2. Measure the peer, then build to the numbers

```bash
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> spec --ours=<url> [--peers=<peer1>,<peer2>] [--device=phone]
```

It measures what each page is made of: the type ladder (family, size, line height, tracking and weight, weighted by how much text uses each), how many distinct sizes, greys, surfaces, radii, shadows, gaps and paddings it uses, how many boxes and how deeply they nest, hairlines, words and imagery on the first screen, the biggest type, and how many columns the first screen falls into. Then it prints where ours is off: "Words on the first screen: ours 197, peers 92".

- Run it on the screen you're building, against the peers, before you build and again after. Without `--peers` it measures ours alone: useful for reading the live type, colours and spacing before rendering a move.
- Read the numbers as places to look, not targets to hit. Six type sizes against the peers' eight is fine. Fourteen against their eight means the ladder is loose.
- Copy the peer's ratios, not its values: its scale steps, how its line height tightens as type gets bigger, how its radius shrinks inside a padded parent (inner radius = outer radius minus padding).

## 3. Real content from the first render

Use real photos, logos, names, counts and long values from the live product. No grey placeholder blocks: a flat grey date tile beside a real photo reads as unfinished to every blind reader. When a record has no image, give it a designed fallback (the place's street, the organization's logo on its brand colour, a halftone of the subject) built once as a component. Don't leave a grey hole.

## 4. Close-ups and the whole screen, side by side

```bash
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> crops --ours=<url> --peers=<url>[,<url>] [--parts=screen,button,input,row,heading,image,nav,card] [--select=name:css]
```

The default shoots the whole first screen and every part, at 2x with 24px of each part's surroundings, for ours and each peer, and writes the pairs. Screen pairs are judged on layout and composition ([craft/layout.md](craft/layout.md)); part pairs on how they're made. The comparison shots hide consent banners; one arrival shot of ours keeps the banner, because a real visitor sees it. Full-page shots hide material. A 2x crop of one row next to the peer's row doesn't. Never read only the screen: two rounds of layout fixes can move nothing when what the reader sees is parts doing nothing for the person.

- Open every crop before the blind read. The picker can grab the wrong element (a sidebar "Sign in" taken for the primary button). Fix it with `--select=button:main a.cta`.
- Pair like with like: a row with a row, an empty state with an empty state. If the peer has no such part, find a peer that does.
- Part crops need system Chrome. On the Playwright fallback only the whole screen is shot, and the run file says so.

## 5. The blind read: would anyone take ours for the shipped one?

```bash
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> blind --screen=<screen-id> --job="<who>, trying to <job>" --crops=<use-crops run file> [--runs=3]
```

A reader with no context, put in the shoes of the person from the first read, gets two unlabeled crops, ours and the peer's, with the order swapped every run. Each pair gets three reads:

- **Finish.** It's told one comes from a shipped product by a top design team and one is a draft. It picks the shipped one and names what gave the draft away, as details someone could fix.
- **Value.** For each crop, what it does for that person right now, in their words, or "nothing". Decoration, repetition and chrome count as nothing.
- **Flavour.** Whether the part is generic: could it go into any other product unchanged? It names what gives it flavour or what's missing.

The whole-screen pair also gets a composition read, separate from finish: what the reader noticed first, second and third, what it takes to be the main capability, what other ways it sees to do the job, and how the regions relate. Its main capability is checked against the screen's `lead_capability`; with none written, that check is `incomplete`.

And one more read, as the person in their first five seconds:

- **Easy:** what they'd do first, and whether it moves them toward the job.
- **Simple:** how many things compete for that first look, against the peer's count.
- **Coherent:** anything that contradicts itself or the job.

It passes when all of these hold:

- **Parity** is how often ours was taken for the shipped one, reported for the screen and for the parts separately, never merged into one number. The bar is 40% for each, with no part losing every run (counted from its first run). 50% means a reader picked each about equally, which is the best a draft can do; check that the split isn't decisive wins on some parts and decisive losses on others.
- **No value gaps.** No part of ours reads as "nothing" in half the runs or more. Cut it or give it a job; don't polish it.
- **Not generic.** At most half our parts read as generic, and never the whole screen. Polishing a generic part only gets you a well-made generic part.
- **The lead is seen.** The composition read names the screen's `lead_capability` as the main thing in most runs.
- **The first move helps** in most runs. Every contradiction the reader names goes on the fix list ahead of the finish tells, because a well-made screen that contradicts itself still isn't easy.

Then:

- Write `--job` so it fits both products: "someone opening this on Thursday to find something worth doing in their city this week", not "in our city". When it names our place, the reader marks the peer as doing "nothing" and the value read stops comparing anything.
- Read the peer's value lines too. They say what the peer does for the person that ours doesn't.
- **The tells are the fix list.** Route each one to its lens ([craft/lenses.md](craft/lenses.md)) and fix it with that lens's exact value, in order of how many runs named it. Then run the blind read again. Typical first tells: square inner corners inside a rounded card, uneven gaps between stats, three typefaces in one header, a flat grey placeholder beside a real photo, a card edge you can barely see against the page.
- Missing reads (no whole-screen person read, no composition read, a part with no valid run) make the result `incomplete`, never a pass.
- Nothing built goes to the owner until it passes, **while the gate is calibrated** (`eval-use.mjs` says so: readers pass the screens the owner accepted at material stage). Below the bar, they'd only be telling you what the reader already did. While it's uncalibrated, the result is low confidence: show the owner the screen with the result and the tells beside it, and don't hold the work back on it ([confidence.md](confidence.md)). Fix the tells either way.
- It's not a taste score. A screen can pass and still be the wrong idea. Only the owner decides that, and it's why direction comes first.

## 6. The lens pass

Before the owner sees it, run `better-interface`'s review on the built screen when it's installed ([craft/lenses.md](craft/lenses.md)). It goes through accessibility, layout, writing, typography, colour, UI and motion, and returns one ranked table. Escalation triggers fail the floor. Fix the other findings with the cheapest fix that works (delete, use the platform, reuse, correct the value, add), then take one last look with [craft/slop.md](craft/slop.md).

## 7. Show it, and log the reaction separately

Run the floor ([floor.md](floor.md)) and the cold read ([cold-read.md](cold-read.md)) first. Then show the built screen running, on desktop and phone, beside the peer crop it beat or matched. Log the reaction with the stage on the heading ([verdicts.md](verdicts.md)):

```md
## 2026-12-11 · reorder list · accept · material
> the owner's exact words
Shown: built screen at <commit>, shots <paths>, blind parity 58%. Reacted to: …
```

Sketch-stage verdicts stay `· sketch` (or have no stage, which counts as sketch). `eval-use.mjs` scores material verdicts first, because they're the ones that ship.

Then lock what won ([cases.md](cases.md)): the radius, the type step, the row as a component with typed props. That way the next screen starts at parity instead of rebuilding it.
