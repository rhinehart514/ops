---
name: geo
description: Off-site AI visibility (GEO/AEO) and agent search runner for your products. Gets each product named by ChatGPT, Claude, Perplexity and Google AI, and picked by agents sent to find a product for someone. It works through a fixed checklist (review sites, Wikidata, Claude and ChatGPT directories, Show HN, public repo, roundups, awesome lists, YouTube, Reddit, branded search), then hunts for new openings in what the engines cite. Keeps a ledger per product so each run picks up where the last stopped. Scores agent search out of 100: fresh Claude Code and Codex agents get real jobs and must pick a product, benchmarked against whoever they pick instead. Also scores App Store and Google Play listings out of 100 against the apps that rank for the same searches. Use when the owner asks to get a product recommended or cited by AI, about GEO, AEO, AI presence, directories, listings, Wikidata, "submit to the Claude/ChatGPT directory", "why doesn't ChatGPT mention us", "geo week", about agent search, "would an agent pick us", ASO, app store ranking, an App Store or Google Play listing, app title, subtitle, keywords, screenshots or ratings, or wants more off-site openings. On-site pages, tags, schema and Search Console belong to the `seo` skill.
---

# GEO

Engines name brands from what the rest of the web says about them: mentions, review sites, lists, Reddit, YouTube, GitHub, Wikidata and their own app directories. One study put third-party pages at about 85% of what drives a mention. This skill builds that footprint for each product, one checklist item at a time. When the checklist is done, it finds new openings from what the engines actually cite.

Agents are the next shelf. A person tells an agent "find me something that does X", and the agent searches, reads a few pages and picks. It picks from the same footprint the answer engines read, so `geo` also measures that: `agents.mjs` sends fresh Claude Code and Codex agents the product's real jobs and scores how often they pick it, against whoever they pick instead. Method and benchmarks: [references/agent-search.md](references/agent-search.md). Whether the agent can then use the product's MCP server is `aao`'s.

App stores are the same job on another shelf. When a product ships an iOS or Android app, the App Store and Google Play decide whether it's named for "an app that does X", and assistants answering that question cite store pages. So `geo` also scores each store listing (ASO) and benchmarks it against the apps that rank for the same searches. Rubric, benchmarks and the ledger's `apps` block: [references/aso.md](references/aso.md).

`seo` owns everything on our own domains (answer pages, comparisons, freshness, schema, crawl). When an opening here needs an on-site page, hand it to `seo` as a move. Don't build it here.

## Files

Everything lives under `OPS_HOME` (env var, default `~/.ops`). Schemas are in the repo's `docs/ledger.md`.

