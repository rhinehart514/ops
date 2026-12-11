---
name: plg
description: Product-led growth (PLG) for your products. Makes one user's normal output bring new people into the product. Something a user makes or does (a shared link, a card that unfurls in Slack, a page sent to a teammate, an invite built into the work, a link an agent hands to someone) should reach a recipient who then starts using the product. It checks every shared surface from the outside: link previews as Slackbot, LinkedInBot and Twitterbot, plus a cold recipient load in a browser of its own on desktop and a phone. It pulls real counts of shares, recipient opens and recipient starts from the product's own sources, hunts for new openings in what peers make shareable and what users already pass around, and pitches bets (artifact, multiplayer, agent_share, wedge). Each bet has a live outside receipt, a pass bar and a kill date, and a script decides KEEP or KILL. Keeps a `plg` block in the shared presence ledger. Use when the owner asks about virality, sharing, referrals, invites, share links, link previews, unfurls, OG cards, "why doesn't anyone share this", word of mouth, network effects, embeds, "how do users bring other users", PLG, or "growth week". Boundaries: cro converts people who already arrived (plg only builds what brings someone new); seo owns on-site pages and indexing; geo owns third-party mentions and directories; aao owns anything an agent calls. No share-to-unlock, invite pop-ups or point schemes.
---

# PLG

`seo` gets a product found, `geo` gets it named by AI, `aao` gets it used by agents, and `cro` gets the person who arrives to finish their job. `plg` gets that person's output to bring the next person in. The only things it builds are cases where one user's output or action reaches someone new: a page someone sends, a card that unfurls in a chat, a project shared with a teammate, a link an agent hands out. Converting someone who already arrived is `cro`'s.

It works outside in. The measure and pitch steps never read the product's source. They read what a stranger and a link-preview bot get from the live site, and counts from the product's own logs and stores. Source is read in only two places: to find which tables and log lines hold the counts (load), and to learn the shape of private links it can't open (privacy).

Readiness mode (little or no sharing yet) judges only live checks: does each shared surface unfurl, open cold, and offer the recipient a way in. Loop mode judges bets on real counts. A bet's verdict always comes from `counts.mjs --verdict`, never from a number an agent typed.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `out` (`out`), `mon` (`mon`) and `ret` (`ret`). `plg` owns `plg`. All of them write `opportunities`, and this skill tags its entries `"skill": "plg"`. Write by reading the file, changing only the `plg` block and `opportunities`, and writing it back with the same formatting (`lib/ops.mjs` has `writeBlock` and `upsertOpportunities`, which refuse if any other key would change). Other sessions may hold uncommitted edits.
- Runs: `$OPS_HOME/presence/<id>/plg-recipient-<date>.json`, `plg-counts-<date>.json`, `plg-verdict-<date>.json`, and screenshots in `plg-shots-<date>/`. A second run that day gets `-2`.
- Reads from the other skills: the ledger's shared `sources` and `conversion.min_sample` (cro), `seo`'s Search Console pulls, `panel-<date>.json` (geo), `suite-<date>.json` (aao).
- How to do each readiness item and each bet type, with dated peer evidence: [references/playbook.md](references/playbook.md).
- Product list and owners: `$OPS_HOME/projects.json`.

## Scripts

Node 20+ (22+ to drive system Chrome directly), no install. Run them from this skill's directory; they import the repo's shared `lib/`. Each reads the ledger and writes a dated run file. Neither writes the ledger; the run does.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/recipient.mjs" <id> [--only=a,b] [--devices=desktop,phone] [--peers=on|off|only] [--bots=on|off] [--browser=on|off]
node "${CLAUDE_SKILL_DIR}/scripts/counts.mjs" <id> [--days=28] [--only=a,b]
node "${CLAUDE_SKILL_DIR}/scripts/counts.mjs" <id> --verdict [--today=YYYY-MM-DD]
node "${CLAUDE_SKILL_DIR}/scripts/counts.mjs" <id> --ga4-events [--days=28]
```

`recipient.mjs` checks every `plg.surfaces` entry (ours) and every `plg.peers` entry (other products), and builds the base URL as `https://<domain>`:

