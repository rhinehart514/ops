---
name: out
description: Signal-based outbound (out) for your products. Reaches organizations that didn't ask, but only when at least two independent public signals stack up on the same account inside 30 days, and only with finished work made for that account first (a fix, a pre-filled record they can claim, a brief built from their own public data). Scouts write dated, sourced evidence; a resolver merges it into one record per organization and lets it fade; a scorer explains why every account passed or didn't; a drafter stages kits and inbox lines; verdicts and learning come from real replies, proof-page opens and activations, credited to the signal combination behind each play. It checks deliverability (separate sending domain, SPF, DKIM, DMARC, MX) and the law (postal address, opt-out, suppression), and it never sends: every email, letter, DM, form, public reply or PR is sent by a person. Keeps an `out` block in the shared presence ledger. Use when the owner asks about outbound, cold email, outreach, prospecting, lead lists, "who should we reach out to", partner outreach, signals, intent data, deliverability, SPF/DKIM/DMARC for sending, "out week", or wants drafts staged for people who haven't found the product yet. Boundaries: on-site pages and indexing are `seo`; third-party listings, directories and mentions are `geo`; anything an agent calls is `aao`; what happens after someone arrives is `cro`; anything one user makes for another person is `plg`; existing users coming back are `ret`.
---

# Out

`seo` gets a product found, `geo` gets it named, `aao` gets it used by agents, `cro` converts who arrives, `plg` lets users bring users, `ret` brings them back. `out` reaches organizations that didn't ask, on purpose, and only when the timing is real and we have already done something useful for them.

One signal is not enough. A hiring post alone, a slow site alone, a public inspection alone: each is noise. An account becomes a play only with at least two independent signals (different sources) inside the window, at least one of them about the account itself and not just its market, and a proof we can build for that account. The skill writes why every account passed or didn't, so a run with nothing to send says so and lists what it checked.

The skill stays lean: signal rules, scoring, the channel layer, verdicts and the ledger. Anything product-specific (a scraper, a nightly watcher, a proof generator) is built only for an approved play, as one isolated module in the product's repo, so killing the play is one delete PR.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, shared with `seo` (owns `site`), `geo` (`items`), `aao` (`agent`), `cro` (`conversion`), `plg` (`plg`), `ret` (`ret`) and `mon` (`mon`). `out` owns the `out` block and tags its openings `"skill": "out"`. It reads the other blocks and never writes them.
- Runs, all in `$OPS_HOME/presence/<id>/`: `out-readiness-<date>.json`, `out-evidence-<date>.json`, `out-accounts-<date>.json`, `out-proofcheck-<date>.json`, `out-verdict-<date>.json`, `out-replies-<date>.json` (saved from the mailbox connector), `out-inbox-<date>.md`. A second run that day gets `-2`.
- State files, same folder: `out-suppression.json` (one list per product), `out-stack.json` (stack snapshots), `out-directory.json` (directory snapshots).
- Kits: `$OPS_HOME/presence/<id>/kits/out-<date>-<account>.md`, with the finished work next to it (for example `…-brief.html`).
- Optional config: `$OPS_HOME/presence/<id>/config/activations.json`, a `{ "<account key>": count }` aggregate the product exports, when `out.sources.activations.path` isn't set.
- How-to, signal types per product type, what finished work means per type, deliverability and the law, with dated sources: [references/playbook.md](references/playbook.md).
- Product list, owners and checkouts (`path`): `$OPS_HOME/projects.json`. Facts: `$OPS_HOME/facts/<id>.json`.

## Scripts

Node 20+ (22+ to drive system Chrome directly), no install. Run them from this skill's directory; they import the repo's shared `lib/`. Each reads the ledger and writes a dated run file. Only `score.mjs --save`, `verdict.mjs --save` and the run itself write the ledger, and only the `out` block (`lib/ops.mjs` `writeBlock` refuses if any other key would change, or if the file changed while it worked).

```bash
node "${CLAUDE_SKILL_DIR}/scripts/readiness.mjs" <id> [--rules-only]   # product rules, type policy, DNS auth, the law, sources
node "${CLAUDE_SKILL_DIR}/scripts/scout.mjs" <id> [--only=a,b] [--limit=40]
node "${CLAUDE_SKILL_DIR}/scripts/score.mjs" <id> [--save]             # resolve, fade, score, explain, hunt
node "${CLAUDE_SKILL_DIR}/scripts/proofcheck.mjs" <id> <url>...        # cold browser, desktop and phone
node "${CLAUDE_SKILL_DIR}/scripts/draft.mjs" <id> --copy=<file.json>   # enforces the rules, stages kits + inbox lines
node "${CLAUDE_SKILL_DIR}/scripts/verdict.mjs" <id> [--logs=<file>] [--save]
```