- Ledger: `$OPS_HOME/presence/<id>.json`, one per product, shared with `seo`, `aao`, `cro`, `plg`, `ret`, `mon` and `out`. `geo` owns `items`; `seo` owns `site`; `aao` owns `agent` (whether agents can actually use the product's MCP server); `cro` owns `conversion` (whether visitors finish the core jobs once they land); `plg`, `ret`, `mon` and `out` each own the block with their name; all write `opportunities`, tagged with their own skill name (`"skill": "geo"` for this one). This is the memory between runs. Shape is below.
- Studying rivals: the `seo` skill's `references/forensics.md` (sitemaps, Wayback, repos, what bots get, footprint).
- Panel and footprint runs: `$OPS_HOME/presence/<id>/panel-<date>.json`, `$OPS_HOME/presence/<id>/footprint-<date>.json`.
- Facts: `$OPS_HOME/facts/<id>.json` (shared with `seo`). Every listing copies its facts from here. An unconfirmed fact (`"confirmed": false`) can be drafted into a kit but not submitted.
- Product list and owners: `$OPS_HOME/projects.json`. Only `kind: product`.
- How-to for every item, with sources and dates: [references/playbook.md](references/playbook.md).
- Agent search runs: `$OPS_HOME/presence/<id>/agents-<date>.json`. Method, score and benchmarks: [references/agent-search.md](references/agent-search.md).
- ASO runs: `$OPS_HOME/presence/<id>/aso-<date>.json`. The score rubric and the benchmarks are in [references/aso.md](references/aso.md).

Scripts (Node 20+, no install):

```bash
node "${CLAUDE_SKILL_DIR}/scripts/panel.mjs" <id> [--runs=1] [--model=gemini-3.8-flash]   # asks Gemini with Google Search: named? who's named instead? which pages cited?
node "${CLAUDE_SKILL_DIR}/scripts/footprint.mjs" <id>                                     # Wikidata, Hacker News, GitHub, directory pages, robots.txt: what exists right now
node "${CLAUDE_SKILL_DIR}/scripts/agents.mjs" <id> [--runs=2] [--agents=claude,codex]   # fresh agents get the ledger's agent_jobs and must pick one: picked, shortlisted, who instead, pages read
node "${CLAUDE_SKILL_DIR}/scripts/aso.mjs" <id>                                           # App Store and Google Play listings scored out of 100, with peer benchmarks
node "${CLAUDE_SKILL_DIR}/scripts/aso.mjs" --ios=<id|url> --android=<package> --keywords="a,b"   # any listing, no ledger (a rival's, or before the app has a ledger)
```

Run them from this skill's directory. Both read the ledger and write their run file. The panel reads `GOOGLE_GENERATIVE_AI_API_KEY` from the environment or from `$OPS_HOME/.env`, and never prints it. The footprint's GitHub checks use the `gh` CLI when it's signed in and are skipped otherwise. `agents.mjs` needs the `claude` and `codex` CLIs signed in; it strips their settings, memories, plugins and MCP servers, so each agent starts cold. `aso.mjs` needs no key: it reads the public store pages and the iTunes Search API.

## Ledger

```json
{
  "id": "shelfwise",
  "type": "software | local | content | listings | consumer-app",
  "brand": ["Shelfwise"],
  "domain": "shelfwise.example",
  "category": "inventory software for independent bookstores",
  "competitors": ["Rival A", "Rival B", "Rival C"],
  "prompts": ["what's the best inventory system for a small bookstore", "..."],
  "agent_jobs": ["I run a small bookstore and keep running out of bestsellers. Find me software that handles reordering and tell me which one to get.", "..."],
  "slugs": { "alternativeto": "", "saashub": "", "g2": "", "producthunt": "" },
  "apps": { "ios": "", "android": "", "country": "us", "keywords": ["habit tracker", "..."], "peers": { "ios": [], "android": [], "count": 5 } },
  "items": { "wikidata": { "status": "todo", "url": null, "date": null, "note": "" } },
  "opportunities": [ { "skill": "geo", "found": "2026-12-08", "source": "panel: 'best X' cites example.com/list", "what": "pitch inclusion", "status": "open | kit-ready | waiting-owner | done | dropped", "url": null } ],
  "updated": "2026-12-08"
}
```

Item status is `todo`, `kit-ready` (everything prepared, waiting on a sign-in or a send), `waiting-owner`, `pending-review` (submitted, not live yet), `done` (only when footprint or a fetch shows it live), or `n/a` (with a reason). Never mark `done` from memory.

## Checklist by type

Set `type` once from the product and facts. The items:

Crawler access, server rendering, Markdown for agents and `llms.txt` are on-site, so they're `seo` items (`robots-named`, `ssr`, `agent-markdown`, `agent-briefing`). A `listings` product (jobs, events, sales, sightings) takes the `local` column.

| Item | software | local | content | consumer-app |
|---|---|---|---|---|
| `wikidata`: item with P31, P856, developer, inception, plus one independent reference | ✓ | ✓ | ✓ | ✓ |
| `review-sites`: G2 (also covers Capterra, GetApp, Software Advice), SaaSHub (verified), AlternativeTo (developer access, listed as an alternative to the leader), Product Hunt | ✓ | | | ✓ (AlternativeTo, Product Hunt) |
| `local-profiles`: Google Business Profile, Apple Business Connect, Bing Places, Yelp, consistent name, address and phone | | ✓ | | |
| `reviews`: 3 or more real reviews on the main profile, about 10 on G2 to enter its category rankings | ✓ | ✓ | | ✓ |
| `mcp-ready`: every tool has `title` plus `readOnlyHint` or `destructiveHint`; OAuth 2.0 if auth; tested in MCP Inspector and as a Claude custom connector | if MCP | | | |
| `claude-directory`: submitted at claude.ai/directory/manage | if MCP | | | |
| `chatgpt-plugins`: app built in Developer Mode, submitted on the OpenAI Platform, published after approval | if MCP | | | |
| `mcp-registry`: official MCP Registry plus `awesome-mcp-servers` PR | if MCP | | | |
| `public-repo`: one useful open piece, README naming the category in the first line | ✓ | | ✓ | |
| `show-hn`: something people can try without signing up | ✓ | | ✓ | ✓ |
| `awesome-lists`: PRs to the category's GitHub lists | ✓ | | ✓ | |
| `roundups`: named in the 3 or more lists or posts the panel shows the engines citing for the category | ✓ | ✓ | ✓ | ✓ |
| `youtube`: a 1–3 minute demo per main comparison or category query, with transcript, chapters, and the product named in title and first line | ✓ | ✓ | ✓ | ✓ |
| `reddit`: genuinely useful answers in threads the panel cites, maker disclosed | ✓ | ✓ | ✓ | ✓ |
| `branded-search`: one free, named public tool, page or report people search for by name | ✓ | ✓ | ✓ | ✓ |
| `press-data`: the product's data report (`seo` item `data-report`) pitched to local and trade press with one quotable headline | | ✓ | ✓ | |
| `installable-artifacts`: starters, templates and a `SKILL.md` people commit into their own repos | ✓ | | | |
| `partner-perks`: listed in perk programs (Stripe Atlas, accelerators, startup programs, newsletter bundles) | ✓ | | | ✓ |
| `affiliate`: a PartnerStack or Rewardful program | ✓ paid | | | ✓ paid |
| `community-listings`: named on the local ecosystem's resource pages (accelerators, universities, chambers, meetups) | | ✓ | ✓ | |
| `linkedin-x-profiles`: company profiles with the same one-line description as everywhere else | ✓ | ✓ | ✓ | ✓ |
| `agent-search`: agent search score 30 or more and at or above the top listed rival on the same runs, product site seen in most runs | ✓ | ✓ | ✓ | ✓ |
| `app-stores`: listing live on each store the product ships to, ASO score 70 or more and at or above the peer median, top 10 for at least one target keyword | if app | if app | if app | ✓ |

Order is cheapest lasting win first: app-stores (for an app, the store is the main shelf), review-sites or local-profiles, wikidata, mcp-ready, claude-directory, chatgpt-plugins, then the rest. Wikidata goes after the first independent listing exists, so it has a reference to cite.

## Trust

| Action | `owner: self` | `owner: other` |
|---|---|---|
| Ledger, panel, footprint, research | the agent's | the agent's |
| Code in the product's repo (robots.txt, SSR, MCP annotations, an open-sourced piece) | the agent's, shipped through the repo's own release rule | PR for the owner |
| Kits: every field of a listing written out, assets gathered, the exact URL to submit at | the agent's | the agent's, handed to the owner |
| Anything that creates an account, submits under someone's name, posts publicly or emails a person (directories, Wikidata, PRs to other people's repos, Show HN, Reddit, outreach) | the owner's: a `- [ ]` line in the inbox with the kit's path, the URL and the minutes it takes | the owner's |
| Reviews | ask real users only. Never write, buy or incentivize reviews | same |

