---
name: use
description: Product craft and the design system for your products, covering how the screens people land on are built and how they feel. It judges a front end by using it as the person it's for, doing their real job on desktop and a phone, grounds every direction in the best real products for that same job looked at live, aims for the version worth screenshotting, builds it until a blind reader takes it for a shipped product next to the best peer, and scores it by the owner's own reactions, cold reads from a reader with no context, and real people finishing the job. It ships with a default taste and voice and uses yours instead once you write your own. Lint, index sync, the five states and the keyboard pass are a floor that must pass and counts for nothing. Keeps a `use` block in the shared presence ledger and hunts for taste-led moves every run. Use for any design or UI work in a product repo, for component design and building a screen to a peer's level of finish ("make it look finished", "this looks like a draft", "too much text", "less is more"), when the owner reacts to a screen ("generic", "this is it"), for "how does this feel", "make this screen better", design system or component work, motion, a new visual direction, a screen review, UI copy, or "design week". Whether a stranger can finish the job belongs to `cro`; on-page SEO to `seo`.
---

# Use

`cro` asks whether a stranger can finish the job. `use` owns how the screens and the system are built and how they feel to the person doing that job. A screen is good when the person it's for gets it at once, it fits how they already think about the task, and someone would send a screenshot of it to a friend. Passing tests doesn't make a screen good.

Every step judges from the person's standpoint, and three words carry it:

- **Easy.** The first thing they'd do moves them toward what they came for, and the job takes the fewest moves it can.
- **Coherent.** Every part agrees with every other and with the job: one name per thing, one voice, one visual system. Nothing contradicts, like a search for the wrong thing on a page, or "this week" beside a count of 0.
- **Simple.** The fewest things that do the job. Anything they wouldn't miss is cut before anything is polished ([craft/less.md](references/craft/less.md)).

When a choice trades these for looking impressive, these win.

Before anything else in a session, read [references/why.md](references/why.md). It's the reason this skill works the way it does.

## Taste

Taste is never improvised. It comes from, in order, with later sources winning ([references/predict.md](references/predict.md)):

1. The default taste and voice in this skill: [references/taste.md](references/taste.md) and [references/voice.md](references/voice.md). They were distilled from one designer's accept and reject history.
2. Your own taste model in `$OPS_HOME/taste/` (`taste.md`, `voice.md`, `references.md`, `predictions.log`), when it exists. Each file replaces its default.
3. The product's verdict log and cases in its repo, then its `DESIGN.md`. For the same kind of screen, the newest dated reaction wins.

Read them before judging or building, and cite them. UI copy is part of the craft: labels, headings, empty states and errors are judged against the voice in effect, with the before and after side by side.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg`, `ret`, `mon` and `out`. `use` owns `use`. All of them write `opportunities`, tagged `"skill": "use"` for this one. `use` reads `cro`'s `conversion` block (stalls, phone-only failures, finish rate on changed screens) and `seo`'s top entry pages.
- Run files in `$OPS_HOME/presence/<id>/`: `use-look-<date>.json` (with shots in `use-shots-<date>/`), `use-spec-<date>.json`, `use-crops-<date>.json` (with crops in `use-crops-<date>/`), `use-blind-<date>.json`, `use-cold-<date>.json`, `use-floor-<date>.json`, `use-score-<date>.json`, and the judgment you write, `use-judgment-<date>.md`. A second run that day gets `-2`.
- In the product repo: the verdict log (`use.repo.verdicts`, default `design/verdicts/log.md`) and cases (`use.repo.cases`, default `design/cases/`). The repo's path comes from `use.repo.path`, else `path` in `$OPS_HOME/projects.json`.
- Your taste model: `$OPS_HOME/taste/` (or `OPS_TASTE`). Private. It never goes into a product repo or a public file.

## Scripts

Node 22+ for `look.mjs` and `material.mjs` (they drive system Chrome through the shared `lib/browser.mjs`), Node 20+ for the rest. No install. Run them from this skill's directory; they import the shared `lib/` at the repo root, so install by symlink. None of them writes the ledger except `ledger.mjs`.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/look.mjs" <id> [--origin=<url>] [--only=a,b] [--devices=desktop,phone] [--settle=2500]
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> spec|crops --ours=<url> --peers=<url>[,<url>] [--device=phone] [--parts=…] [--select=name:css]
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> blind --screen=<id> --job="<who>, trying to <job>" --crops=<use-crops run file> [--runs=3]
node "${CLAUDE_SKILL_DIR}/scripts/coldread.mjs" <id> --screen=<id> --shots=a.jpg[,b.jpg] [--compare=c.jpg] [--runs=3] [--label=before|after]
node "${CLAUDE_SKILL_DIR}/scripts/copycheck.mjs" (<id> [--screen=<id>] | --url=<url> | --file=<path> | --text=<copy>) [--coffee] [--json]
node "${CLAUDE_SKILL_DIR}/scripts/floor.mjs" <id>
node "${CLAUDE_SKILL_DIR}/scripts/eval-use.mjs" <id> [--experiment=<id>]
node "${CLAUDE_SKILL_DIR}/scripts/ledger.mjs" <id> --merge=<partial.json> | --block=<file> | --opportunities=<file> | --create --domain=<d>
```

