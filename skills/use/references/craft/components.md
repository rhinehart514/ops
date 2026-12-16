# Craft: components

Load this before building or changing any component. It covers where components come from and what finished looks like at 2x. How the system is layered and linted is in [../floor.md](../floor.md).

## Every part earns its place twice

Before a part is finished, it has to answer two questions from the person's side. A well-made part that fails either one is still generic, and the most common reject on built screens is exactly that: right layout, generic parts.

1. **What does it do for me, right now?** Walk the screen as the person from the first read and say it in their words. "Shows me what's due this week and what it costs" is a job. "Sets the mood", "shows our brand" and "lets me navigate" are not. A part with no job is cut ([less.md](less.md)), not polished. That covers shell chrome too: a search that searches the wrong thing for this screen, or a rail that's mostly empty, is a part with no job.
2. **Could it only be ours?** Flavour comes from the product's subject. Generic parts come from the kit.
   - **Its real material:** the place, the people, the item's own photo, the supplier's logo, the sourced number. Not a stock image, a gradient or an icon in a circle.
   - **Its verbs:** the product's own actions on the control ("Reorder", "Skip this week"), never "View", "Learn more" or "Explore".
   - **One signature part per product**, used where it matters and nowhere else. It makes a screen recognisable from a crop, so don't spread it.
   - **The way it states facts:** "Due in 9 days · 24 units · Penguin" beats "Upcoming order".

   The test: paste the part into a rival's screenshot. If it fits without a seam, it's generic.

The blind read asks both questions of every crop (`--job`, [../material.md](../material.md)).

## Where they come from

Put invention into layout and composition, never into rebuilding a button.

The repo comes first for ordinary parts. For the screen's lead part, and for any part the blind read calls generic, the repo's version is a candidate, not the default: compare it with the best-of-breed library for that job and write the make-or-buy call in the parts list (ours, or which library, and why). Reaching for what's already there because it's there is not-invented-here in reverse, and it keeps the screen at its local optimum ([../reframe.md](../reframe.md)). Pull behaviour from headless primitives, keep the look in our tokens, and vet the library first (health, weight, license; [../reframe.md](../reframe.md), *Before pulling a library*).

1. **What the repo already has.** Check the index (`COMPONENTS.md`) first. Extending a primitive with a typed prop beats making a new one.
2. **21st.dev**, searched one part at a time and named by the job and the kind of product ("reorder list with covers for a bookshop", not "list"). Look at the thumbnails, compare three, then fetch the code for the one you pick. Sections of real landing pages are there too. Run its `check` on the files you changed before the blind read when it's available. Mobbin gives you the composition: how real shipped apps put the part on a screen.
3. **A real library**: Base UI, Radix, the curated picks (`pick-ui-library`) for things like virtualized lists, command menus, drawers and drag and drop, or a shader package for a visual effect. Adding one is a normal move when the frontier is built on it ([../problem-first.md](../problem-first.md), section 5). Check the API in current docs at the repo's version first ([../stack.md](../stack.md)).
4. **The frontier's open source.** When the best build of this part is public (tldraw, cal.com, Dub, the shadcn examples), read its component and its imports before you build ours.
5. **The peer's own build.** Read its CSS with `material.mjs spec`, or its source if it's open.
6. **Hand-built, last.** Only when 1 to 5 came up empty, said in the parts list, and built as a primitive with typed props, never inline in a route.

Take the structure and behaviour. Keep the repo's fonts, tokens and colours. When you adapt someone else's component, the first thing to strip is their visual signature: their gradient, their glass, their brand colour (taste #5).

## What finished looks like up close

These are craft facts, not anyone's taste, with two exceptions that are the default taste and give way to the taste in effect: how many greys and surface steps, and one image treatment per role. They're what blind readers name when they spot the draft. Check each one in the 2x crop; the exact values live in the lenses ([lenses.md](lenses.md)).

- **Nested corners.** An inner radius is the outer radius minus the padding between them. Square corners inside a rounded card, or equal radii at both levels, look like a draft.
- **One type ladder.** Every size on the screen comes from one scale. Line height tightens as size grows (about 1.5 for body text, about 1.1 for display). Display type gets slight negative tracking, small caps and mono labels get slight positive tracking. Use one display face, one text face and at most one utility face, and only when the utility face means something (mono for data and times).
- **Numbers.** Tabular figures (`font-variant-numeric: tabular-nums`) wherever numbers stack or change. Numbers and their labels share a baseline with the text beside them.
- **Optical alignment.** Icons are sized to the cap height of their label and centred on its x-height, not on the box. Text in a button sits a hair high of centre. Big type hangs its first letter on the column edge; it doesn't sit inside the padding.
- **One rhythm.** Gaps come from the spacing scale, and related things sit closer than unrelated ones. Uneven gaps between siblings are the most common tell.
- **Edges that are seen or not.** A card edge is either clearly there (a 1px border at enough contrast, or a real shadow) or not there at all, held by space or a tone shift. A barely visible grey stroke plus a faint shadow reads as muddy.
- **Few greys.** Three text colours at most (primary, secondary, tertiary) from the token scale, and one surface step. Count them with `spec`.
- **States are part of the component.** Hover, press, focus, disabled, loading, empty and error are designed when the component is built, not later. Press is a 1 to 2% scale or a darker shade at about 100ms. Focus is a visible ring offset from the edge.
- **Hit targets.** At least 44px on touch, even when the visible part is smaller.
- **Text wraps cleanly.** `text-wrap: balance` on headings, `pretty` on paragraphs. No orphaned last word in a subtitle.
- **Imagery has a frame language.** One aspect ratio per role, one radius, one treatment (full colour, duotone or halftone), and a designed fallback when there's no image.

## Panels, records, rows

- **Inspector, not cards.** A selected thing's properties sit in one fixed panel, and the canvas or list behind it doesn't reflow.
- **A row is a fact, not a sentence.** Read each cell aloud. Replace "N items" with the sourced fact ("✓ 200 · 312 ms · checked 14 min ago").
- **The product's verbs on the component**, not a generic "View".
- **Not everything in a card.** Hierarchy comes from size, position and space before boxes (taste #6).

## When a component wins

Make it the easy path: a typed prop with closed values, a semantic token, an index line saying when to use it and when to use its neighbour instead. Then the next screen starts from it ([../cases.md](../cases.md)).