Reddit and Hacker News punish anything that reads like marketing. Drafts there are a real answer first, with the maker disclosed, and never astroturfed. If a draft only works when nobody knows who wrote it, drop it.

## The run

**Done:** every product with `owner: self` has a ledger. Each one has a fresh panel and footprint run. Every `todo` item that the agent can move has moved to `kit-ready` or `done`. Every new opening is ranked in the ledger. One inbox section lists exactly what waits on the owner. Each part is checkable from the files.

1. **Load.** For each product in scope (the owner asked about one, or all `kind: product` with `owner: self`, plus `owner: other` products as kits for their owners), read the ledger. If there isn't one, create it from `$OPS_HOME/facts/<id>.json` and the live site:
   - `type`, `brand`, `domain`, `category`, 3 competitors.
   - 8–12 prompts across discovery, best-for, alternatives, comparison, trust and price, in the words a buyer would type to an assistant, not in your own category jargon.
   - 3–6 `agent_jobs`: a situation and an outcome, the way a person hands work to an agent, never the product's name.
   - If the product ships an app: the `apps` block, with 3–6 store keywords (what people type into the store search). Include one "best app for …" prompt among the panel prompts.
   - Every checklist item for the type set to `todo` or `n/a` with a reason.
2. **Measure.** Run `footprint.mjs` and `panel.mjs` for each product, `agents.mjs` with `--runs=2`, plus `aso.mjs` when it has an `apps` block, in parallel subagents when there are many. Update item statuses from what footprint shows live (`pending-review` becomes `done` only when it is live).
3. **Work the checklist.** Take the first open items in order, up to 5 per product per run. For each, follow its playbook entry:
   - Agent-doable (crawler access, MCP annotations, open-sourcing a piece, a branded-search page): make the change in the repo and ship it by the trust table. On-site pages go to `seo` as a move.
   - `app-stores`: take the lowest-scoring checks in the ASO run that peers pass, and write the new title, subtitle or short description, keyword field, description opener and screenshot captions into `kits/app-stores.md`, each with its character count against the limit. A metadata change goes live only through App Store Connect or Play Console, so it's the owner's send. Ratings come only from real users, through the in-app review prompt at a moment of success.
   - Needs a sign-in or a send: build the kit at `$OPS_HOME/presence/<id>/kits/<item>.md`. Include every field copied from facts at each length limit, the assets, the exact submission URL, and for outreach the drafted message. Set the item to `kit-ready` and add an inbox line.
   - A kit needs a fact that isn't confirmed: add the question to the inbox instead.
