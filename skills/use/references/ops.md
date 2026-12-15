# Operations: files, scripts, the ledger, the score and the run

Load this when a step runs a script, writes a run file or the ledger, scores, or when the recurring run (readiness, loop, the hunt, the inbox) is going. A one-screen review or a direction in conversation doesn't need it beyond the script line it runs.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg`, `ret`, `mon` and `out`. `use` owns `use`. All of them write `opportunities`, tagged `"skill": "use"` for this one. `use` reads `cro`'s `conversion` block (stalls, phone-only failures, finish rate on changed screens) and `seo`'s top entry pages.
- Run files in `$OPS_HOME/presence/<id>/`: `use-look-<date>.json` (with shots in `use-shots-<date>/`), `use-spec-<date>.json`, `use-crops-<date>.json` (with crops in `use-crops-<date>/`), `use-blind-<date>.json`, `use-cold-<date>.json`, `use-floor-<date>.json`, `use-score-<date>.json`, the judgment you write, `use-judgment-<date>.md`, and the problem-first memos, `use-problems-<date>.md`. A second run that day gets `-2`.
- In the product repo: the verdict log (`use.repo.verdicts`, default `design/verdicts/log.md`) and cases (`use.repo.cases`, default `design/cases/`). The repo's path comes from `use.repo.path`, else `path` in `$OPS_HOME/projects.json`.
- Your taste model: `$OPS_HOME/taste/` (or `OPS_TASTE`). Private. It never goes into a product repo or a public file.

## Scripts

