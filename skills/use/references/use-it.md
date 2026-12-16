# Read the whole frame, then use it

Do the job the situation names, as that person, in the running product. Don't read the code first. The code tells you what was meant, and the screen tells you what happens.

Two passes, in this order: the whole frame, then the job. A review that starts with defects (a label, a chip, a date format) misses what the screen as a whole makes important, and that's usually the bigger problem (learned 2026-12: the first read of a screen listed seven defects, and the composition read only happened when the owner asked for it).

## Where

- Use a browser you launch yourself. Never the owner's signed-in windows or their running app.
- For a repo with a throwaway build, build it in an isolated copy so the owner's working tree is never touched: `git worktree add`, or `git clone --shared` from the local repo, never a full clone, and delete it when done. `use.serve.how` says how.
- For a live product, use public pages and stay signed out. Never sign in, create an account or submit anything under anyone's name.
- On desktop at 1440×900, and on a phone with touch. Do the whole job on both.
- Given only a screenshot, judge what it shows and say that's all you had: no phone, no interaction, no states. That caps the read at medium confidence ([confidence.md](confidence.md)).

## 1. The whole frame

Before reading any label:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/compose.mjs" <id> --screen=<id>      # or --url=<url>; or --shot=<png> --regions=<json> for a supplied screenshot
```

It measures and draws, and never judges: the shell, the canvas, each section's box and share of the first screen, the distinct left and right edges, the gaps between sections, the filled controls ranked by size, the largest element, where the footer starts. Open the overlay picture, then write:

- **What the eye lands on first, second and third**, and what pulls it there (size, colour, density, position).
- **Which region leads**, and whether that's the capability that should lead (from the situation). Purpose and focus are different questions: a screen with one purpose can still split the eye.
- **The regions and their proportions.** How much of the canvas the content uses, whether it uses the width for the job or sits narrow in empty space.
- **The edges.** How many column edges the page uses, and where a new one starts for no reason (a list's third column, a footer on its own grid).
- **The rhythm.** Gaps inside groups against gaps between them; a gap that disconnects instead of separating; the page running out into a footer inside the first screen.
- **The quick tests.** Look at it at thumbnail size, and with the text blurred. Keep only the largest element and the one filled button: together, are they the job?

Write it as one diagnosis with evidence ("the backup path is the biggest thing on the page: the agent block is 238px tall against 178px for the ask"), not a list. Numbers from the script, judgment from you. This is the first section of the judgment and the first thing in any review reply.

## 2. The job

1. Start where they start: the page they land on from the arrival in the situation, not the home page you'd pick.
2. Do the job with mouse or touch the way they would. Don't use page search and don't type addresses. Note each moment you hesitated, guessed, went back, or read something twice.
3. Do it again by keyboard only: Tab, arrows, Enter, Esc. Can you reach the first action? Can you see where focus is? Does Esc close what opened?
4. Try the states a real person hits: nothing there yet, a lot there (long names, big counts), slow, wrong input, offline or failed. Use the repo's gallery or fixtures when it has them.
5. Run `node "${CLAUDE_SKILL_DIR}/scripts/look.mjs" <id>` (or `--url=<url>` for a page that isn't a core screen) for the receipts: first-screen and full-page shots at both sizes, the keyboard trail, errors, horizontal overflow and layout shift. It doesn't judge anything.

## What to write

Use `assets/judgment.template.md`. Write in the first person, as the person in the situation, plainly:

- The whole frame, from section 1.
- What I thought this was for in the first five seconds, and whether I was right.
- Where I got confused, and the exact words or shapes that confused me.
- Where it felt dead: nothing moved, nothing answered me, nothing showed the product working.
- Where it fought how I think about the job: our nouns, an order that isn't mine, a thing split in two that's one thing to me.
- What I'd screenshot and send to someone, if anything.
- What differed on the phone.
- **Easy:** how many moves the job took, and the one it should have taken. Where my first move went somewhere that didn't help.
- **Coherent:** where two parts disagreed with each other or with the job. A thing with two names, a control for some other task, a count that contradicts the heading, two styles that don't belong together.
- **Simple:** how much I had to understand or decide at once. Several ways into one job are one thing to me, not several. What I could remove and not miss, and what I'd miss if it went. Name each; it's the inventory for the aim step ([craft/less.md](craft/less.md)).

While you do the job, note every opening beyond the screen itself: a step that could vanish, something that could answer you as you act, a state that would make a better first screen, data the product has and doesn't show. They feed **Beyond what you asked** ([beyond.md](beyond.md)).

Then, separately, the receipts: the screenshot paths and the moments from the trail that back each sentence. End with **Your call** (one-way doors only) and **Not done** ([confidence.md](confidence.md)).

Don't fill the judgment with a checklist of smells. If you catch yourself writing "inconsistent spacing", ask what it did to the person. If the answer is nothing, leave it out. The tells worth a last glance are in [craft/slop.md](craft/slop.md); read them after writing, not before.
