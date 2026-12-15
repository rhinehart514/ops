# Beyond what was asked

Load this before writing **Beyond what you asked** in any review, set of directions or run. The owner shouldn't have to push for the bigger idea to get it ("look at the composition", "how can we wow", "what about the flow"). Answer the question asked first; then bring the one to three things they'd most want to know and didn't ask.

## Where to look

Go through each lens with the person and the job from the situation in mind. Most won't have anything worth saying. Write down only what clears the bar below.

| Lens | The question | What it looks like when it lands |
|---|---|---|
| **Layout** | Is this the right shape for the job at all, not just a tidier version of it? | A canvas or a board instead of a centred form; the accepted direction that never shipped, rendered. Always at least one per reply ([craft/layout.md](craft/layout.md)) |
| **Flow** | What happens just before and just after this screen? Which step could disappear, merge or move? | Pasting a GitHub URL starts the import, with no separate import link. The link the agent returns opens straight into the project, with no paste step |
| **Interaction** | What could answer the person while they act, instead of after they submit? | As they type "a delivery app for bakeries", the programs, mentors and people that fit appear beside the field |
| **States** | What does the first visit, the returning visit, the empty, slow and failed versions look like, and does any of them make a better first screen than the default? | A returning builder lands on their projects, not a blank question. Empty shows an example filled in |
| **Words** | Which label, heading or prompt would read better in the person's own words? Run it against the voice in effect ([voice.md](voice.md)) | "Or hand this to your agent" becomes "Hand it to your agent" when the handoff leads |
| **Motion** | Is there one moment where motion would show what happened or where something went? | The copied prompt flies to the clipboard chip; the imported repos land as cards one by one |
| **Structure** | Should this screen exist, merge with another, or split? Does the navigation match how the person thinks? | "Start a project" and "Saved" as one place: your projects, with a new one at the top |
| **What the product hides** | What data, people, counts or capabilities does the product already have that this screen doesn't use? | 3,826 jobs and 374 events sit as grey sidebar numbers while the page asks a blank question |
| **Agents** | Could the person's own agent do this job, or part of it? Could another agent use this page ([craft/handoff.md](craft/handoff.md))? | The handoff as the hero; a page an agent can fill from a link |
| **Phone** | Is the phone its own layout, or a column of the desktop? | On the phone the handoff becomes one button that opens Claude or ChatGPT directly |
| **Elsewhere** | Does the same problem or opportunity show up on other screens? | The home screen has the same "which way of starting leads" gap |

## The bar

Rank what you found the way the hunt does ([ops.md](ops.md)): how many people it touches (entry traffic, how often the screen is used) times how much it would move the owner's reaction or the person's job, divided by the effort. Bring the top one to three. Always include one layout-level move. The others go to whichever lenses ranked highest this time, not the same ones every time.

Leave out:

- Anything the owner already decided (a dated verdict), unless there's new evidence. Then it's a question, not a suggestion.
- Floor items (a missing focus ring, an unhandled error). Those are defects; they go in the findings or the floor, not here.
- Ideas you haven't shown. Every item here is rendered: an interaction is drawn as its moment (inject the panel that would appear beside the field with `move.mjs`, filled with the product's real data), a flow as a storyboard of rendered screens. If there wasn't time to draw one, it moves to **Not done** as "not drawn: <idea>", not here. (Learned 2026-12: a test run listed "programs that fit appear as you type" and "the agent's link opens straight into the project" in words only, the two best ideas in the reply.)

## How it reaches the owner

- **As something to look at.** A layout or screen move is rendered (`move.mjs` on the live page, or a mock in the product's own look). A flow is a storyboard: the screens in order, each rendered, with the step that disappears crossed out. An interaction or motion idea is a short recording or a before-and-after pair of frames.
- **One line each:** what it does for the person, the lens it came from, what it rests on (a dated verdict, a peer, data), and your pick.
- **As a decision, never a change.** Nothing under **Beyond what you asked** is built or shipped without the owner's yes. Trust-table rules apply as usual ([confidence.md](confidence.md)).
- **Predicted.** Log the prediction for each one before showing it ([predict.md](predict.md)); they're taste-led moves like any other.

If nothing clears the bar, say "nothing beyond the question this time" and list the lenses you checked. Never pad the section.