Node 22+ for the scripts that drive a browser (`look.mjs`, `material.mjs`, `compose.mjs`, `move.mjs`; they drive system Chrome through the shared `lib/browser.mjs`), Node 20+ for the rest. No install. Run them from this skill's directory; they import the shared `lib/` at the repo root, so install by symlink. None of them writes the ledger except `ledger.mjs`.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/context.mjs" (<id> | --url=<url> | --shot=<path> --product=<id>) [--screen=<screen-id>] [--json]
node "${CLAUDE_SKILL_DIR}/scripts/compose.mjs" (<id> [--screen=<id>] | --url=<url> [--id=<id>]) [--devices=desktop,phone] [--settle=2500]
node "${CLAUDE_SKILL_DIR}/scripts/compose.mjs" <id> --shot=<png> --regions=<json file or inline> [--first=<px>]
node "${CLAUDE_SKILL_DIR}/scripts/move.mjs" (<id> --screen=<id> | --url=<url> --id=<id>) --label=<name> (--css=<file> | --js=<file>) [--devices=desktop,phone] [--settle=2500] [--after=1200]
node "${CLAUDE_SKILL_DIR}/scripts/taste.mjs" reactions [--write]
node "${CLAUDE_SKILL_DIR}/scripts/look.mjs" <id> [--origin=<url>] [--only=a,b] [--url=<url>] [--devices=desktop,phone] [--settle=2500]
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> spec|crops --ours=<url> --peers=<url>[,<url>] [--device=phone] [--parts=…] [--select=name:css]
node "${CLAUDE_SKILL_DIR}/scripts/material.mjs" <id> blind --screen=<id> [--ledger-screen=<id>] --job="<who>, trying to <job>" --crops=<use-crops run file> [--runs=3]
node "${CLAUDE_SKILL_DIR}/scripts/coldread.mjs" <id> --screen=<id> --shots=a.jpg[,b.jpg] [--compare=c.jpg] [--runs=3] [--label=before|after]
node "${CLAUDE_SKILL_DIR}/scripts/copycheck.mjs" (<id> [--screen=<id>] | --url=<url> | --file=<path> | --text=<copy>) [--coffee] [--json]
node "${CLAUDE_SKILL_DIR}/scripts/floor.mjs" <id> [--manual=<file or inline JSON>]
node "${CLAUDE_SKILL_DIR}/scripts/eval-use.mjs" <id> [--experiment=<id>] [--reconcile [--apply]]
node "${CLAUDE_SKILL_DIR}/scripts/ledger.mjs" <id> --merge=<partial.json> | --block=<file> | --opportunities=<file> | --create --domain=<d>
```

- `context.mjs` loads the product before any judgment: it resolves a URL's host and path (or a screenshot with `--product`) to the product and screen, and prints the screen's fields, the taste in effect, the verdicts for this screen (each labelled with how it matched: id, path or path word) and the newest of each label, cases, `DESIGN.md`, peers and their age, predictions, bookkeeping gaps in both directions, the blind gate's calibration and the latest runs, ending with **Return to the owner**. It writes `use-context-<date>.json`; an unresolved product writes nothing and says so. A screen guessed from a file name is marked `guessed`.
- `compose.mjs` measures the composition and draws it, never judging: shell, canvas, sections with their share of the first screen, distinct left and right edges, gaps, filled controls ranked by area, the largest element and largest text, and where the footer starts, on desktop and phone. It writes `use-compose-<date>.json` and `use-compose-<date>/` (`compose-<device>.png` overlays and `arrival-<device>.png` with the consent banner visible). Without `--screen` it reads every core screen except paths with a `<param>`. `--shot` draws supplied regions (`[{"name","x","y","w","h","kind":"section|control|shell|footer"}]`) over a screenshot.
- `move.mjs` renders a move on the live page: it shoots before, injects the CSS or runs the JS (as the body of an async function), shoots after, and builds a labelled side-by-side per device, in `use-move-<date>-<label>.json` and its folder. It hides consent banners in both shots and records that. A move below the fold won't show in a first-screen shot. It never submits forms.
- `taste.mjs reactions` compiles every product's verdict log, read only, into a count; `--write` writes the private `$OPS_HOME/taste/reactions.md`, one line per reaction. It never writes `taste.md`, `voice.md` or `references.md`.
- `look.mjs` loads each core screen in the family's cold browser (a throwaway headless profile, Global Privacy Control on) on desktop and a phone. It saves the first screen and the full page, tabs through the page and records where focus goes and whether it shows, plus errors, horizontal overflow and layout shift. It marks its own loads (`ops-check`) on a public origin. It judges nothing. `--url` looks at one page that isn't a core screen (named `adhoc-<path>`); with no ledger for the id it stops and says how to create one.
- `material.mjs` measures what a page is made of against its peers (`spec`), shoots the whole first screen and each part at 2x beside the peer's (`crops`), and runs the blind read as the person doing the job (`blind`: finish, value and flavour per part, plus easy, simple and coherent on the screen) through the `claude` CLI ([material.md](material.md)). It hides cookie banners and dev overlays before every comparison shot and never clicks them; `crops` also keeps one arrival shot of ours with the banner. `spec` without `--peers` measures ours alone. Filled controls are listed by size with the region each sits in (`prominent_filled_controls`); `primary_action` is a deprecated alias for the biggest one in the main region. `blind` reports `status`, `confidence`, and parity for the screen and parts separately, plus a composition read checked against `lead_capability`; `--ledger-screen` names the ledger screen when the blind screen id doesn't start with it.
- `coldread.mjs` runs a reader with no context through the installed `claude` CLI, one shot per read, and a judge scoring purpose, priority, first move and discoverability separately ([cold-read.md](cold-read.md)). `--compare` runs the preference separately, after the independent reads.
- `copycheck.mjs` flags AI copywriting tells (sentence structures, word choices, tone habits) across a live page, file, or inline text, and with `--coffee` runs the out-loud coffee test through the `claude` CLI ([voice.md](voice.md)).
- `floor.mjs` runs the repo's own design lint, or reads its committed baseline, and checks the component index ([floor.md](floor.md)). Every check reports `pass | fail | incomplete | n/a` with a reason; `--manual` records the five states, keyboard and escalation triggers with their evidence.
- `eval-use.mjs` writes the scoreboard from its sources and says which taste files are in effect. `--experiment` says KEEP, KILL or INCONCLUSIVE for one change. It matches verdict headings exactly, counts a prediction in both the ledger and the private log once, reports the blind gate's calibration (calibrated only when blind runs within 3 days of a material-stage accept passed on at least two screens; uncalibrated when under 20% of 5 or more runs pass; unknown otherwise, and both of the last two are low confidence), and ends with **Return to the owner**. `--reconcile` lists unlinked verdicts and candidate headings per open prediction; `--apply` writes only exact single matches (a heading dated on or after the prediction that names its `screen`), each with a `reconciled` record, logged to `use-reconcile-<date>.json`. A prediction with no `screen` is always low confidence, so give predictions a `screen`.
- `ledger.mjs` writes the `use` block and `use` openings through `lib/ops.mjs`, which refuses if any other key would change.

## Ledger block

```json
"use": {
  "mode": "readiness | loop",
  "repo": { "path": "~/code/shelfwise", "ref": null, "shared_checkout": false, "verdicts": "design/verdicts/log.md", "cases": "design/cases" },
  "serve": { "origin": "https://shelfwise.example", "how": "the live site, signed out" },
  "situation": { "who": "", "how_often": "", "stakes": "", "job": "", "mental_model": "" },
  "core_screens": [ { "id": "reorder-list", "path": "/l/demo", "job": "", "intent": "one purpose, in plain words", "first_action": "", "focus_names": "regex of the first action's accessible name",
                      "who_does_job": "person | their agent | both", "lead_capability": "the capability that should lead, in plain words",
                      "alternatives": ["other ways to do the same job"], "lead_evidence": "why it leads: a dated verdict, PRODUCT.md, data", "lead_unresolved": false } ],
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

The five fields from `who_does_job` to `lead_unresolved` are optional and come from the situation ([situation.md](situation.md)). The cold read and the blind read compare against `lead_capability` and `alternatives` when they're written, and report `incomplete` for priority when they aren't.

`repo.ref` set (for example `origin/main`) means a shared checkout: scripts read through `git show` and never touch its working tree. Item status is `todo | in-pr | kit-ready | waiting-owner | held | done | n/a`, with `date` and `note`. `done` needs a run file or URL that shows it.


## The score

1. The owner's reactions to built screens: accept or reject at `material` stage, in their words, logged in the repo's verdict log. This is the main score, because it's what ships.
2. Their reactions to directions and sketches, reported beside it. A sketch accept that fails as material is the gap the material step exists to close.
3. Blind-read parity: how often a reader with no context takes our built part for the shipped product next to the best peer's. Screen and parts are reported separately. It counts at the confidence the gate's calibration gives it ([confidence.md](confidence.md)): an uncalibrated gate is reported, never relied on.
4. Cold-read match: whether the reader's answer for what the screen is for, what leads, what to do first and what else they could do matches what the builder meant, each scored on its own.
5. Prediction hit rate: of the moves where a reaction was predicted before the owner saw them, how often the prediction was right, overall and by confidence. It counts only when the log takes sides.
6. Real people on changed screens: `cro`'s finish rate, clicks and seconds, once there's volume.

The floor gates a change, but it never shows up in the score.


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
| `taste-model` | Your own taste model exists and was read, or reactions are being collected into it (`taste.mjs reactions --write` compiles the verdict logs into `reactions.md`); otherwise the default is in effect and the inbox says so |
| `calibration` | `eval-use.mjs` reports the blind-read gate as calibrated: readers pass the screens the owner accepted at material stage. Until then its results go to the owner as low confidence ([confidence.md](confidence.md)) |

**Loop mode** starts once `use` has shown the owner at least 5 screens, or once `cro` has the minimum sample on a changed screen. From then on, the run reports and judges acceptance rate (material stage first), prediction hit rate, cold-read match before and after, and `cro`'s finish rate, clicks and seconds on changed screens (when both stranger files have 3 or more runs per device). `eval-use.mjs --experiment=<id>`:

- **KILL**: the owner rejected it, or cold-read match fell, or a `cro` job that finished before now fails, or the floor failed after the change.
- **KEEP**: the owner accepted it, none of the above happened, and the evidence is there: the floor passed after the change and an after cold read exists. An accept without that evidence is INCONCLUSIVE, with the missing piece named.
- **INCONCLUSIVE**: everything else, including no reaction yet.

**Reconcile before scoring.** `eval-use.mjs <id> --reconcile` lists verdict-log headings missing from `use.shown`, and the candidate headings for each open prediction. A single exact match is high confidence and `--apply` writes it. Zero or several candidates are low confidence: they go to the owner as a question, never guessed ([confidence.md](confidence.md)). A loop that never reconciles stays in readiness forever, because `shown` never reaches 5.

**The hunt** runs every time, and once readiness is done it's the whole run. The point is to bring the owner things that match their taste before they ask, not to list defects. Missing states and code hygiene stay in the floor. Every run proposes 1 to 3 taste-led moves, each a direction, a reference to study, or a rewrite of UI copy in the voice in effect. Each cites the precedent it rests on (a principle in the taste in effect, or a dated verdict) and carries a logged prediction ([predict.md](predict.md)). Sources, in order of weight:

1. **Where people spend time and the experience is weakest.** `seo`'s top entry pages and `cro`'s stranger runs: the screens with the most arrivals where the judgment from the first read was worst, plus `cro`'s stalls and phone-only failures.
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
- Return to the owner: every low-confidence item from the run (`context.mjs` and `eval-use.mjs` both end with this list), each as a question with its evidence ([confidence.md](confidence.md)).

**Save.** Write the `use` block with `ledger.mjs`. If `OPS_HOME` is a git repo, commit `presence/` by path.

