# Site playbook

The on-site checklist the `seo` run works through. Every item was seen shipping on sites that win in Google and AI answers (forensics on Dec 8, 2026: PostHog, Supabase, Warmbly, Dub, Granola, Gamma, ocity.org, estatesales.org, RentHop, IndyHackers). Each entry names the evidence, so a later run can check whether it still holds. Shipping something doesn't prove it caused the ranking, so register every change as an experiment.

Item keys go in the ledger's `site` block. The "Types" column says which product types get the item: software, local, content, listings (jobs, events, sales, sightings), consumer-app.

| Key | Types | What done looks like |
|---|---|---|
| `ssr` | all | Every money page's main content, FAQs included, is in the HTML response |
| `robots-named` | all | Each AI crawler named with `Allow: /` |
| `real-lastmod` | all | Sitemap `lastmod` comes from real content or data changes |
| `agent-markdown` | software, content, listings | Markdown served to fetching agents, `.md` twins with `noindex` |
| `agent-briefing` | all | `llms.txt` written as a fact sheet with a citation line |
| `agent-readers` | software with MCP or API | Agent-only notes: free tier first, MCP install, report errors via MCP; `/.well-known` discovery file |
| `answer-first` | all | Each money page answers in its first 100 words with the brand and one number |
| `compare-data` | software | A competitor data file renders `/compare` (vs, alternatives, our own "best X for Y") |
| `link-map` | all with 30+ pages | Internal link CSV, and a pass that applies it |
| `entity-pages` | listings, local, software | One page per entity the data already has |
| `rollup-pages` | listings, local | "This weekend" and "near ZIP" pages with a live count and an updated line |
| `archive-pages` | listings | Expired items stay as archive pages |
| `data-report` | listings, local, content | A recurring original-data report with a ranking, a per-capita stat, a headline and a CSV |
| `digest-archive` | listings, local, content | A public, crawlable archive of the newsletter or digest |
| `kb-from-support` | software, consumer-app | Support answers become public KB pages |
| `free-tool` | software, local | A free single-purpose tool page named `<Brand> <thing>` |
| `public-outputs` | products with shareable output | Opt-in public pages with a quality bar and a spam filter |

## ssr

