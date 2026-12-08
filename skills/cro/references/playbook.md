# CRO playbook

How to do each `conversion` checklist item, with evidence and dates. Add what the stranger run or the funnel proves, with the run file and the date. Examples use the fictional Shelfwise (`shelfwise.example`). Last checked: 2026-12-08.

## instrument-funnel

Every step of every core job needs a count that:
- includes people who decline analytics
- leaves out crawlers and our own runs
- holds no personal data

Read what the product logs before adding anything: request logs, its own aggregate counters, the database's created-at fields, then analytics. Write each step into `conversion.funnels` with its real source, and configure that source once in the ledger's top-level `sources`. A step nothing records gets `"source": "missing"` and a `why`. It becomes the first move, never an estimate.

What counts as good instrumentation:
- **Server-side, cookieless counts.** Count only document navigations from a person: `Sec-Fetch-Mode: navigate` plus `Sec-Fetch-Dest: document`. Write them per day as aggregate records, or as one structured log line per event, with the outcome (`ok`, `failed`, `refused`) and no input values. A redirect route for outbound clicks that increments a per-day counter is the pattern.
- **Outcomes, not just requests.** A check that couldn't read its input still returns 200. Log the outcome.
- **Self-labelled test traffic.** Our runs send `ops-check=` markers. Products that can should also skip counting requests that carry them.

What a first pass usually finds (2026-12, on a listings product):
- Flow steps are in the request logs, but their outcomes aren't logged anywhere.
- Created records are countable from their created-at fields, with a floor past any backfill.
- Only consent-gated analytics separates people from crawlers on listing pages.
- An outbound-click counter had stopped writing. Find out why before building anything on it.
- The product-analytics tool received only consent-gated page views, while the conversion events went to GA4 only.

Shelfwise example: `landing` (requests on `/`), `account-created` (`sql` on `stores.created_at`), `first-reorder` (`missing`: the reorder button isn't counted yet).

## stranger-baseline

- 4 to 8 jobs in `stranger-tasks.json`. Each one has:
  - `entry`: a page real traffic lands on, from Search Console top pages and GA4 landing pages in `seo`'s latest report, plus any launch door
  - `prompt`: in a visitor's words, never in the site's labels
  - `expect.url_any`: regexes for the goal page or the outside-link placeholder `^about:blank#ops-reached`
  - `expect.answer_matches` (optional): regexes the agent's final answer must match
  - `judge`: a sentence a strict reader can check
- Cover each core job once, and at least one job that starts on a page about something else (a visitor who lands on the wrong item). Real search traffic lands sideways.
- Run `--runs=3` on both devices. One run per job is not a baseline: in 2026-12, two jobs each flipped between pass and fail across two single runs on the same day.
- Never give a job that needs a real sign-in, a payment or a form that sends something. Stop at the sign-in page and measure later steps from production counts.

## time-to-value

Count clicks, fields and seconds from the entry page to the first useful result, from the stranger run's `seconds_to_goal` and the `[ops-nav]` time to first byte. Agent seconds include the model thinking, so compare them run to run, not with human benchmarks. Then remove steps (`subtraction`) before you make steps faster.
- A paste-in box that goes straight to the result (0 clicks, 1 field) is the shape to aim for.
- Cold first loads of several seconds on a home page are common on scale-to-zero hosting. Check the first load cold, not only warm.

## entry-paths

For each top entry page, the stranger run from that page has to find the core job without the address bar. On a phone, what's behind "Menu" doesn't count as visible.
- 2026-12: a home page whose only link to a core job sat in the nav found that job in fewer than half of the runs from `/` across both devices. When desktop found it, it took 2 or 3 clicks.
- Item pages are often the most common search landing. A visitor who lands on the wrong item needs a one-click way to their kind of item. Desktop runs took 7 to 9 clicks from a wrong item to the right category.

## no-premature-gates

Show the value first: the result before any sign-in, the listing before any save. Then make every door to an account offer the way in the job needs.
- 2026-12: a result page showed the full result with no account, which is good. But the header's account sheet offered only email sign-in, on the very pages where the job's path is a code-host sign-in. A phone run opened the sheet, found only the email form, and stopped.

## subtraction

List every field, click, choice and confirmation in the winning path from the stranger trail. For each one, ask what breaks if it's gone. Delete before you explain: fewer fields, no forced choices before value, no sign-in before a result, defaults filled from what the visitor already gave (the input they tried, the page they came from). One-click starters on empty states come next.

## empty-state-starters

Every empty input gets a one-click example. Every empty result gets the nearest real result with a note, never a blank.
- 2026-12: strangers with nothing of their own typed stand-in values into an empty input. A "Try it on an example" link under the box makes that one click. For Shelfwise: "Try it with a sample store's inventory".

## inline-recovery

For every error a visitor can cause (a bad input, a rate limit, a refused sign-in, an expired link), the message:
- says what happened and the fix, where it happened
- keeps what they typed
- offers the next step

Test each one by hand in a browser of your own with safe inputs (a malformed value, a nonexistent item). Never use someone else's data. Count sign-in refusals as their own funnel step when the product redirects them to a page with an error parameter.

## phone-parity

Every job runs on both devices. A job that finishes on desktop and fails on the phone is a phone bug until shown otherwise. Read the phone trail for crashes and errors first.
- 2026-12: at phone width, opening an item from an expanded group on a list page crashed to the error boundary (React's maximum update depth error, thrown in an effect cleanup). It reproduced by hand at 393 px. The same click at 1440 px worked, and the item page loaded fine directly.
- A Content Security Policy can block a third-party sign-in loader only on phone loads, logging console errors desktop never shows. Decide whether it matters before fixing it.

## deep-link-handoff

Every link an agent or a share hands to a person must open in the state it describes: the result with its input filled in, the item with its next step, the shared record. Test the URLs the MCP server actually returns, from `aao`'s suite file, in a stranger run with that URL as the entry. Tie each fix to `aao`'s `citable-results` item.
- 2026-12: a tool returned `/result?input=<value>`, which opened straight to the result. One logged request used a different parameter name the page ignored, so it showed an empty form. Accepting the alias cost one line.
