# Confidence, and what goes back to the owner

Load this before you report anything: a review, a direction, a gate result, a run. It decides what the agent acts on and what it brings back as a question.

## The rule

Every claim `use` makes carries a confidence and the evidence behind it. Confidence decides how a claim is reported; **which door it is decides who acts** ([decide.md](decide.md)). On a two-way door (a design call inside the product's visual direction) the agent picks even at medium or low confidence, says so, and labels thin precedent **new territory**. On a one-way door, anything below high goes back to the owner as a question or a decision with the evidence and your pick, never as a quiet guess and never as a silent block.

| Confidence | What it takes | What happens |
|---|---|---|
| **High** | Seen and measured this session (a live look, a run file, a measurement), and it agrees with the product's dated precedent (verdicts, cases, `DESIGN.md`), or the owner said it in their own words | Act on it within the trust table. Say what it rests on in one line |
| **Medium** | One of the two: seen but not checked against precedent, or precedent with nothing seen today. Or one owner reaction that covers several moves | Two-way door: pick and act, and show the runner-up. One-way door: bring it to the owner as a decision with your pick, and don't build past it |
| **Low** | Inferred from a screenshot alone, from memory, from one run of a reader, from a gate that isn't calibrated, or from a guess at what the owner meant | Two-way door: pick, label it **new territory**, and show it first. One-way door: bring it to the owner as a question, and say what would raise it to high |

For a prediction, the confidence scale in [predict.md](predict.md) (how many precedents) still sets `conf`. This table decides what the agent does with it.

## What is always low until shown otherwise

- **Which capability leads.** The screen's current emphasis isn't the product's intent. Until the owner, `PRODUCT.md` or a dated verdict says which way of doing the job should lead, directions vary it instead of assuming it ([situation.md](situation.md)).
- **A reaction that covers several moves.** "This is a lot better" says the later work was better. It doesn't accept the sentence layout, the timeline or anything else in it. Ask which part, or log it `mixed` per move.
- **The blind-read gate while uncalibrated.** `eval-use.mjs` calls the gate calibrated only when readers pass screens the owner accepted at material stage. Uncalibrated, a failing blind read doesn't block: the result goes to the owner beside the screen, labelled low confidence. (Learned 2026-12: on one product, none of 16 blind reads passed while the owner kept accepting directions, so the gate blocked everything and got ignored.)
- **Matching a verdict to a move** when the heading doesn't name it exactly. `eval-use.mjs --reconcile` applies only exact single matches.
- **A product or screen guessed from a screenshot.** `context.mjs` says `unresolved`. Ask which product it is.
- **Peers older than a month, or never opened.** A reference you didn't open is memory.
- **Anything a script reported `incomplete`.** Missing input or evidence is never a pass.

## Skipped, ignored or impossible steps

Steps get skipped: the phone look couldn't run, peers weren't opened, the verdict log wasn't read, a script needed a ledger that doesn't exist. That's sometimes right. Doing it silently never is.

1. **Name it where the owner reads it.** Every reply and every inbox section ends with **Not done**: each required step that didn't happen, why, and what its absence does to confidence ("No phone look: the phone layout is unjudged").
2. **Lower the confidence of everything that leaned on it.** A review without a live look is at most medium. A direction without the verdict log read is low.
3. **Scripts say `incomplete`, never `pass`,** when their input is missing. `floor.mjs`, `material.mjs`, `coldread.mjs` and `eval-use.mjs` use `pass | fail | incomplete | n/a`.
4. **Don't let a gate be ignored quietly either.** If a hard stop can't be met (an uncalibrated blind read, a peer that's behind a login), say so and bring the owner the work with the gap named. Don't hold it back and don't pretend it passed.
5. **A step skipped twice for the same reason is a finding** about the skill: fix the step, the script or the mode, and record it in [gotchas.md](gotchas.md).

## How it reaches the owner

At the end of every reply, review, run and inbox, one short list:

```md
**The call** / **What I cut** / **What it beat**   (see decide.md)
**Beyond what you asked**
- <the unasked thing> · why it matters · rendered: <path> · my pick: <…>
**Your call**   (one-way doors only)
- <question in plain words> · confidence <low|medium> · because <evidence> · my pick: <pick, and what each option gives up>
**Not done**
- <step> · why · what it lowers
```

`context.mjs` and `eval-use.mjs` each end with their own **Return to the owner** list. Carry those items into this one; don't drop them because they're inconvenient.

**Beyond what you asked** comes before **Your call**: the top one to three openings across layout, flow, interaction, states, words, motion, structure, what the product hides, agents, phone and other screens ([beyond.md](beyond.md)), each as a decision. It's where proactive work lands, so it never becomes work done without asking.

**Your call** holds only one-way doors and questions no file can answer. A two-way design call never lands there: it was made above. Questions the owner can answer in one word come first. A question without your pick is only allowed when you truly have no lean, and then say so.
