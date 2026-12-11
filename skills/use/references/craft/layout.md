# Craft: layout

Load this at step 4 (aim), before you choose what any direction looks like, and again at step 5 for the whole-screen blind read.

Layout is decided by the shape of the job, not picked from a catalog. A set of standard layouts (index, detail, workspace, form) gets called "like anything else" on sight. Layouts that get accepted match what the person is doing: a week for things happening over time, a canvas for many things to arrange, one field for one ask. Layouts that get rejected are catalog layouts, or one screen's right answer spread to every screen.

The default lean is less is more: fewer regions, one that leads, nothing said twice. That's the default taste, not a law; the taste in effect wins ([../predict.md](../predict.md)). Here it means taking regions away until one leads, then making that one exceptional ([less.md](less.md)).

## 1. Name the shape of the job

From the situation (step 1), write the job as a verb and an object, then find its shape:

| Shape | The job sounds like | What tends to work | What tends to fail | Peers to open live |
|---|---|---|---|---|
| **One ask** | sign up, check one thing, subscribe | One question in big type, one field, one button, over a real image, with a little mystery | A long page that explains everything; the ask buried in an empty page | Luma's city page hero, model-release pages |
| **Over time** | see what's happening, what changed, what's on this week | The week as the canvas: day columns, a now line, repeats folded, counts in the day headers | Flat rows of sentences | Luma's timeline, Linear's activity, GitHub's contribution grid |
| **One thing, with its properties** | look at an order, a project, an event, a person | The thing in the main column with its properties in one fixed column; or the record as a panel over the canvas, which stays visible behind it | The record as a card in an inspector; a profile reduced to stats; a public page with no face or imagery | Linear's issue view, Railway's service panel, Wikipedia's infobox, Apple Maps' place card |
| **Many things, arranged** | see the whole board, map a market, find where things sit | A free-form canvas with soft regions, counts instead of lists, links that carry numbers | Rigid columns, a uniform bento, a board that can't hold a thousand items | pen.dev, Figma and FigJam, tldraw |
| **A list to scan and act on** | find an item, pick an event, compare | Dense rows where every cell is a sourced fact: a real logo, the name, the number that decides | Columns of nothing; rows too tall to compare | Linear's list, Mobbin's results, Hacker News for density |
| **Talk to an agent** | ask, delegate, watch it work | One thread worth reading, tool steps on a thin rail, changes as one row with Undo and Keep | A cluttered side panel, boxes in boxes, a header on every message | Devin, Claude, Cursor's agent panel |
| **A report to read** | read the month, cite a number | One sheet with one chart that matters | A wall of figures; every section forced into a canvas | FRED, Our World in Data, Stripe's annual letter |

If the job has two shapes (a home page that's "over time" and "a list to act on"), one leads and the other sits inside it. Two shapes side by side at equal weight is the usual reason a screen reads as busy.

Your own taste model and the product's verdict log refine this table: when they hold a dated reaction for a shape, it beats the row here.

## 2. Lay it out, less first

1. **One region leads.** It answers the visitor's one question and it's the biggest thing on the first screen (taste #7). Everything else is smaller, quieter, or one click away.
2. **At most one companion.** A rail (navigation) or a panel (the selected thing's properties), rarely both. More fixed regions than the best peer is a finding (`spec` counts them).
3. **Nothing said twice.** The same count in the nav, a stat row and a section header is three regions doing one job. Keep the one where it's used.
4. **One primary action, where the eye lands after the headline.** `spec` reports where it sits as a share of width and height. No filled primary on the first screen while the peers have one is a finding.
5. **Imagery earns its size.** The biggest image should be the content, or carry the one ask. Decoration that pushes the content down is the first thing to cut or shrink to a strip.
6. **Not narrow.** Use the width for the job: a canvas edge to edge, a reading column at its measure, a list with its columns. Don't centre everything at 720px.
7. **Space groups, boxes don't.** Regions separate by space and a tone step before borders and cards ([slop.md](slop.md)).
8. **Phone is its own layout.** Decide what the leading region becomes at phone width (the week becomes today and a swipe, the canvas becomes a list of regions, the inspector becomes a sheet), not just what stacks.

Correctness (alignment to shared edges, reading order, growth and clipping, insets) belongs to the layout lens ([lenses.md](lenses.md)).

## 3. Measure it, then read it blind

```bash
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> spec  --ours=<url> --peers=<url>,<url> [--device=phone]
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> crops --ours=<url> --peers=<url>
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> blind --screen=<screen-id> --job="<who>, trying to <job>" --crops=<use-crops run file> --runs=3
```

- `spec` reports the layout alongside the material: fixed bars and rails, the first screen's regions (start and width as a share), where the primary action sits, page length in screens, columns, words and imagery on the first screen.
- Layout is one read of several. The default crops include the screen and every part, because a screen can be laid out well and still be made of parts that do nothing for the person.
- `screen` shoots the whole first screen for ours and each peer, with cookie banners hidden.
- `blind` on a screen pair judges layout and composition only: what's biggest, how it splits, where the eye lands, where the action is, what's left out. Same bar as parts: 40% parity.

A typical first read loses every run with these tells: six regions with none leading, the same counts three times, no single primary action, a search bar floating over the list, and a decorative banner as the biggest thing on the screen. That's the less-is-more fix list, written by a reader who never heard the taste.

## 4. Pitch it

Each direction at step 4 names its shape, the row of the table it rests on, the peer it takes the layout from, the one region that leads, and what disappears. The stretch direction may try a shape the taste in effect hasn't accepted for this job yet, and should say so.