4. **Hunt for openings.** This runs every time, and it is the whole run once the checklist is done:
   - **Panel gaps.** For each prompt where the product wasn't named, read the cited pages and who was named instead. Each cited page becomes one opening by kind:
     - list or roundup: pitch inclusion
     - Reddit thread: answer draft
     - YouTube video: our own video for that query
     - directory: listing
     - competitor's own page: a comparison move for `seo`
     - forum, Q&A, docs or wiki: contribution
   - **Rivals.** Monthly, run the `seo` skill's `references/forensics.md` on the top 2 rivals. Off-site tactics they have and we don't become openings here; on-site ones go in the ledger as `skill: seo` openings.
   - **Agent gaps.** From the agents run: every product picked instead that isn't in `competitors` gets added there. Each domain agents saw in 2 or more runs where we're absent becomes an opening by the same kinds as panel gaps (retailer or marketplace: listing; roundup: pitch inclusion; how-to article: contribution or our own guide for `seo`). A job where agents never saw our site at all is a discoverability gap: hand `seo` the query the agents searched.
   - **Store gaps.** For an app: each target keyword where a peer ranks in the top 10 and we don't, and each check most peers pass and we fail, becomes an opening. A thin category (peer median under 100 ratings) is an opening on its own.
   - **Competitor footprint.** Where the top competitor is listed and we aren't: directories, awesome lists (`gh search code "<competitor domain>" --filename README.md`), integration marketplaces, alternatives pages.
   - **Wrong answers.** Any panel answer that misstates price, features or category becomes a fix at the source page. On-site fixes go to `seo`, off-site ones to an outreach kit.
   - **New surfaces.** If `references/playbook.md` "Last checked" is over 30 days old, search for new AI directories, app or plugin stores, and citation studies. Add what's real to the playbook with source and date, and add matching items to ledgers.
   - Rank openings by how many prompts they touch × how often engines cite that source ÷ minutes to do. Keep the top 5 per product as `open`, mark the rest `dropped` with the reason, and never re-propose a dropped opening.