A script with nothing to work on says so in one line and exits cleanly: "not configured" (no `out` block, no evidence yet), `n/a` (the product's rules forbid outbound), or a network error.

Scouts, configured per product in `out.scouts.<name>` (warm ones always run; a cold one runs when `enabled: true`):

| Scout | Signal type | Scope | Source and config |
|---|---|---|---|
| `warm-seo` | `searched-us` | account | seo's latest `$OPS_HOME/reports/<date>/week.json`: queries naming a tracked organization |
| `warm-aao` | `agent-usage` | account | `agent-usage-<date>.json` aggregated by client organization (never a person), when aao saves one |
| `warm-cro-plg` | `uses-us`, `shares-us` | account | cro `funnel-*.json` and plg `plg-counts-*.json`, when they carry an `organizations` aggregate |
| `page-seed` | seeds only | | a public list of organizations (a partner or member directory): `url`, `detail_pattern`, `skip_hosts`, `kind`, `tier_pattern`, `max` |
| `directory-seed` | seeds only | | the product's own directory pages of organizations it already lists: `pages: [{ url, markets }]`, `link_pattern`, `key_prefix`, `key_pattern` and `name_pattern` (one capture each on the URL; default the whole URL and its last segment), `kind` |
| `hn-hiring` | `hiring` | account | HN "Who is hiring?" via the public Algolia API, header line only: `queries`, `must` |
| `careers` | `hiring` | account | the organization's own careers page, role title only: `role_pattern`, `paths` |
| `portfolio` | `client-site-failing` | account | sites an agency lists on its own work page, checked live: `paths`, `per_agency`, `kind` |
| `site-health` | `site-failing` | account | seo-style live checks: status, speed, title, description, noindex, robots groups, sitemap, preview-host canonical: `slow_ms`, `min_score` |
| `stack` | `stack-change` | account | headers and HTML against the last snapshot |
| `open-data` | your `type` | account | a public record about an organization (an inspection, permit, license or filing) from an open-data JSON endpoint (Socrata SoQL or similar): `url`, `where` (with `{since}`), `select`, `date_field`, `key_field`, `name_field`, `market_field`, `market_prefix`, `quote` (a template like `{code} {description}`), `type`, `source`, `kind`, `days` |
| `open-data-owner` | your `type` | account | public records about places (buildings, lots, sites) rolled up to the company that runs them through a registration dataset, corporation names only: `url`, `where` (with `{since}`), `date_field`, `place_field`, `join_field`, `area_field`, `min_places`, `owners` (`url`, `key_field`, `name_field`, `where`, `org_pattern`), optional `recheck` (a filter on the same records for a certified fix found false on re-inspection) and `corroborate` (a second agency's records on the same places, its own source), `type`, `source`, `kind` |
| `open-data-market` | your `type` | market | records per area in the last `days` against the same days of the two years before and the whole set: `url`, `where`, `date_field`, `group_field`, `address_field`, `per_address_cap`, `min_count`, `min_ratio`, `market_prefix`, `type`, `source` |
| `page-metric` | your `type` | market | a percentage change a page prints (the product's own index pages, a public report): `pages: [{ url, markets }]`, `pattern` (one capture: the signed percent), `min_change`, `type` |
| `directory` | `new-listing` (or `type`) | account | new pages in a directory sitemap since the last snapshot: `sitemap`, `pattern`, `key_prefix`, `key_pattern`, `name_pattern`, `kind` |
| `hn-rivals` | `rival-complaint` | market | HN mentions of the ledger's competitors with complaint words: `rivals`, `complaint`, `days` |

A new scout is one function in `scout.mjs` plus a line in its `ORDER`. It returns `{ status, checked, counts, note }` and calls `ev()` with a URL, a short quote and the date the thing happened. Quotes pass through `scrub()` (emails, phones, handles), and a scout quotes only what describes the organization: a role title, not the page around it.

## Ledger block

```json
"out": {
  "status": "active | partners-only | n/a",
  "reason": "only when n/a",
  "accounts": "what an account is for this product",
  "rules": { "status": "allowed | allowed-with-owner-yes | no-rules-file | n/a", "file": "", "quote": "" },
  "sender": { "name": "", "postal_address": null, "opt_out": "Not useful? Reply \"no\" and I won't write again." },
  "sending": { "domain": null, "dkim_selector": null, "product_dkim_selector": null, "note": "" },
  "scouts": { "<scout>": { "enabled": true } },
  "scoring": { "window_days": 30, "half_life_days": 14, "min_signals": 2, "min_account_scoped": 1, "max_open": 15, "max_plays": 3, "max_drafts": 3 },
  "fit": { "default": 1, "rules": [ { "field": "stack", "match": "wordpress", "times": 0.4, "note": "" } ] },
  "proof": { "check_url": "", "kinds": { "<account kind or *>": { "requires": ["domain" | "page" | "signal:<type>"], "what": "", "effort_hours": 0.5 } } },
  "sources": { "proof_opens": { "source": "<a request-log source in the ledger's sources> | null", "why": "", "fix": "" }, "replies": { "kind": "mailbox", "status": "ok | unapproved" }, "activations": { "kind": "file | missing", "path": "" } },
  "channels": { "email": { "status": "reachable-unapproved | approved" }, "linkedin": { "status": "draft-only" } },
  "breakers": { "complaint_target": 0.001, "complaint_stop": 0.003, "bounce_stop": 0.02, "daily_cap": 20 },
  "min_sample": { "sends": 100, "replies": 10, "per_combo_sends": 30 },
  "eu_policy": null,
  "items": { "<item>": { "status": "todo", "date": null, "note": "" } },
  "plays": [ { "id": "", "combo": "a+b", "status": "open | approved | sent | killed | below-threshold", "targets": [ { "key": "", "name": "", "rank": 0, "signals": [], "draft": "kit-ready", "kit": "", "sent": null, "channel": "", "proof_path": null } ],
    "proof": "", "pipeline": { "status": "plan-only | built", "repo": "", "plan": "", "paths_to_delete_if_killed": [] },
    "bet": { "metric": "positive_replies", "min_count": 1, "source": "replies", "before": 0, "kill_date": "", "verdict": "pending" } } ],
  "dropped": [ { "key": "", "date": "", "reason": "", "evidence": ["<evidence ids>"] } ],
  "hunt": { "date": "", "open": 0, "new": 0, "faded": 0, "note": "" },
  "learning": { "combos": { "a+b": { "sends": 0, "replies": 0, "positive": 0, "reply_rate": "n/a below 30 sends" } }, "preceded_replies": {} },
  "updated": ""
}
```

Item status is `todo`, `kit-ready`, `waiting-owner`, `held`, `done` (checked live, with the run file) or `n/a` (with a reason). Accounts are organizations. No file holds a person's name, email, phone, handle or IP.

## Checklist by type

Set by the ledger's `type`. How to do each one is in the playbook.

| Item | software | local | content | listings | consumer-app |
|---|---|---|---|---|---|
| `rules-check`: the repo's AGENTS.md doesn't forbid it | ✓ | ✓ | ✓ | ✓ | ✓ |
| `sending-domain`: separate domain or subdomain, SPF -all/~all, DKIM, DMARC, MX | ✓ | ✓ | partners | ✓ | partners |
| `postal-address` and `suppression-list` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `proof-surface`: zero-auth finished work, cold-browser checked | fix or claimable workspace | pre-filled listing or local brief | a correction or data the outlet can use | their supply pre-listed | partner page pre-filled |
| `opens-source`, `replies-source`, `activations-source` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `scouts`: at least one account-scoped and one other source | ✓ | ✓ | ✓ | ✓ | ✓ |
| `first-plays` | ✓ | ✓ | partners only | ✓ | partners and buying organizations only |

What an account is: software, a company whose team does the job the product does. Local, a nearby business or organization that refers, partners or buys for its premises, never a resident. Content, a publication, newsletter, community organizer or source; readers are `n/a`. Listings, an organization that supplies listings (employer, venue, seller) or sponsors them; seekers are `n/a`. Consumer-app, a partner, reseller, creator's business or an organization buying for a site; outbound to consumers is `n/a`.

A product's own rules win over the table. A repo whose AGENTS.md says its agents never hunt leads, or never name other organizations, is `n/a`, and no scout runs for it.

## Channels

Go native to where the signal happened: a public inspection gets a letter, a hiring post gets the company's contact page, a GitHub issue gets a comment or a PR, a public complaint gets a reply. Email is one channel, not the default. Every channel is draft-only; a person sends.

| Channel | The agent may | A person does | Rule to respect |
|---|---|---|---|
| `email` | write the draft; once the owner approves, put it in the owner's mailbox drafts through the mailbox connector and read replies | reads and sends it | CAN-SPAM: postal address, opt-out honored; Gmail/Yahoo sender rules |
| `letter` | write the letter and print-ready finished work | prints, signs, mails | name the sender, give a way to say no |
| `visit` | write a 30-second opener, print the brief | walks in, asks for the owner or manager | no-solicitation signs |
| `contact-form` | write the message and the form URL | pastes and submits | CAN-SPAM applies to commercial form mail |
| `github-issue`, `github-pr` | write the comment, or prepare a branch and PR text | posts it, or opens the PR on someone else's repo | the repo's CONTRIBUTING; a real fix, not a pitch |
| `x-reply`, `hn-reply`, `community` | write the reply and the thread URL | posts it, maker disclosed | each site's rules; HN hiring threads are not for pitches |
| `linkedin` | write the message and the company page URL | pastes and sends | User Agreement 8.2 bans bots and automated messaging |
| enrichment (people-data vendors) | nothing unless the owner turns it on | | off by default: they sell personal data about named employees |

Contacts come from public business sources, in this order: the organization's contact page or form, a role address on its own site (`info@`, `hello@`, `office@`), its business postal address, a public thread it started. `draft.mjs` rejects anything that looks like a person's mailbox. The suppression list is checked before any draft on any channel.

The mailbox connector (whatever connects the owner's mailbox to the agent: it needs tools to create a draft, search threads and read a thread), once the owner approves its first live use:
1. Drafts: for each kit with status ready, create a draft with the role address, subject and body. Record the draft id in the play target. Never call a send tool.
2. Replies: search the inbox for the last 30 days and the subjects of sent plays. For each thread, read its metadata first, then the shortest form that carries the snippet. Write `out-replies-<date>.json` as `{ replies: [ { thread_id, play_id, target_key, from_local, from_domain, subject, snippet (first 200 chars), auto_submitted, class, date } ] }`, with `from_local` kept only when it is `mailer-daemon` or `postmaster`. `verdict.mjs` reclassifies bounces, auto-replies, complaints and opt-outs by rule; the agent classifies the rest (`positive`, `not-now`, `negative`).
3. Same day: every opt-out and bounce goes into `out-suppression.json`; a "not now" goes in with `until` 90 days out.

At volume, cold mail moves off the owner's mailbox to a separate, warmed domain on a cold-email platform. Transactional providers (Resend, Postmark and the like) forbid cold outreach in their terms; see the playbook.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger `out` block, run files, scouts, scoring, kits, finished work in kits | the agent's | the agent's |
| Putting drafts in the owner's mailbox, reading replies | the owner's first approval, then the agent's | the owner's |
| Sending, posting, submitting a form, opening a PR on someone else's repo, a public reply, mailing a letter | a person's, always | a person's |
| Building a play's pipeline module in a product repo (a new surface) | the owner's, with the plan in the play | the owner's |
| Delete PR for a killed play's pipeline | the agent's | a PR for the owner |
| DNS, a sending domain, a cold-email platform account, paid enrichment | the owner's | the owner's |

Keys and tokens are read by env var name from the environment or `$OPS_HOME/.env` and never printed, logged or written to a run file.

## The run

Done: every product in scope has a fresh readiness file, an evidence file from every enabled scout, and an accounts file that says why each account passed or didn't (or "none found" with the sources checked). The `out` block holds the open plays, each with at most 15 targets and a pipeline plan, the dropped accounts with reasons, and the learning. At most 3 drafts per product sit in `kits/` as finished drafts with their receipts and a cold-checked proof URL, and one inbox section lists exactly what waits on a person. Nothing was sent.

1. Rules. `readiness.mjs <id> --rules-only` for every product. `n/a` means stop for that product: write `out.status: "n/a"` with the quotes and run nothing else.
2. Readiness. `readiness.mjs <id>`. Fix what the agent can (the suppression file, config); list the rest (sending domain, DNS, postal address, sources) as decisions.
3. Hunt. `scout.mjs <id>`, then `score.mjs <id>`. Read the accounts file, not just the summary: open three receipts by hand and confirm each says what the quote says. A scout that misfires gets fixed before anything is drafted, and its bad evidence file is deleted.
4. Openings, every run: accounts that crossed the threshold since the last run, accounts that faded (dropped with a reason), warm signals the other skills surfaced, and new signal types (what preceded the replies that happened, in `learning.preceded_replies`; monthly, new public sources per product type from the playbook's list). Rank by stacked strength x fit / effort, keep the top 15 targets open in each signal combination for up to 3 combinations (each combination is its own play, so one can't crowd out the others), drop the rest with a reason, and never re-propose a dropped account until it gets a new signal about itself. An opening for another skill goes to `opportunities` with that skill's tag.
5. Save. `score.mjs <id> --save`. For each open play, write its pipeline plan (one folder, one entry point, robots.txt and terms noted, `paths_to_delete_if_killed`). Don't build it.
6. Proof. Make the finished work for the top targets (at most 3 per product), then `proofcheck.mjs <id> <proof urls>`. A proof that fails cold isn't used.
7. Draft. Write the copy (under 100 words, proof first, opt-out last, the channel native to the signal) into a copy file and run `draft.mjs <id> --copy=<file>`. It rejects or blocks what breaks a rule.
8. Judge. `verdict.mjs <id> --save`. A tripped breaker stops the play now. At its kill date, a play that isn't `kept` is listed for KILL with its delete-PR paths.
9. Inbox. Write `## Outbound (out)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going; otherwise `$OPS_HOME/reports/<date>/OUT.md`. Parts: decisions (`- [ ]`, cheapest first, with minutes), staged (play, targets, kits, what blocks them), movement (this run's counts against the last), not measured (each `missing` source with its fix).
10. If `OPS_HOME` is a git repo, commit `presence/` by path, unless the owner said not to.

## Judging what worked

- A play is a bet on one signal combination. Its metric is positive replies, its source is the replies file, and its exposures are sends a person made.
- Below 100 sends or 10 replies the verdict is `inconclusive` (the family's minimum sample). Batches are 5 to 15, so a combination needs several batches before it can be called. Reply rates per combination appear only past 30 sends.
- Breakers don't wait for a sample: bounces at 2% or more, or any spam complaint below 1,000 sends, stop the play at once.
- Opens are proof-page loads from the product's own request logs, aggregate per path, crawlers and our own checks dropped. No tracking links, no pixels.
- Compare combinations with each other over the same weeks, not with industry reply rates.
- A killed play's pipeline goes in one delete PR, listed by `verdict.mjs`.

## Gotchas

Each carries the month it was learned, so a later run can check whether it still holds.

- The rules check decides first (2026-12). One product's AGENTS.md said its agents never hunt leads and never name other organizations, so it is `n/a` and no scout runs. Another's put outreach behind the owner's yes, so it is `allowed-with-owner-yes`: drafts are fine, sending is the owner's.
- A partner list is not a buyer list (2026-12). A run seeded agencies from a platform's partner directory, found a handful hiring and one with a failing site, and no agency with two signals. Partner-list agencies were bigger than the product's buyers. The warm source that would have mattered (which organizations already use the product's free tool) wasn't readable yet. Build the warm source before scouting cold.
- Careers pages carry names (2026-12). The careers scout first quoted the text around a role, which included team members' names. Quotes are now the role title only. Read every new scout's quotes for people before trusting it.
- Portfolio links are not client sites (2026-12). The portfolio scout first read `<link>` and `<script>` hosts (fonts, analytics, chat widgets) as client sites, and called 404s on job-board subdomains broken client sites. Every first hit was false. It now reads `<a>` links to root domains only, and counts only failures a person would call broken.
- Parse robots.txt by groups (2026-12). A regex called a site "blocks every crawler" because a later group for one bot had `Disallow: /`. RFC 9309 groups fix it.
- One quiet year makes everything look like a rise (2026-12). An open-data complaint count was far lower last year than the years around it, so against last year alone half the areas looked like they were rising. `open-data-market` now compares each area with the average of the two prior years and with the whole set over the same dates.
- One filer can make a neighborhood (2026-12). In one area a single address filed almost half of a month's complaints. Each address now counts at most `per_address_cap` times.
- Read the code list (2026-12). A record code whose name sounded right wasn't evidence of the thing the product detects. Read each code's definition in the dataset's data dictionary before it goes in the `where`.
- The privacy scrubber read ISO dates as phone numbers (2026-12). Phone matching is the 3-3-4 pattern only.
- Some accounts have no website (2026-12). The best-ranked local businesses had no site or public email, only third-party listings. The signal was a physical inspection, so the channel is a letter to the business address with a printed brief.
- Drafts block on the postal address (2026-12). Every draft was blocked because no sender postal address was set, and the only public addresses were on the products' main domains, which cold mail must never use. Set `out.sender.postal_address` and a sending domain before the first play.
- Opens need a log you can read (2026-12). Proof-page opens had no readable source on two hosting setups (a platform with no log drain, a shared host whose raw access logs stay on the server). Until one exists, a play is judged on replies only. Point `out.sources.proof_opens.source` at a request-log source, or pass `--logs`.
