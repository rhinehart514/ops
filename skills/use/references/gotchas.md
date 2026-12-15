# Gotchas

Load this before running a script for the first time in a session, and whenever a result looks wrong.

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
- **Composition measurements are heuristics** (2026-12). `compose.mjs` takes `<main>` as the canvas when there is one, else the largest block with no shell in it; the largest element is chosen among media, text blocks and boxes inside sections. Chips inside a section add one-off edges, so read the edge counts, not just the list. Check the overlay picture before quoting a number.
- **Matching verdicts to a screen by path words is loose** (2026-12). One product's `bring` screen shares the path word "projects" with every `/projects` verdict. `context.mjs` labels each match with how it was made; discount path-word matches.
- **Compose, move and the overlays need system Chrome** (2026-12). On the Playwright fallback they save JPEGs and skip the overlay and the side-by-side, and say so.
