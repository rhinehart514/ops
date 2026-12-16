# Decide: make the design call, then show what you chose

Load this before any review, direction or build. It decides who makes each design call, and how the agent makes the ones that are its own.

The owner is the creative director. The agent is the designer, and a designer who hands every composition back for approval isn't doing the job. (Learned 2026-12-16, the owner's words: "composition and layout needing references and me to approve is cool but we should really be cutting and making most best design choices possible".) The evidence that the agent can: of the owner's resolved predictions where the taste model said `accept`, 9 came back accept, 3 mixed and none reject. His own rule since 12-08 is "options for visual direction, ownership for execution", and before that "take ownership of all decisions" (11-11) and "do not ask for confirmation between steps" (12-08).

## Two kinds of door

A [two-way door](https://www.aboutamazon.com/news/company-news/2016-letter-to-shareholders) is a decision you can walk back through cheaply. A one-way door isn't. The agent decides every two-way door. The owner decides the one-way doors.

| The agent decides (two-way doors) | The owner decides (one-way doors) |
|---|---|
| The shape of a screen for its job (form, canvas, board, timeline, handoff), inside the product's visual direction | A new visual direction for the product, or a new font or accent |
| Composition: what's biggest, the regions, edges, rhythm, the path of the eye | A change to the design system's shape (layers, token families, a second signature component) |
| Which region leads on a screen, once the product's lead capability is settled | Which capability the product bets on, when `PRODUCT.md`, the business file and dated verdicts don't say. Ask once in one line with your pick, record the answer, never ask again for that screen |
| Cuts: regions, boxes, sentences, repeated counts, a step, a component, as long as no capability is lost ([craft/less.md](craft/less.md)) | Removing a capability, or renaming or removing a route, component, token or accessible name people, tests or agents depend on |
| Which component does the job, including pulling an outside library themed to our tokens ([reframe.md](reframe.md)) | Anything a dated verdict of the owner's says the other way, unless there's new evidence (then it's a one-line question) |
| Copy in the voice in effect, states, motion that serves the job, the phone layout | |

If a call doesn't fit either column, it's a two-way door when it can be undone by a revert and nobody outside the screen depends on it.

## How the agent decides: a tournament, not a menu

1. **Go wide first.** Sketch four to eight candidate compositions, quickly, in the product's own look (`move.mjs` on the live page, or a mock with the product's type, colours and real content). The set always includes: the cut-first version, a different shape for the job, one that pulls an outside part for the lead, and a stretch no precedent supports yet. This is [mode collapse](reframe.md) avoidance: the obvious answer is one candidate, not the starting point.
2. **Cut every candidate.** Run the order in [craft/less.md](craft/less.md) on each. The inventory of what must survive is the only guard: a cut that loses a capability is out, a cut that loses a box, a sentence or a duplicate is in.
3. **Judge with what predicts the owner.** For each candidate, the closest dated verdicts and the reason behind them ([ratio decidendi](reframe.md)), the taste in effect, and the six questions at the end of the owner's `taste.md` (or the default's). Give each a predicted outcome and its precedent count ([predict.md](predict.md)). When two survive, run them against each other blind ([cold-read.md](cold-read.md) or `material.mjs blind`): pairwise is judged more reliably than a score.
4. **Pick one.** Taste beats ambition on a tie. Write one line on why it won and one on what the runner-up would have given that the winner doesn't.
5. **References are your input, not the owner's homework.** Open the peers to decide well ([peers.md](peers.md)). Cite the one the winner rests on in a line. Don't lay a reference beside every move for the owner to approve.

**When the agent acts on its own pick:** the call is a two-way door, the predicted outcome is `accept` with at least two precedents, no dated verdict says otherwise, and the floor passes. When the precedent is thin (seen once, or none) the agent still picks and still builds, and labels it **new territory** in the report so the owner looks at that one first.

What "act" means depends on the request. A review stops at the call, rendered: it says "I'd ship this", not "here are three options", and edits nothing until the owner says fix or build. "Make this better", "fix it" or a build request goes on to build the pick through the loop (material, floor, cold read) on `owner: self`, or a PR on `owner: other`, without stopping to ask in between.

## What the owner gets

Not a menu. In this order:

```md
**The call** <the screen as built or rendered, desktop and phone, before beside after> · what it does for the person, in one line · rests on: <verdict or peer, dated>
**What I cut** <each cut, what it did, where that job went now>
**What it beat** <the runner-up, rendered small> · why it lost · "take the other one" swaps it
**Your call** <only one-way doors, one or two at most, each with my pick and what each option gives up>
**Not done**
```

**Beyond what you asked** ([beyond.md](beyond.md)) still comes after, with the agent's pick on each. Unrequested work stays proposed, not built.

## Veto, and when autonomy narrows

This is management by exception: the owner reacts to what the agent decided instead of approving it beforehand.

- A veto ("no", "take the other one", "slop") is a verdict like any other. Log it in his words ([verdicts.md](verdicts.md)), swap or redo, and let it become precedent.
- Silence isn't an accept. A call nobody reacted to resolves as `none`.
- Log every call the agent made on its own as a prediction (move `direction`, with "own call" in `what`) so `eval-use.mjs` measures the hit rate on exactly these.
- **The circuit breaker:** when two of the last five own calls for the same kind of screen come back `reject`, that kind of screen goes back to showing the owner two rendered picks (winner and runner-up, with your pick) until the next accept. Say so under **Not done**.
