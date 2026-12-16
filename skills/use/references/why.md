# Why design agents fail, and what `use` does instead

Read this once per session, before anything else. Each section is a way design work by agents goes wrong, and the part of `use` built to stop it. They come from the accept and reject history the default taste was distilled from, where most of what was shown got rejected and every accept pointed at something real the owner could look at.

One correction up front: the craft skills (the `better-*` family, the design-engineering and motion skills) aren't what failed. What failed was letting them own direction and the score, so catalogs and checklists stood in for the person and the taste. As sources of exact values (radius math, type scale, contrast, focus, easing, durations) they're right, and `use` reads them file by file at the moment a part is built ([craft/lenses.md](craft/lenses.md)). Don't route direction or scoring to them. Do read them for correctness.

## 1. Building from rules and memory, not from the person in front of the screen

A layout copied from one familiar shipped product can be structurally correct and still feel like everything else. A screen organized around the builder's nouns (graph words, version words, invented objects) fails people who don't think in them. And sometimes the thing shown isn't what that kind of page is in this product at all, so its look never even gets judged.

What `use` does: every run starts by writing the situation and the person's mental model. A screen that's correct by the rules but organized around our nouns has failed.

## 2. Grading with checklists, while the checklist passes and the screen fails

Lint, states and keyboard checks can pass through a run of rejections in a row. An agent that scores its own versions moves the number and nothing else. No rubric or model judge has been shown to predict an owner's verdict on a design.

What `use` does: the floor must pass and counts for nothing toward good. The agent never scores its own work. The score is the owner's reactions, cold reads by a reader with no context, and real people finishing the job.

## 3. Rules produce the safe, generic version

"Avoid X" rules only remove things. They never add the thing that makes a screen worth showing someone. Pages assembled from other launch pages' sections, components built from divs, tinted cards with icons in coloured squares: each passes every rule and is called generic on sight.

What `use` does: ground every direction in the best real products doing the same job, opened live that day, and say what specifically makes each one good for this person.

## 4. Words instead of things you can see and do

Screens that read like a letter (rows of sentences, packed copy, cells that say "N items" and an id) get rejected. Widgets with a picture or a short name, two or three numbers and the product's verbs get accepted.

What `use` does: read every cell aloud as the visitor would hear it. If the page still makes sense with its sentences deleted, it works.

## 5. Showing our machinery

Dots and lines that stand for the design system, sparkle icons on every AI action, metric tiles with no meaning. The same shape is welcome when it's data: a square that is one record.

What `use` does: every mark on the screen counts or shows something in the person's world, or it goes.

## 6. Hearing a word as a layout instruction

"Dense" usually means more information per glance, not tighter rows. "Like X" usually means X's composition for one kind of screen, not X's look. "Organized better" usually means a structure grasped at once, not a style.

What `use` does: when the owner names a word or a reference, ask what job it does for the person, then go look at it live. Record what you learned as a case with their words.

## 7. Right shape, wrong material

A structure can be right and still be rejected because it was built inside the old foundation, or out of generic parts.

What `use` does: when a direction is rejected, find out whether the shape or the material was rejected before changing either.

## 8. Many skills, no owner

Splitting design across many skills (a router, a verdict keeper with no loop, tools that import someone else's taste wholesale) means nothing looks at a screen as a person using it for a job, and nothing is measured after shipping.

What `use` does: one skill owns the whole loop, from situation to verdict, and loads only the reference the current step needs.

## 9. Judging the details before the frame, and assuming what leads

A review that opens with a list of defects (a chip's state, a date format, two names for one thing) can be right about every item and still miss what the screen as a whole argues for. And a direction can be beautifully composed around the wrong lead: the capability the current screen happens to emphasise isn't necessarily the one the product is betting on.

What `use` does: load the product's own history first (`context.mjs`), read the whole frame before any label, ask which capability deserves to lead before drawing anything, and vary that decision across directions while it's open. Learned 2026-12 on a "Start a project" screen, where both directions demoted the agent handoff the owner wanted in front.

## 10. Silent gaps

A gate nobody can pass gets ignored, a step that can't run gets skipped, a verdict that wasn't logged never counts, and none of it shows. On one product, none of 16 blind reads passed while the owner accepted directions, 22 of 23 verdicts never reached the ledger, and readiness never ended.

What `use` does: every claim carries a confidence, two-way design calls are made by the agent and labelled when precedent is thin, one-way doors go back to the owner, and every skipped step is named ([confidence.md](confidence.md)).

## 11. Asking instead of deciding

A skill built so the owner approves every composition, beside a reference they have to look at, turns the owner into the designer and the agent into a slide deck. It also hides the agent's real skill: when the taste model predicted `accept`, the owner accepted or half-accepted every resolved one (9 accept, 3 mixed, 0 reject, to 2026-12-16).

What `use` does: the agent makes every two-way design call itself by sketching wide, cutting, and picking the candidate the owner's taste predicts, then shows the call beside what it beat. Only one-way doors go back ([decide.md](decide.md)). Learned 2026-12-16: "we should really be cutting and making most best design choices possible".

## What got accepted, in one list

- A real reference the owner could open: a live site, a crafted tool, a gallery of real apps.
- One screen doing one job with very little on it, plus something real and alive (a real photograph treated well).
- Widgets that carry the product's verbs, not cards of prose.
- Organization a person gets at a glance: sections as regions, a canvas, a diagram.
- Size, colour and position that each mean one thing on the page.
- Cells read one by one and filled from data the product already has.