Supabase moved FAQs out of JS into `<details>` because the JS versions were "invisible to search / LLM crawlers" (PR #53270). IndyHackers' JS-only job board barely gets indexed; its Buttondown archive ranks instead.

Check: `curl -s <url> | grep -c "<phrase from the body>"` returns more than 0 for every template.

## robots-named

Warmbly names 16 AI agents (GPTBot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot and others) with `Allow: /`, "named so a default-deny elsewhere never catches them." ocity.org does the same.

## real-lastmod

Supabase built real last-modified dates into its docs sitemap (PR #54329). Granola re-stamped 208 of 373 URLs within seconds of each other, and Dub stamps a third of its URLs with build time. Both are easy to detect, so don't copy them. Take `lastmod` from `git log -1 --format=%cI -- <file>` or the data row's `updated_at`.

## agent-markdown

PostHog's middleware sends Markdown to `ChatGPT-User`, `Claude-User` and `Perplexity-User`: 2.8 KB instead of 1.47 MB (PR #20369). Dub and Supabase answer `Accept: text/markdown` on the same URL. Every page links `<link rel="alternate" type="text/markdown">` and sends a `Link: <…md>; rel="alternate"` header.

Mark the `.md` copies `X-Robots-Tag: noindex`, as Warmbly does ("Readable and citable, but the HTML page stays the one that ranks"). PostHog skips this, and Google now lists four PostHog URLs for the same content.

Build the Markdown from the same modules as the HTML so they can't drift (Warmbly `agentText.ts`). In Next.js that's a roughly 20-line middleware plus a `.md` route.

## agent-briefing

Make `llms.txt` a fact sheet, not a site map. Granola's (10.4 KB) covers founding, team, pricing, "Who this is NOT for", and fair comparisons in the form "X works well for…, Granola works well for…". ocity.org's names its data sources and tells engines exactly how to cite it ("Source: [OCity {Topic}](url)"). Generate it from `$OPS_HOME/facts/<id>.json` plus the competitor file. There's no evidence it moves citations by itself, so give it about an hour and no more.

## agent-readers

PostHog has content only agents see (`Audience.Agents`, #23056) and a "show agents our free tier first" change (#23145). PostHog and Supabase tell the reading agent to report wrong docs through their MCP feedback tool. Supabase serves `/.well-known/ard.json`, listing its MCP server with representative queries. Write the `.md` twin's opening for the agent reading it: what the product does, the free tier, how to install the MCP, and where to report errors.

## answer-first

Warmbly's blog posts open with the answer ("Fifty cold emails per mailbox per day."). One citation analysis found 38% of citations come from a page's first 100 words. Each money page's first paragraph states the answer, the brand and one concrete number. Sections run 100–300 words, stand alone, and repeat the brand instead of saying "it".

## compare-data

- **Data file.** Write one file per product: `competitors.ts` or `.json`, with fields, `betterFor`, a quotable `verdict` paragraph and `checkedOn`. Use Warmbly's rule: "Leave a field out rather than guess: a row with no verified value is not shown." Include "when they're the better choice."
- **Pages it renders.** `/compare/<us>-vs-<them>`, `/alternatives/<them>`, and our own "best X for Y" roundups. PostHog has 66 roundups under `/compare`, Gamma ranks its own "7 best AI presentation makers", and self-published lists hold about 3.6–10% of software citations.
- **Upkeep.** Re-verify monthly by scraping the competitors' pricing and feature pages, and record the source URL for every value. PostHog's `competitor-data-verifier` skill does this for its 113 competitor files.
- **Position.** Pick narrow positions you can win ("bot-free", "for Mac founders"), not only the head term. Granola wins there and is absent from the head term.

## link-map

PostHog keeps `InternalLinkData.csv`: 723 rows of anchor text, target URL and when to use each one. Its "SEO Optimization" PRs, 2–3 a day, each rewrite one page and add cross-links in about 25 sibling pages.

Keep the map at `$OPS_HOME/links/<id>.csv` or in the product's repo. Each run, rewrite the weakest money page and apply the map to its siblings.

## entity-pages, rollup-pages, archive-pages

- **Entity pages.** estatesales.org has 17,599 city and ZIP pages against 1,056 live sales; its city pages rank with lines like "2 estate sales currently listed". ocity.org has 80k Census-built pages (34k city-vs-city), and AI answers quote it even where a page shows "$undefined". PostHog has 1,305 integration pages from one template.
- **Rules.**
  - Every page must answer a real query with real data.
  - Use a live count and an "updated" line.
  - Use the right schema: JobPosting, Event, Dataset or LocalBusiness.
  - Keep expired items up as archive pages instead of 404s.
  - Don't publish empty shells. A page with zero items needs useful nearby data, or it doesn't ship.
- **Rollups.** Write them in buyer phrasing: "tech events in <city> this weekend", "<thing> near <ZIP>".

## data-report

RentHop's Rat Report ranks 311 complaints by neighborhood, per 10k residents and year over year, under a headline like "Chicago rat capital". It's re-run each year, and CBS, Fox, Time Out and Washingtonian covered it; those articles now fill the rat search results.

Ship a permanent page with a ranking, a per-capita number, a one-line headline, a methodology note, a CSV download and a suggested citation. The press pitch is a `geo` item.

## digest-archive

IndyHackers, Technical.ly and Kidsburgh win local jobs and events queries through dated public digest issues, not through their apps. Each issue is a permanent, server-rendered page built from the same data as the app.

## kb-from-support

Supabase has 265 `/kb/troubleshooting/*` pages drafted from support cases. Each carries `TechArticle` schema and `dateModified`, and is mirrored to a GitHub Discussion. Every answered support question becomes a page.

## free-tool

Dub has 17 `/tools/*` pages, and vanity domains like `git.new` and `chatg.pt` redirect their roots to the matching tool page. Short links users share advertise those domains, which spreads the pages for Dub. A copycat ranks with the same template.

Name the tool `<Brand> <thing>` so it builds branded search. The page is the agent's to build; buying a domain is the owner's decision.

## public-outputs

Gamma has 146k public user decks in its sitemap, and some rank in "best X" searches. 17% of them are now promo-code spam, so ship opt-in publishing, a quality bar before a page enters the sitemap, and a spam filter from day one.
