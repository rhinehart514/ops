# Out playbook

How to do each `out` checklist item, with evidence and dates. Add what replies and activations prove, with the run file and the date. Last checked: 2026-12-08. Re-check any source older than 90 days before it drives a decision.

Examples use the fictional Shelfwise (`shelfwise.example`), inventory software for independent bookstores.

## Signals by product type

A signal is something that happened, with a date, a URL and a quote. Two from different sources inside 30 days, at least one about the account itself, make a play. Market signals (an area, a city, a rival) only count alongside an account signal.

| Type | Account signals (about the organization) | Market signals | Warm signals from the family |
|---|---|---|---|
| `software` | hiring for the job the product does (their careers page, HN "Who is hiring?"); their own site failing seo's live checks; a site they built for a client broken; a stack change | a public complaint about a rival (HN, Reddit, X); a rival's price change | seo: queries naming the organization; aao: agent calls by client organization; cro and plg: organizations whose people keep using or sharing |
| `local` | an inspection or permit filing; a new location or license; a bad review streak; a listing with wrong hours | complaints rising in the area (a city's open-data service requests); a seasonal spike | seo: local queries naming the business |
| `content` | a source citing stale data; an outlet asking a question with no good answer | a topic spiking in search | geo: outlets the engines cite instead of us |
| `listings` | new supply that isn't listed yet (a new employer, venue or seller); a source that stopped publishing | demand queries with no listing | seo: queries with no listing |
| `consumer-app` | partners only: a company in the partner category newly licensed, hiring or failing its own site; a buying organization with a public problem record | a community asking for the use case; a rival's store reviews turning | plg: organizations sharing the product |

Shelfwise example: a bookstore that posts an "inventory manager" role on its own careers page (`careers`, account) and moved its site from one platform to another this month (`stack`, account) is a play; the proof is its reorder sheet already built from its public catalog.

New signal types come from two places. `verdict.mjs` writes `learning.preceded_replies`: the signal types behind the replies that happened. And once a month, look for new public sources per type: open-data portals (Socrata, CKAN), state licensing lists, permit feeds, public job APIs (Greenhouse and Lever boards by company slug, HN Algolia), GitHub issues in the category. Add a source only when it has a stable URL, dates, and terms that allow reuse.

Notes on sources, checked 2026-12-08:
- HN Algolia API, `hn.algolia.com/api/v1`. No key. The monthly "Who is hiring?" story is posted by the `whoishiring` account; find it with `search_by_date?tags=story,author_whoishiring`.
- Socrata open-data portals (many cities and states) take SoQL: `$where`, `$select`, `$group`, `$order`, `$limit`. No key, but without an app token they throttle, and aggregate queries sometimes return "Service unavailable" once and succeed on retry (the scouts retry once). Most portals' terms allow free reuse with a citation and no implied endorsement; read the portal's own terms first.
- A product's own public pages (an index page per city, a sitemap of organization pages) are fine to read: they are ours.

## What finished work means, per type

The proof is made for that one account before anyone reaches out. A generic audit or a link to the home page doesn't count. It has to load cold (no sign-in, no JS errors, desktop and phone), and it has to be something they can use even if they never reply.

| Type | Finished work |
|---|---|
| `software` | The fix itself: a patch or PR text for the broken page, a pre-built PR on a public repo they own, or a workspace already loaded with their data and the fixes waiting for one click. |
| `local` | A brief built from their own public record (inspection, permits, complaints around them) and what to do next, printable, or a pre-filled listing they claim in one click. |
| `content` | The correction with sources, or the data table the outlet can drop into a story, with the method. |
| `listings` | Their supply already listed (their jobs, events or units pulled from their own public pages) with a one-click claim. |
| `consumer-app` | For a partner, their page in our directory already filled from public data; for a buying organization, the brief above. |

## rules-check

`readiness.mjs --rules-only` reads the repo's AGENTS.md and CLAUDE.md (the checkout is `path` in `projects.json`; it reads `origin/main` when there is one). It matches phrases that forbid lead hunting, naming other organizations, outreach or cold email, and quotes the line. When it hits, the product is `n/a` and nothing else runs. A line that only puts outreach behind the owner's yes is `allowed-with-owner-yes`: drafts are fine, sending is the owner's. With no checkout, the status is `unknown`: read the rules by hand.

## sending-domain

Cold mail never goes from the product's main domain: a burned main domain takes the product's own mail (sign-in links, receipts) down with it. Use a separate domain or a subdomain (`hello.shelfwise-mail.example`), warmed before volume.

What `readiness.mjs` checks on the sending domain, and why:
- SPF: exactly one `v=spf1` record (two is a PermError, RFC 7208 3.2), ending `-all` or `~all` (`+all` and `?all` let anyone send), with at most 10 DNS lookups across includes (RFC 7208 4.6.4). A record merely existing is not a pass.
- DKIM: a key at `<selector>._domainkey.<domain>`. The selector comes from `out.sending.dkim_selector`, or from the `s=` tag of the DKIM-Signature header on a message sent from that domain. With no selector, DKIM is "unknown", never "pass".
- DMARC: a `_dmarc` record with a `p=` policy. `none` is enough to start; `rua=` reports show failures.
- MX: replies and bounces need somewhere to land.

Sender rules, with sources:
- Google, Email sender guidelines and FAQ (support.google.com/a/answer/81126 and /14229414, checked 2026-12-08): all senders need SPF or DKIM; bulk senders (about 5,000+ messages a day to Gmail) need SPF, DKIM and DMARC. Keep the user-reported spam rate under 0.1% and never let it reach 0.3%.
- Yahoo, Sender best practices and FAQ (senders.yahooinc.com/best-practices, /faqs, checked 2026-12-08): spam rate under 0.3%; one-click unsubscribe (RFC 8058 List-Unsubscribe-Post) for bulk marketing mail; honor unsubscribes within 2 days.
- Microsoft Outlook high-volume senders (techcommunity.microsoft.com, Exchange blog post 4399730, April 2025, checked 2026-12-08): domains sending over 5,000 a day need SPF, DKIM and DMARC at least `p=none` aligned, enforced from May 5, 2025.
- Amazon SES reputation metrics (docs.aws.amazon.com/ses/latest/dg/reputationdashboardmessages.html, checked 2026-12-08): accounts go under review at a 5% bounce rate and may be paused at 10%; complaint rates are expected below 0.1%, pause risk at 0.5%. `out` stops a play far below that: at 2% bounces, and at any spam complaint below 1,000 sends, because a one-to-one sender's few complaints already carry a high rate.

At volume: move cold mail to a separate warmed domain on a cold-email platform. Transactional providers forbid it. Resend's Acceptable Use Policy (resend.com/legal/acceptable-use, checked 2026-12-08) bans unsolicited mail and names cold outreach, purchased lists and scraped contacts. Postmark's terms are reported to require permission-based lists (secondary sources only on 2026-12-08); read postmarkapp.com's own terms before relying on it.

## postal-address and suppression-list

CAN-SPAM (FTC, CAN-SPAM Act: A Compliance Guide for Business, ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business, checked 2026-12-08) applies to commercial email, including B2B:
- a valid physical postal address in every message: a street address, a registered USPS PO box, or a registered private mailbox
- a clear way to opt out that costs nothing and needs no more than a reply or one web page; honored within 10 business days (an older copy of the guide states the 10 days; read the current page before relying on it)
- honest From, subject and sender identity; penalties up to $53,088 per message (current FTC figure)

`out` honors an opt-out the same day it is read, well inside Gmail's and Yahoo's 2 days. One suppression list per product (`out-suppression.json`): organization domains, role addresses and account keys only, with a reason (`opt-out`, `bounce`, `complaint`, `not-now` with `until`). It is checked before any draft on any channel, not only email.

EU and UK: default to skipping them. In the UK, PECR's email rule doesn't cover corporate subscribers (limited companies, LLPs) but does cover sole traders and partnerships, and UK GDPR still needs a lawful basis, usually legitimate interests, with a written balancing test and a do-not-contact list (ICO, Business-to-business marketing, ico.org.uk, checked 2026-12-08). In Germany, UWG section 7 requires prior consent for advertising email even B2B (certified-senders.org, eco's email directive, checked 2026-12-08). The CJEU has treated ePrivacy Article 13 as the controlling rule for marketing email (Taylor Wessing, November 2025). Before any EU or UK account, write a legitimate-interest assessment for the product and set `out.eu_policy`; for Germany, don't.

## proof-surface

Build the finished work first, then `proofcheck.mjs <id> <url>`: it loads each URL in the family's cold browser (system Chrome with a throwaway profile, or Playwright through npx as the stated fallback) on desktop (1440x900) and an emulated phone, and fails it on a non-200, a sign-in wall, JavaScript errors, or an almost empty page. `draft.mjs` blocks any draft whose proof URL didn't pass both devices that day.

A free tool on the product's site is not a proof on its own: it is a tool, not finished work for one account. A local file to print (a brief) is a proof for a letter; hosting it is the play's pipeline plan.

## opens-source

Never a tracking link or pixel in cold mail. Count loads of the proof page from the product's own request logs, aggregate per path, with crawlers, link previewers and our own checks dropped. `verdict.mjs` reads an Apache or nginx combined log (`--logs=<file>`) or a request-log source from the ledger's `sources` (`out.sources.proof_opens.source`, through `lib/sources.mjs`).

Fixes when there is no readable log: a log drain from the hosting platform into a bucket you can read, a scheduled copy of the server's raw access log into `$OPS_HOME/presence/<id>/logs/`, or a server-side aggregate count per proof path.

## replies-source and activations-source

Replies come from the mailbox connector (SKILL.md, Channels), saved as thread metadata and reclassified by rule in `verdict.mjs`. Activations come only from a script-readable aggregate by organization (Shelfwise: a daily count of new stores by email domain, exported as `{ "<account key>": count }`). A play with no activations source is judged on replies alone, and the inbox says so.

## first-plays

Batches of 5 to 15 targets per play until a combination proves traction; at most 3 finished drafts per product per run. Copy under 100 words: the finished work first, one sentence on why now (the signals, in plain words), one on what the product does about it, the opt-out last. Address a role ("the owner or manager"), never a scraped person.

Shelfwise example copy (letter): "I built your store a reorder sheet from your public catalog: the 12 titles most likely to sell out before the holidays are on the enclosed page. I noticed you're hiring an inventory manager and just moved your site. Shelfwise keeps that sheet current every night. Not useful? Reply "no" and I won't write again."
