# The `seo` CLI interface

The `seo` skill calls a command-line tool named `seo`. This repo doesn't ship one yet. The skill only depends on what each command writes, not on how it's built, so any CLI that keeps this contract works.

## Finding the CLI

1. `SEO_CLI`, if set: the command to run in place of `seo` (an absolute path, or a name on your PATH).
2. Otherwise `seo` on your PATH.
3. Otherwise none: run the workflow by hand (below) and say in the inbox which steps were manual.

Check with `command -v "${SEO_CLI:-seo}"`, then `seo doctor`. An existing CLI often has its own root for projects, reports and keys. Point `OPS_HOME` at that root (the folder holding its `projects.json`, `presence/`, `facts/` and `reports/`) so the skill and the CLI read and write the same files. Keys stay wherever the CLI keeps them; the skill never reads or prints them.

All paths are under `OPS_HOME` (env var, default `~/.ops`). See `docs/ledger.md` for `projects.json`, facts and ledgers.

## Commands

| Command | What it does | What it writes |
|---|---|---|
| `seo doctor` | Lists what's connected: Search Console properties the signed-in account can see, GA4, Bing Webmaster, keys present (masked), and which projects have no data source | stdout only |
| `seo login` | Signs in to Google (Search Console, GA4, Indexing API) with OAuth and stores the refresh token | a token file under `$OPS_HOME/` (never printed) |
| `seo week` | The weekly measure step for every product in `projects.json`: pulls Search Console, GA4 and Bing; syncs Search Console history; scores one page per template; judges every registered experiment; drops findings that match `known-false-positives.json`; raises `ALARM` lines for dead sign-ins or unreachable sources | `$OPS_HOME/reports/<date>/WEEK.md` (one section per site: numbers, regressions, defects, candidate moves, experiment verdicts) and `week.json` (the same, structured) |
| `seo analyze [--fresh]` | The same measurement for the one project whose repo you're in (matched by remote or domain): verdict, the biggest leak, numbers, and what isn't measured. `--fresh` ignores cached pulls | stdout, plus `$OPS_HOME/reports/<date>/<id>.md` |
| `seo experiment add --project=<id> --name=<text> --pages=<url,url,…> --shipped=<date> --commit=<sha>` | Registers a shipped change. The pages are held: later runs warn before touching them until the window ends | appends to `$OPS_HOME/experiments/<id>.json` |
| `seo experiment [--project=<id>]` | Lists experiments and their state. Pending ones print "Pages are held until <date>". Verdicts are `kept`, `harmed`, `inconclusive` or `undecidable` (another change touched the pages inside the window). A CLI may name them differently (`improved` for `kept`, `confounded` for `undecidable`, `no data` when history has gaps); read them by meaning | stdout; verdicts written back to `experiments/<id>.json` |
| `seo tags --url=<url>` | Fetches the live page and checks title, description, canonical, robots meta, `X-Robots-Tag`, Open Graph, JSON-LD types and validity, `hreflang`, and the Markdown alternate link | stdout |
| `seo audit --url=<url> [--pages=N]` | Crawls up to N pages from the URL and scores on-page SEO (content in the HTML, headings, links, schema, speed signals, robots.txt and llms.txt). Refuses private and localhost URLs with an error rather than falling back to another site | `$OPS_HOME/reports/<date>/audit-<host>.json` and `.md` |
| `seo index --project=<id>` | Google's index status for each URL in the site's sitemap (URL Inspection API, within quota) | `$OPS_HOME/reports/<date>/index-<id>.json` |
| `seo extensions --url=<url>` (optional) | Scores one page per template with a set of browser extensions on prod (SEO, accessibility, AI-readiness checks) | `$OPS_HOME/reports/<date>/<id>/` |
| `seo history` (optional) | Stores daily Search Console page × query rows, so experiments can be judged against placebo windows | wherever the CLI keeps data outside the repo |
| `seo experiment noise --pages=<a,b>` (optional) | The lift a change on these pages has to beat, from placebo ship dates before the real one | stdout |
| `seo inbox [--date=<date>]` | Renders `reports/<date>/INBOX.md` to a standalone `inbox.html` you can publish wherever you read it | `$OPS_HOME/reports/<date>/inbox.html` |

## How experiments are judged

A shipped change is compared against the site's unchanged pages over the same window: clicks and impressions on the changed pages before and after, relative to the same ratio on pages nobody touched. That control is what separates a change's effect from a sitewide swing or a Google update. A verdict needs enough impressions on both sides; otherwise it stays pending, and it becomes `undecidable` when another change lands on the same pages inside the window.

## Running it by hand

Until the CLI lands, each step has a manual version:

- `seo week` / `seo analyze`: export the last 28 days against the previous 28 from Search Console (Performance, by page and by query), and note pages that dropped, queries with impressions and no matching page, and positions 4 to 20. Write that into `WEEK.md` by hand.
- `seo experiment add`: append `{ "name", "pages", "shipped", "commit" }` to `$OPS_HOME/experiments/<id>.json`. Judge it after 28 days against unchanged pages as above.
- `seo tags`: `curl -sL <url>` and read the head, JSON-LD and headers.
- `seo index`: Search Console URL Inspection for the changed pages.
- `seo inbox`: publish `INBOX.md` as it is.

Commands marked optional aren't required by the skill. When your CLI has them, the skill uses them for a deeper pass.