- `look.mjs` loads each core screen in the family's cold browser (a throwaway headless profile, Global Privacy Control on) on desktop and a phone. It saves the first screen and the full page, tabs through the page and records where focus goes and whether it shows, plus errors, horizontal overflow and layout shift. It marks its own loads (`ops-check`) on a public origin. It judges nothing.
- `material.mjs` measures what a page is made of against its peers (`spec`), shoots the whole first screen and each part at 2x beside the peer's (`crops`), and runs the blind read as the person doing the job (`blind`: finish, value and flavour per part, plus easy, simple and coherent on the screen) through the `claude` CLI ([material.md](references/material.md)). It hides cookie banners and dev overlays before every shot and never clicks them.
- `coldread.mjs` runs a reader with no context through the installed `claude` CLI ([cold-read.md](references/cold-read.md)).
- `copycheck.mjs` flags AI copywriting tells (sentence structures, word choices, tone habits) across a live page, file, or inline text, and with `--coffee` runs the out-loud coffee test through the `claude` CLI ([voice.md](references/voice.md)).
- `floor.mjs` runs the repo's own design lint, or reads its committed baseline, and checks the component index ([floor.md](references/floor.md)).
- `eval-use.mjs` writes the scoreboard from its sources and says which taste files are in effect. `--experiment` says KEEP, KILL or INCONCLUSIVE for one change.
- `ledger.mjs` writes the `use` block and `use` openings through `lib/ops.mjs`, which refuses if any other key would change.

## Ledger block

```json
"use": {
  "mode": "readiness | loop",
  "repo": { "path": "~/code/shelfwise", "ref": null, "shared_checkout": false, "verdicts": "design/verdicts/log.md", "cases": "design/cases" },
  "serve": { "origin": "https://shelfwise.example", "how": "the live site, signed out" },
  "situation": { "who": "", "how_often": "", "stakes": "", "job": "", "mental_model": "" },
  "core_screens": [ { "id": "reorder-list", "path": "/l/demo", "job": "", "intent": "one purpose, in plain words", "first_action": "", "focus_names": "regex of the first action's accessible name" } ],
  "floor": {
    "lint": { "kind": "oxlint | eslint | baseline", "cwd": ".", "cmd": "…", "baseline": "scripts/design-system-baseline.json" },
    "index": { "file": "COMPONENTS.md", "dirs": ["src/components/ui", "src/components/patterns"], "alias": { "@/": "src/" }, "ignore": ["\\.test\\."] }
  },
  "peers": [ { "name": "", "url": "", "job": "", "looked": "YYYY-MM-DD", "take": "composition | interaction | material", "note": "" } ],
  "shown": [ { "id": "use-001", "date": "", "screen": "", "what": "", "verdict_heading": "<text of the ## line in the verdict log>" } ],
  "predictions": [],
  "scores": { "date": "", "file": "use-score-….json" },
  "items": { "situation": { "status": "todo", "date": null, "url": null, "note": "" } },
  "hunt": { "date": "", "sources_checked": [], "dropped": [ { "what": "", "why": "" } ] },
  "experiments": [ { "id": "use-x-001", "change": "", "screens": [], "commit": "", "shipped": "", "jobs": [],
                     "before": { "cold": "use-cold-….json", "stranger": "stranger-….json" }, "after": { "cold": null, "stranger": null },
                     "verdict_heading": "", "floor_after": null, "verdict": "pending" } ]
}
```