- Link previews. It fetches the URL as Slackbot-LinkExpanding, LinkedInBot and Twitterbot. It records the status and redirects, og:title, og:description, og:image (fetched, and it must answer `image/*`), twitter:card and robots. It flags a page whose image or title is just the site-wide card from the home page. A 401, 403, 429 or 503 to a bot is `unknown`, not dead.
- Cold open. The family's cold browser (`lib/browser.mjs`: system Chrome with a throwaway profile, never your windows; Playwright through npx only as a stated fallback) with no model, on 1440×900 and an emulated iPhone 15. It records the landing URL (fail on a sign-in redirect unless `signin_ok`), page errors, visible text (fail under `min_text`, default 80 characters), the first-screen actions, and the surface's call to action (`cta`, a pattern on its visible text first and its address second). The script clicks the CTA and checks where it lands (`cta_expect`). A download or new-tab CTA is checked by fetching its target. A counted outbound link (`plg.outbound_path`, or cro's `conversion.outbound_path`) stops at a placeholder, so production click counts stay clean. `wait_s` waits for results that compute after load.
- Receipts. Every surface gets the date, a short excerpt of its tags and text, and a screenshot path.
- Self-exclusion. It sends the family's `/robots.txt?ops-check=<run>-start|end` markers, so cro's funnel and these counts drop its loads.
- Private links. A private link shape with no `sample_url` is reported as "needs the owner's sample link". With one, only its previews are fetched. It is never opened in the browser, because an open can count on the owner's side.

`counts.mjs` counts each `plg.metrics` entry for the window and the one before, from the shared adapters in `lib/sources.mjs` (request logs, Firestore counts and scans, SQL, a JSON endpoint, GA4). A Firestore scan reads only the named non-personal fields and counts array items in the window (`count: "items"`), map sizes (`count: "map_over"`) or docs in the window. A scan never reads a field that holds a name. `missing` is reported with a `why`, never estimated. A source that isn't configured or can't be reached is listed under "not measured" with the fix.

It writes counts only: no names, emails, IPs, tokens or ids. `--ga4-events` lists the property's event names, so you can see what is tracked before writing a metric. `--verdict` judges bets (see [Judging what worked](#judging-what-worked)).

## Ledger block

```json
"plg": {
  "mode": "readiness | loop",
  "mode_rule": "loop when a loop metric marked 'external open' or 'recipient start' counts min_sample.conversions real events in 28 days",
  "outbound_path": null,
  "privacy": { "rule": "…", "decision": null, "found_<date>": "…" },
  "surfaces": [
    { "id": "title-page", "kind": "public", "url": "/titles/…", "cta": "^start free$", "cta_expect": null, "wait_s": 2, "min_text": 80, "signin_ok": false, "found_from": "…" },
    { "id": "shared-list", "kind": "private", "shape": "/l/<token>", "sample_url": null, "note": "metadata read from origin/main @ <sha>" }
  ],
  "peers": [ { "id": "peer-event", "product": "<peer>", "type": "multiplayer", "url": "https://…", "cta": "^register$", "why": "…" } ],
  "metrics": [
    { "id": "lists-shared", "loop": "share created | external open | recipient start | multi-user artifact | exposure", "label": "…", "source": "db", "sql": "select count(*) from shared_lists where created_at >= :since and created_at < :until" },
    { "id": "chat-arrivals", "source": "ga4", "metric": "sessions", "dims": [ { "field": "sessionSource", "regex": "slack\\.com|linkedin\\.com|com\\.linkedin\\.android" } ], "counting_since": "YYYY-MM-DD" },
    { "id": "share-arrivals", "source": "ga4", "event": "page_view", "dims": [ { "field": "pageLocation", "regex": ".*[?&]via=share.*" } ], "new_with_bet": true },
    { "id": "recipient-start", "source": "missing", "why": "…" }
  ],
  "items": { "link-previews": { "status": "todo", "date": null, "url": null, "note": "" } },
  "bets": [ {
    "id": "plg-001", "type": "artifact | multiplayer | agent_share | wedge", "status": "proposed | approved | live | kept | killed",
    "what": "…", "why": "…",
    "receipts": [ { "url": "https://…", "seen": "YYYY-MM-DD", "quote": "…", "file": "plg-recipient-….json" } ],
    "isolation": "the route or module a single delete PR removes",
    "pass_bar": { "metric": "<metric id>", "min_count": 10, "exposure_metric": null, "control_metric": null, "min_count_basis": "…" },
    "kill_date": "YYYY-MM-DD", "shipped": null, "verdict": "NEEDS_DATA"
  } ],
  "hunt": { "date": "…", "sources_checked": [ "…" ] },
  "updated": "YYYY-MM-DD"
}
```

Item status is `todo`, `in-pr`, `kit-ready`, `waiting-owner`, `held` (a bet is measuring it), `done` (checked live, with the run file in `url`) or `n/a` (with a reason). Never mark `done` from memory. `counting_since` is the first date a metric's source holds real data; a verdict needs a full baseline window after it. `new_with_bet` marks a metric that counts a marker the bet itself adds, so it is zero before the ship date by construction.

## Checklist

Readiness items, by product type. How to do each one is in the playbook.

| Item | What done looks like | software | local | content | listings | consumer-app |
|---|---|---|---|---|---|---|
| `link-previews` | every public shared surface gives 200, og:title, an og:image that answers `image/*`, and twitter:card to all three bots | ✓ | ✓ | ✓ | ✓ | ✓ |
| `private-previews` | the owner has decided what each private link's preview may show, and a sample link of each shape shows exactly that | if private sharing | if private sharing | if private sharing | if private sharing | if private sharing |
| `item-cards` | a shared item unfurls as that item (its own title and image), not the site-wide card | ✓ | ✓ (the place) | ✓ (the piece) | ✓ | ✓ |
| `cold-open` | every shared surface opens signed out on desktop and phone: no sign-in redirect, no page errors, visible content | ✓ | ✓ | ✓ | ✓ | ✓ (web fallback for app links) |
| `recipient-next-step` | the page a recipient opens names one next step into the product that works, on the first screen | ✓ | ✓ | ✓ | ✓ | ✓ |
| `loop-metrics` | shares created, recipient opens, recipient starts and multi-user artifacts each have a real source in `plg.metrics`, and none reads `missing` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `attribution` | a recipient's arrival can be told apart from other visits without personal data (a `?via=` marker, or a server count on the link) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `baseline-window` | every loop metric has at least 14 days of counts before the first bet ships | ✓ | ✓ | ✓ | ✓ | ✓ |
| `no-fake-virality` | no share-to-unlock, invite pop-up, contact upload or point scheme anywhere | ✓ | ✓ | ✓ | ✓ | ✓ |

Order: `link-previews`, `cold-open`, `loop-metrics`, `private-previews`, then whatever the recipient check shows fails most. Readiness is clear when every item is `done`, `waiting-owner` or `n/a`.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, recipient checks, counts, verdicts, peer scouting | the agent's | the agent's |
| Fixing a broken preview or cold open on a public page (missing og:image, an image that 404s, a crash) | the agent's, shipped through the repo's release rule, then a recipient check on prod | PR with the before and after checks |
| Adding first-party counting with no personal data (a `?via=` marker, an aggregate counter, a log line) | the agent's | PR |
| Shipping an approved bet | the agent's, in its isolated route or module, then a recipient check on prod | PR |
| Approving a bet, any new shared surface, anything that changes what a private link or its preview reveals | the owner's: one inbox line with the receipts | the owner's |
| Removing or renaming a URL, share link shape or field people depend on, release switches (for example an env flag that makes profiles public) | the owner's | the owner's |
| Killing a live bet | the agent's after a script `KILL` (one delete PR); the owner's after `INCONCLUSIVE` | the owner's |
| Creating accounts, share links, invites, or sending anything to a person | never. Ask the owner for a sample link | never |

Never build share-to-unlock, invite pop-ups, contact imports, or points and credits for inviting. A bet that only works with one of those is dropped. Keys and credentials are read by env var name from the environment or `$OPS_HOME/.env` and never printed, logged or written to a run file.

## The run

Done: every product with a `plg` block has a fresh recipient check and counts pull, open bets have a verdict file, the hunt has run and its top 5 openings are ranked in the ledger, at most 3 moves per product are shipped and checked on prod or sit in a PR, and one inbox section lists what waits on the owner and what couldn't be measured.

1. Load. Read the ledger. If there's no `plg` block, create it:
   - Surfaces. Take the public pages people pass around: one of each page type from the sitemap, the pages `aao`'s suite answers link to, and the pages `seo`'s queries land on. Add the private link shapes from the repo at `origin/main` (`git fetch`, then `git show origin/main:<path>`, never a checkout in a shared repo). For each shape, record what its metadata sets and that it needs the owner's sample link.
   - Metrics. Find where the product records shares, opens and starts: tables and fields, log lines, GA4 events (`--ga4-events`). Every metric gets a real source (added once to the ledger's `sources`) or `missing` with a why.
   - Items. Add every checklist item.
   - CTAs. Run `recipient.mjs` once without `cta` patterns, read each surface's `first_screen_ctas`, and set the patterns from what the page really offers.
2. Measure. Run `recipient.mjs <id>`, then `counts.mjs <id>`. Read each failing surface's excerpt, actions and screenshot, not only the verdict line.
3. Verify before you believe. Check every surprising count against its raw source, with counts only: when the records were created (a burst in one hour is a test or a backfill), which source names a GA4 pattern matched, and whether a request-log referrer is external. Reproduce every cold-open failure in a browser of your own before calling it a defect.
4. Judge. Run `counts.mjs <id> --verdict`. Write each bet's verdict into the ledger. Act on it by the trust table: `KILL` opens the single delete PR, `INCONCLUSIVE` goes to the owner, and nothing is rolled back on a small sample. Set `mode` from `mode_rule`.
5. Find the moves, up to 3 per product, in this order:
   1. Broken. A shared surface that fails a preview or a cold open (fails, not `unknown`).
   2. Blind. Loop metrics that read `missing`. A bet on a metric with no source can't be approved, so instrumenting comes first.
   3. Checklist. The next open readiness item.
   4. Openings. These run every time, and once readiness is clear they are the whole run. The sources:
      - Peers. What peers make shareable: cards, embeds, public outputs, and invites built into the work. Run `recipient.mjs --peers=only` on 2 to 4 peers once a month, or when a bet needs a receipt. Read their cards, first-screen actions and where their CTA lands.
      - What users already pass around. GA4 sessions from chat and social apps, external request-log referrers, loads of share-link shapes, and mentions in `geo`'s footprint. What people copy, screenshot or paste elsewhere is demand.
      - Outputs nobody can share yet. Everything the product makes for a user (a result, a report, a project, a check) with no link, a site-wide card, or no way to send it to someone else. The recipient check lists them.
      - Asked for as an artifact. `geo` panel prompts and `seo` queries that ask for something the product could hand over as a link: a list, a report, a calendar, a card.
      - Agent answers that hand out links. `aao`'s suite answers: which of our URLs agents give people, and whether those unfurl and open well.
      Each opening carries a receipt (URL, short quote or run file, and the date). Rank by reach (people who would see it, from the counts or `seo`'s pulls) divided by effort in hours. Keep the top 5 `open` with `"skill": "plg"`, mark the rest `dropped` with a reason, and never re-propose a dropped one. An opening for another skill goes to `opportunities` with that skill's tag. If the hunt finds nothing, write "none found" and list the sources checked in `plg.hunt`.
   Each move traces to a recipient check, a count or a peer receipt.
6. Pitch. Turn the top openings into at most 3 bets, written to `plg.bets` as `proposed`. A bet has:
   - a type (`artifact`, `multiplayer`, `agent_share`, `wedge`)
   - at least one live outside receipt from a peer, and one of ours
   - an isolated route or module, so killing it is one delete PR
   - a `pass_bar` with a measurable `metric`, `min_count` no lower than `conversion.min_sample.conversions`, and an `exposure_metric` or `control_metric` where one exists
   - a `kill_date` 14 to 21 days after the ship date
   A bet whose metric reads `missing` stays `proposed`, and its instrumenting becomes a move. Approval is the owner's.
7. Ship. Only approved bets and fixes from the trust table. Read the repo's AGENTS.md, build the bet in its isolated route or module, run the gate, release by the repo's rule. Then run `recipient.mjs --only=<surfaces>` on prod. Set `shipped`, then set `kill_date` to 14 to 21 days later. An `owner: other` product gets a PR with the before and after checks.
8. Inbox. Write `## Spread (plg)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/PLG.md` and show it to the owner. It has four parts:
   - decisions: `- [ ]` lines, cheapest first, with minutes (bet approvals with their receipts, sample links, privacy calls)
   - shipped: change, prod recipient check, bet id
   - movement: loop metrics, this run against the last, and bet verdicts
   - not measured: each `missing` metric and failed source, with the exact fix
9. Save. Write the ledger's `plg` block with `items`, `bets`, `hunt`, `mode` and `updated`, and append openings to `opportunities`. If `OPS_HOME` is a git repo, commit `presence/` by path.

Once a month, also check for new sharing surfaces (new chat apps' preview rules, new card formats, new embed or share-sheet behavior, new peer mechanics) and add what's real to the playbook with its source and date.

## Judging what worked

- `counts.mjs --verdict` decides, in this order. A metric with no real source gives `NOT_MEASURABLE`. A bet not yet shipped gives `NOT_LIVE`. A source that failed this run gives `NO_DATA`. Readiness mode gives `NEEDS_DATA`. A metric without a full baseline window before the ship date gives `NEEDS_DATA`. Before the kill date the bet is `PENDING`. Then it is `KEEP`, `KILL` or `INCONCLUSIVE`.
- The bar is `max(pass_bar.min_count, conversion.min_sample.conversions)`. `KEEP` needs the count in the bet's window to reach the bar and beat the expected count with z ≥ 1.96. The expected count is the baseline window's count, scaled by what `control_metric` did over the same dates.
- The minimum sample is cro's rule. The exposure metric must reach `min_sample.entrants` (100), and an existing metric must already have had `min_sample.conversions` (10) in its baseline window. Below it, a clear win can still be kept, but nothing is killed. The answer is `INCONCLUSIVE`, and the owner decides or the kill date moves once.
- A `new_with_bet` metric has no baseline. Its bar is absolute, and only its exposure metric guards the sample.
- One bet per metric at a time. Two live bets moving the same count can't be told apart.
- Readiness checks are judged on every run, apart from counts. A bet whose surface stops unfurling or opening is broken, and that is the only reason to roll one back before its verdict.

## Gotchas

Each carries the month it was learned, so a later run can check whether it still holds.

- Screenshots in the working directory (2026-12). Playwright MCP 0.0.85 resolves a screenshot's file name against its working directory, not `--output-dir`, and a first run wrote its screenshots into the home folder. The shared browser now writes screenshots by full path (system Chrome) or starts Playwright inside its own temp folder (fallback).
- A loose GA4 pattern counted the wrong visitors (2026-12). `t.co` inside a regex also matched longer host names that contain it (an AI answer engine and a personal site), so "chat and social arrivals" read several times the real number. GA4's FULL_REGEXP matches the whole source name, so list hosts whole and keep AI answer engines out (they are `geo`'s arrivals).
- Request-log referrer filters also match our own domain (2026-12). Paths can contain chat app names. Count only external referrer hosts.
- Test data looks like sharing (2026-12). Every share record in one product was created in two short bursts and none was ever opened. Read creation hours before calling a share count real.
- Labels lie (2026-12). A "Send link" button turned out to email the visitor a link to themselves, not send the page to someone else. Find out what an action does in a browser before you count it as sharing. Don't submit a form that sends anything.
- CTA patterns match the wrong element (2026-12). A loose pattern matched a peer's nav link instead of its sign-up button, and a host-name pattern matched a subdomain link. The script prefers visible text over the address. Anchor patterns to the button's words (`^get started free$`).
- Downloads and new tabs don't move the page (2026-12). A CSV link read as "click did not go anywhere" until the script started fetching such targets instead of clicking them.
- Phones hide CTAs (2026-12). A peer's "Sign up" sits behind the menu on an iPhone-sized screen, so a pattern that works on desktop finds nothing on the phone. Give a peer's CTA pattern the phone's alternative too (`^sign up$|^star`).
- Bot blocking varies by bot (2026-12). One peer page answered 200 to Slackbot and 403 to LinkedInBot and Twitterbot from the same machine. That is `unknown`, so check it by hand, not as a broken preview.
- Cookie banners come first (2026-12). On a site with a consent banner, a recipient's first two first-screen actions were the cookie choice. Read first-screen actions past it.
- In-page dialogs don't move the page either (2026-12). An "Order" CTA that opens an order-sheet `<dialog>` read as "click did not go anywhere". Before calling a CTA broken, check in your own window whether a dialog opened.