5. **Inbox.** Write `## Off-site (geo)` into the week's `$OPS_HOME/reports/<date>/INBOX.md` when the `seo` weekly run is going. Otherwise write `$OPS_HOME/reports/<date>/GEO.md` and show it to the owner. It has three parts:
   - Decisions: one `- [ ]` per sign-in or send, as product, action, kit path, URL and minutes. Cheapest first.
   - Shipped: code changes with prod checks.
   - Movement: per product, prompts named this run vs last, the agent search score against the leader on the same runs, new listings live, new openings, and for an app the ASO score per store against the peer median.
6. **Save.** Write every ledger with `updated`. If `OPS_HOME` is a git repo, commit `presence/` and any playbook edits by path.

## Judging what worked

- A product is "named" for a prompt when the panel's answer text contains a brand string. "Cited" means one of the product's own URLs or a page about it appears in the grounding sources. Track both, because being named matters more than being cited.
- One panel run is noisy, since answers change from run to run. Use `--runs=3` before calling any movement, and compare against the last three runs, not one.
- The panel only measures Gemini with Google Search. ChatGPT, Claude and Perplexity share only about 11% of cited domains with each other. Say so in every movement line, and when the owner wants a cross-engine read, check the top 3 prompts by hand in each.
- Listings and mentions take weeks to show up in answers. Don't call an item a failure inside 30 days.
- Agent search: one agent run is a coin flip (in one benchmark a product went from 1 of 4 picks to 0 of 12 on the same day). Compare medians of `--runs=2` or more, and the gap to the leader on the same runs, not one number to the last.
- ASO: the score only moves when the listing changes, its ratings move or it is updated, so compare it after a metadata release, not week by week. Store search positions are approximate and noisy: call a rank change only on the median of three runs. The score never judges what the screenshots say; check the first three by eye and write it in the run's notes.

## Gotchas

- On Dec 8, 2026, a Gemini key on a project without billing answered plain requests but returned 429 "exceeded your current quota" on every Google Search grounded call, on every model. Grounding needs billing on that key's Google Cloud project, which is the owner's call, so put it in the inbox once. Until then, run the panel by hand: put each prompt through your own web search, record the top results in `panel-<date>.json` with `"method": "web-search fallback"`, and use them to hunt for openings only. Search results show where engines are likely to look, not whether an engine named us, so don't report a named rate from them.
- Cloudflare-fronted sites (G2, Capterra, Product Hunt) often return 403 to the footprint script. That reads as "unknown", not "missing". Check by hand in a browser window you open yourself, never the owner's active tab.
- Gemini grounding URIs are redirect links. The script records the `title` (usually the domain) and resolves the redirect to the real URL when it can.
- Wikidata deletes promotional items and items with only self-published references. Wait for one independent source.
- Show HN rejects landing pages and anything you can't try without signing up. A repost needs a significantly different version and a comment linking the old post.
- Publishing to the MCP Registry or the `modelcontextprotocol/servers` repo does not list a server in Claude. Only the directory form does.
- ChatGPT's app directory became the Plugins Directory in July 2026, and third-party guides disagree on the submission fields. Read OpenAI's current submission page before building that kit.
- Don't spend time on `llms.txt` or schema for citations. The evidence says neither moves them (see playbook).
