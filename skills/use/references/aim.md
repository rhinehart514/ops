# Aim, and show the owner

The bar is a screen someone screenshots and sends to a friend. The safe consolidation (fewer boxes, tidier spacing, the same parts) is the most common reject (taste #9).

## First, the decision that matters most

Before drawing anything, name the decision with the biggest consequence for the product, usually which capability leads (from the situation). **When it's open, vary it across the directions. When it's settled, hold it fixed and vary the composition.** Say what each direction tests and what would change your recommendation.

Two polished directions that share one untested assumption aren't options. (Learned 2026-12: both directions for a "Start a project" screen kept typing in front and demoted the agent handoff to a link; the owner wanted the handoff to lead, so neither direction was the right one.)

## Directions

- Start from the shape of the job (one ask, start work, hand off, over time, one thing with properties, many things arranged, a list to act on, talk to an agent, a report) and the precedent for that shape, then compose from the real content ([craft/layout.md](craft/layout.md)). Each direction names its shape, the region that leads, and the peer it takes the layout from, or says plainly that it has no precedent and why it's composed the way it is.
- Sketch four to eight candidates and pick one ([decide.md](decide.md)); pitch two or three to the owner only for a one-way door. Each names the person's moment it changes, the peer it learned from (its layout, composition or a component), and what it does to everything already on the screen: **what becomes stronger, what stays reachable, what recedes, and what is lost** ([craft/less.md](craft/less.md)). A direction that loses a capability says so.
- A direction can change the flow, not only the screen: the step before, the step after, a step removed. Show it as a storyboard of rendered screens.
- At least one questions the layout itself: a different shape for the job from the one on screen, or the accepted direction that never shipped. Directions that all keep today's layout are the safe consolidation in disguise.
- One of them is the stretch: a direction no accepted precedent supports yet, labelled as such. Taste built only from past accepts copies itself, spreading one screen's winning look to every screen until it stops fitting. The stretch's prediction is honest: usually `mixed` or `reject`.
- Prefer subtraction plus one thing done exceptionally, and get the subtraction by folding parts into one structure that holds everything before cutting any. Simple means less to understand at once, not less product. One screen with one job and something real and alive on it beats three long pages that explain everything.
- Show the product working instead of describing it. Widgets with the product's verbs on them beat cards of sentences.
- Make every visual property mean one thing on the page (taste #7).
- Two moves out of the local optimum, every time ([reframe.md](reframe.md)): one direction **cuts** (a region, a step or a component goes, saying what it did), and one **pulls** a part the repo doesn't have where a specialist library does the job better than our generic one. Rearranging today's parts is never the only kind of move.
- If the right direction needs a new component, start from a real one (taste #3) and build it properly as a reusable part with typed props. Never hand-roll one inside a route.
- If the brief needs a new visual direction for the whole product, or a change to the design system's shape (new layers, a new token family, a second signature component), stop and bring it to the owner as a decision.

## Show what you chose

On a two-way door the owner sees the call already made ([decide.md](decide.md)), never words alone (learned 2026-12: words couldn't be decided on, and neither could rough sketches). Put side by side:

1. **The real screen now**: a screenshot of the product as it is today.
2. **The call, rendered**, and beside it, smaller, **the runner-up it beat**. The peer the call rests on is cited in one line with its date; shoot it beside the call only for a one-way door or when the owner asks ([peers.md](peers.md)).
3. **How to render it**: in the product's own fonts, colours, icons, spacing and real data from the live product, at the same width and density as the screenshot beside it, in the product's own light or dark theme (never the viewer's), on desktop and a phone. Better still, render it on the live page (`move.mjs` injects the change and shoots before and after), or from the reference in the repo's own components.

A grey wireframe of boxes and dashed outlines doesn't count. Hand-building a mock is the last resort, after the live page and a real reference or component; when you do, take the type, colours and content from the product, not a generic sans on near-white ([review.md](review.md)). Say plainly what's real (captured, running) and what's sketched. A phone render that's missing is named under **Not done**.

Then:

- Say in one line per option what it does for the person, not how it looks.
- Never grade it ("I think this one is a 7"). Picking among your own candidates isn't scoring; the owner's reaction is still the score, and a veto swaps in the runner-up.
- Log the prediction you made before showing it ([predict.md](predict.md)).
- For a one-way door, an accept here is an accept of the direction, at sketch stage. Next comes material ([material.md](material.md)), and the built screen gets its own verdict.

## Record what they say

Record every reaction before doing anything else ([verdicts.md](verdicts.md)): the heading format, the shared-checkout rule, `use.shown`, and how to split a quote that covers several moves.