`repo.ref` set (for example `origin/main`) means a shared checkout: scripts read through `git show` and never touch its working tree. Item status is `todo | in-pr | kit-ready | waiting-owner | held | done | n/a`, with `date` and `note`. `done` needs a run file or URL that shows it.

## The loop

Load only the reference the current step names.

1. **Situation.** Who arrives, how often, what's at stake, the job, and how they already think about it. Write it before you look at a pixel. [situation.md](references/situation.md)
2. **Use it.** Do the real job as that person, on desktop and phone, in a browser you launch yourself. Write what it was like: where it confused you, where it felt dead, where it fought how the person thinks, and the easy, coherent and simple lines. `look.mjs` collects the receipts. The writing is the deliverable. [use-it.md](references/use-it.md)
3. **Peers, live.** Three to five: the owner's references, close neighbours in the same aesthetic family nobody has named yet, and one product doing the same job from outside the category. Open each that day and write down its layout, its composition and the components doing the work. Never work from memory. [peers.md](references/peers.md)
4. **Aim.** Name the shape of the job and the layout precedent for it, then pitch the version worth screenshotting, not the safe consolidation. Two or three directions at most, one of them a stretch no precedent supports yet, each traced to the situation and a peer, each naming what disappears. Show the owner so they can decide, and record their words. That accept is for the direction, at sketch stage. [aim.md](references/aim.md)
5. **Material.** Build the accepted direction so it holds up next to the peer at 2x: a parts list where every part has a real source, the peer measured with `material.mjs spec`, real content from the first render, close-ups and the whole first screen side by side, and a blind read of the screen and every part as the person doing the job. Ours has to pass for the shipped product, every part has to do something for them, and no more than half can be generic. Fix the tells with the lenses' exact values until it passes, run the lens pass, then show the owner the built screen. [material.md](references/material.md)
6. **Cold read.** A reader with no context sees the screen, or two options, and says what it's for, what to do first and which option it would pick. [cold-read.md](references/cold-read.md)
7. **Floor.** Lint, index, five states, keyboard, no layout shift, the escalation triggers. Run it before you show anything. It must pass and adds nothing to the score. Before writing code against a library, check its API in current docs. [floor.md](references/floor.md), [stack.md](references/stack.md)
8. **Lock and remember.** A winning pattern becomes a typed prop, a token, an index line or a lint rule. A reaction becomes a case, never a ban. [cases.md](references/cases.md)

## Craft, loaded when the step needs it

What a finished screen is made of lives in short references. Load each only at the moment named, never as a checklist to design from.

| When | Load | What it holds |
|---|---|---|
| Building or changing a component (steps 5 and 8) | [craft/components.md](references/craft/components.md) | Where components come from (the repo, 21st.dev, a real library, the peer, hand-built last), and what finished looks like at 2x |
| Choosing a layout (step 4), and the whole-screen blind read (step 5) | [craft/layout.md](references/craft/layout.md) | Layout by the shape of the job, the peers for each shape, and less-first rules: one region leads, at most one companion, nothing said twice |
| Choosing what a direction removes (step 4), cutting before the blind read (step 5) | [craft/less.md](references/craft/less.md) | The cut, in order: one job, delete the sentences, merge, remove boxes, condense, then spend what you saved on one wow |
| The exact value for the part in hand, and the lens pass on a built screen (step 5) | [craft/lenses.md](references/craft/lenses.md) | Which `better-*` or motion skill file to read for each part, and how their reviews plug into the material step and the floor |
| Last look before the blind read, after the judgment is written | [craft/slop.md](references/craft/slop.md) | The tells that read as generic, each with what to do instead |

## The score

1. The owner's reactions to built screens: accept or reject at `material` stage, in their words, logged in the repo's verdict log. This is the main score, because it's what ships.
2. Their reactions to directions and sketches, reported beside it. A sketch accept that fails as material is the gap step 5 exists to close.
3. Blind-read parity: how often a reader with no context takes our built part for the shipped product next to the best peer's.
4. Cold-read match: whether the reader's answer for what the screen is for and what to do first matches what the builder meant.
5. Prediction hit rate: of the moves where a reaction was predicted before the owner saw them, how often the prediction was right, overall and by confidence. It counts only when the log takes sides.
6. Real people on changed screens: `cro`'s finish rate, clicks and seconds, once there's volume.

The floor gates a change, but it never shows up in the score.

## Hard stops

