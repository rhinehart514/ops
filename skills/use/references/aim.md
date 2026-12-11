# Step 4: aim, and show the owner

The bar is a screen someone screenshots and sends to a friend. The safe consolidation (fewer boxes, tidier spacing, the same parts) is the most common reject (taste #9).

## Directions

- Start from the shape of the job (one ask, over time, one thing with properties, many things arranged, a list to act on, talk to an agent, a report) and the precedent for that shape ([craft/layout.md](craft/layout.md)). Each direction names its shape, the region that leads, and the peer it takes the layout from.
- Pitch two or three directions at most. Each one names the person's moment it changes, the peer it learned from (its layout, composition or a component), and what disappears ([craft/less.md](craft/less.md)).
- One of them is the stretch: a direction no accepted precedent supports yet, labelled as such. Taste built only from past accepts copies itself, spreading one screen's winning look to every screen until it stops fitting. The stretch's prediction is honest: usually `mixed` or `reject`.
- Prefer subtraction plus one thing done exceptionally. One screen with one job and something real and alive on it beats three long pages that explain everything.
- Show the product working instead of describing it. Widgets with the product's verbs on them beat cards of sentences.
- Make every visual property mean one thing on the page (taste #7).
- If the right direction needs a new component, start from a real one (taste #3) and build it properly as a reusable part with typed props. Never hand-roll one inside a route.
- If the brief needs a new visual direction for the whole product, or a change to the design system's shape (new layers, a new token family, a second signature component), stop and bring it to the owner as a decision.

## Show it so the owner can decide

Every move reaches the owner as something they can decide on, never as words alone (learned 2026-12: words couldn't be decided on, and neither could rough sketches). Put three things side by side:

1. **The real screen now**: a screenshot of the product as it is today.
2. **A live reference captured today**: the outside product or library component the move is built from, shot from the source that day.
3. **The move, rendered**: in the product's own fonts, colours, icons, spacing and real data from the live product, at the same width and density as the screenshot beside it, in the product's own light or dark theme (never the viewer's), on desktop and a phone. Better still, render it from the reference in the repo's own components.

A grey wireframe of boxes and dashed outlines doesn't count. Hand-building a mock is the last resort, after looking for a real reference or component that already does it. Say plainly what's real (captured, running) and what's sketched.

Then:

- Say in one line per option what it does for the person, not how it looks.
- Never pre-judge ("I think this one is a 7"). The owner's reaction is the score.
- Log the prediction you made before showing it ([predict.md](predict.md)).
- An accept here is an accept of the direction, at sketch stage. Next comes step 5, material ([material.md](material.md)), and the built screen gets its own verdict.

## Record what they say

Log every reaction in the repo's verdict log before doing anything else, in the format already in the file. With no file yet, use:

```md
## 2026-12-08 · reorder list · reject · sketch
> the owner's exact words
Shown: what was on screen, with the shot path. Reacted to: what they were really reacting to.
```

The heading is `date · screen · accept | reject | mixed | direction · sketch | material`: `material` for a built screen, `sketch` (or no stage) for a direction. Never upgrade "fine" to `accept`. When one quote covers several moves, write which move each part of it is about; if you can't tell, mark the moves `mixed` rather than copying one quote onto all of them. Add the heading to the ledger's `use.shown` (and to the prediction's `verdict_heading`), so `eval-use.mjs` can count it.

If the reaction teaches something beyond this screen, write a case ([cases.md](cases.md)).