- Never score your own work, and never write a verdict the owner didn't give.
- No hand-rolled primitives, and no `any`.
- A rule broken twice becomes a lint rule whose message names the replacement.
- Docs (the index, `DESIGN.md`, `COMPONENTS.md`) ship in the same PR as the code.
- Nothing reaches the owner without a desktop and a phone look at it running.
- Nothing built reaches the owner until its blind read passes: parity at least 40%, no part losing every run, no part that does nothing for the person, and at most half the parts generic. Below that, they'd only be telling you what the reader already did.
- Every part of a built screen has a source in the parts list. An unsourced part is hand-built, and it gets flagged and justified.
- Every move reaches the owner as something they can decide on, never as words alone: the real screen now, beside a live reference captured today, beside the move rendered in the product's own fonts, colours, icons and live data, on desktop and a phone. A grey wireframe never counts. Hand-build a mock only as a last resort, and say what's real and what's sketched. ([aim.md](references/aim.md))
- A new visual direction or a change to the design system's shape is the owner's call.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, run files, judgments, cold reads, peer research, drafts and mocks | the agent's | the agent's |
| UI changes inside the accepted direction (copy, layout fixes, states, focus, a component built properly) | the agent's, through the repo's gate, plus a desktop and phone look at it running | a PR with before and after shots |
| A lint rule for a mistake made twice, index and doc updates | the agent's, through the gate | a PR |
| A new visual direction, a change to the design system's shape (layers, token families, a second signature component), a new font or accent | the owner's: an inbox line with the shots, the peer and the prediction | the owner's |
| Removing or renaming a component, token, route or accessible name people, tests or agents depend on | the owner's | the owner's |
| Writing a verdict or a case | only from the owner's own words | only from the owner's own words |

`use` never types into the owner's signed-in apps, never touches their running app or real data (it uses a throwaway build or the public site, signed out), and never edits a shared checkout's working tree.

## The run

**Done:** every product with a `use` block has a fresh look, cold read and floor on its core screens, the ledger's `use` block is current, 1 to 3 taste-led moves are in front of the owner as decisions with predictions logged, and one inbox section lists them.

**Readiness mode** (the default, and it does useful work at zero traffic):

| Item | Done looks like |
|---|---|
| `situation` | Written for each core screen, from evidence |
| `use-pass` | A judgment file covering desktop, phone and keyboard for every core screen, with `look.mjs` receipts |
| `peers` | Two or three peers per core job, opened live this month, each with what to take |
| `cold-baseline` | `coldread.mjs --runs=3` on every core screen, with the match recorded |
| `material-baseline` | `material.mjs spec` and a `blind` read on every core screen against its best peer, with parity, value gaps and the top tells recorded |
| `floor-baseline` | `floor.mjs` run: lint counts by rule, index sync, the keyboard trail |
| `verdict-log` | The repo has a verdict log, and `use.shown` links every screen `use` showed the owner |
| `taste-model` | Your own taste model exists and was read, or reactions are being collected into it; otherwise the default is in effect and the inbox says so |

**Loop mode** starts once `use` has shown the owner at least 5 screens, or once `cro` has the minimum sample on a changed screen. From then on, the run reports and judges acceptance rate (material stage first), prediction hit rate, cold-read match before and after, and `cro`'s finish rate, clicks and seconds on changed screens (when both stranger files have 3 or more runs per device). `eval-use.mjs --experiment=<id>`:

- **KILL**: the owner rejected it, or cold-read match fell, or a `cro` job that finished before now fails, or the floor failed after the change.
- **KEEP**: the owner accepted it and none of the above happened.
- **INCONCLUSIVE**: everything else, including no reaction yet.

**The hunt** runs every time, and once readiness is done it's the whole run. The point is to bring the owner things that match their taste before they ask, not to list defects. Missing states and code hygiene stay in the floor. Every run proposes 1 to 3 taste-led moves, each a direction, a reference to study, or a rewrite of UI copy in the voice in effect. Each cites the precedent it rests on (a principle in the taste in effect, or a dated verdict) and carries a logged prediction ([predict.md](references/predict.md)). Sources, in order of weight:

1. **Where people spend time and the experience is weakest.** `seo`'s top entry pages and `cro`'s stranger runs: the screens with the most arrivals where the judgment from step 2 was worst, plus `cro`'s stalls and phone-only failures.
2. **Patterns in the owner's reactions.** What their rejects share across products, and which accepted precedent hasn't reached a screen it fits yet.
3. **Where the UI fights the person's mental model.** Our nouns on screen, splits the person doesn't make, an order that isn't theirs (from the situation and the cold reads).
4. **UI copy against the voice.** Headings, labels, empty states and errors on the most-used screens.
5. **The best peers' new work, monthly.** New releases from the peers in `use.peers` and new components or libraries worth adopting, each opened live with the date.
6. **Code, secondary.** The same thing done two ways, and the lint rules growing fastest in the baseline.

Each opening carries a receipt (a screenshot or URL, a quote, the date) and a rank: people affected (entry traffic, how often the screen is used) times how much it would move the owner's reaction or the cold read, divided by hours. Keep the top 5 `open` in `opportunities` with `"skill": "use"`, mark the rest `dropped` with a reason, and never re-propose a dropped one. An opening that belongs to another skill (a stall that's a funnel problem) goes to `opportunities` tagged with that skill. If the hunt finds nothing, write "none found" and list the sources checked.

**Inbox.** Write `## Design (use)` in `$OPS_HOME/reports/<date>/INBOX.md` when the weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/USE.md`.

- Decisions (`- [ ]` lines, cheapest first, with minutes): each taste-led move with its three images (now, reference, rendered move), the peer, the precedent and the prediction.
- Shipped: each change, the look at it running, the experiment id.
- Movement: acceptance rate, prediction hit rate, cold-read match and `cro` numbers on changed screens, this run against the last.
- Not measured: what couldn't run and why.

**Save.** Write the `use` block with `ledger.mjs`. If `OPS_HOME` is a git repo, commit `presence/` by path.

## Gotchas

Each carries the month it was learned, so a later run can check whether it still holds.

- **Look at every shot before a cold read** (2026-12). A scripted click didn't take while a side panel was open, so a shot labelled as one view showed another, and the first cold read compared the wrong images. Open every image before it goes to a reader.
- **Write `intent` as one purpose and one first action** (2026-12). Intents that listed two first actions, or features the screen needn't name (that a list is ranked), cost readers marks they hadn't earned.
- **Results that load late look empty** (2026-12). Results that load after the page did showed a loading state for many seconds, longer on the phone. Wait for the loading state to go before you shoot (`--settle`), and say how long it took. The wait is part of what using it felt like.
- **The focus check can miss** (2026-12). `look.mjs` reads outline and box-shadow. Rows that show focus only as an underline are flagged as weak, not missing. Confirm by eye with a shot.
- **A shared checkout can hold an uncommitted verdict log** (2026-12). A log that isn't on the configured ref yet is read from disk, read-only.
- **The floor catches real drift and still means nothing for good** (2026-12). It found a new component missing from the index, so the gate failed until it was indexed. On another product the lint baseline fell over a week while every recent verdict was a reject.
- **A screen-only blind read misleads** (2026-12). Two rounds of layout fixes on a home page scored 0 of 3 both times. The reader kept naming parts that did nothing for the person: a mood banner, a search for the wrong thing, a mostly empty rail. Read every part with `--job`. Dev overlays (a framework's dev badge) are hidden before shots, because readers counted them.
- **The crop picker can grab the wrong part** (2026-12). It once took a sidebar "Sign in" for the primary button. Open every crop before the blind read and fix it with `--select=name:css`.
- **Cookie banners land in the shot** (2026-12). An analytics banner sat over the list in the first whole-screen crop. `material.mjs` now hides fixed consent banners before every shot. It never clicks them, because accepting would set a cookie on the real product.
- **Tailwind v4 colours are oklch** (2026-12). `material.mjs` normalises every colour through a canvas. A colour count of 0 means the parser broke, not that the page has no colours.
- **Hairlines need content** (2026-12). A dislike of hairline dividers turned out to be about rules dividing sparse sections, FAQ rows and headers, where nothing lined up; the same owner liked hairlines as a grid full of data. Before you add a 1px line, ask whether it lines up data (table columns, a timeline axis, an input edge). If not, separate with space or a tone shift. When you raise it, show the live page next to the same page with the lines removed (inject CSS), not a sketch.
- **Words and rough sketches don't let anyone decide** (2026-12). Moves described only in words left the owner unable to choose, and rough sketches beside screenshots didn't help either. Moves shown as the real screen, a live reference and a faithful render in the product's own look did.
