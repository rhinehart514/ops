# GEO playbook

Last checked: 2026-12-08. When this is over 30 days old, the run searches for new surfaces and studies and updates this file with sources and dates.

Most numbers here come from vendor studies and are correlations. Read them as direction, not forecasts.

## Why off-site

- Brand web mentions correlate with AI visibility at 0.664, backlinks at 0.218 (Ahrefs, 75k brands, via [ALM Corp](https://almcorp.com/blog/ai-search-optimization-guide-llm-visibility-strategies/)). Ask for the name in the text, not just a link.
- In category-only prompts across six LLMs, Google search interest in a brand was the strongest predictor of being recommended ([arXiv 2609.16304](https://arxiv.org/pdf/2609.16304)). Hence `branded-search`.
- Domains with G2, Capterra or Trustpilot profiles are cited about 3x as often, and brands on 4 or more trusted platforms are 2.8x more likely to appear in ChatGPT (Lantern, via [Competlab](https://competlab.com/ai-visibility/ai-visibility-guide-2026) and [Forkoff](https://forkoff.xyz/research/asvc-discovery-gap-2026)).
- Brands thin in training data go missing from answers, the "existence gap" ([arXiv 2601.00869](https://arxiv.org/html/2601.00869v1)). GitHub, Hacker News, Reddit and Wikipedia are commonly said to be over-weighted in training data, though that claim isn't measured.
- Reddit leads ChatGPT citations, and YouTube is at or near the top for Google AI Mode ([Search Engine Land](https://searchengineland.com/ai-search-engines-cite-reddit-youtube-and-linkedin-most-study-473138), [Rankspot](https://www.rankspot.ai/most-cited-sources)). ChatGPT's Reddit citations fell 88% in six months as it moved toward primary sources ([Ahrefs](https://ahrefs.com/blog/chatgpt-google-citations)).
- Self-published "best X" lists hold about 3.6% of ChatGPT software citations and about 10% in AI Mode and Perplexity (Peec AI, via [Capital and Compute](https://capitalandcompute.net/blog/geo-aeo-tactics-that-work-2026/)). That's an on-site move for `seo`, but getting named on other people's lists is `roundups`.
- About 23% of ChatGPT's fan-out searches now use `site:` ([SEJ](https://www.searchenginejournal.com/what-we-can-learn-from-evolving-chatgpt-fan-out-queries/586254/)). The first fan-out query drives about 34% of cited domains, versus 18% for middle ones ([Profound](https://www.tryprofound.com/blog/chatgpt-query-fanout-explained)).
- Skip: `llms.txt` (no credible evidence it moves citations) and schema for citations (Ahrefs, 1,885 pages: AI Overview citations −4.6%, ChatGPT and AI Mode unchanged) ([Radiant Elephant](https://www.radiantelephant.com/geo-tactics-what-works-evidence-based-research-review/)).

## On-site items live in `seo`

Crawler access, server rendering, Markdown for agents and the `llms.txt` briefing are `seo` items. See the `seo` skill's `references/site-playbook.md`. Winners checked on Dec 8, 2026 all served bots the same HTML as browsers, so serving bots different content isn't a tactic.

## review-sites

- **G2.** One free vendor account manages G2, Capterra, GetApp and Software Advice, since Capterra's vendor page routes to the same G2 form. G2's category rankings reportedly need about 10 reviews ([Software Advice FAQ](https://www.softwareadvice.com/vendor-listing-faq/), [Toolradar](https://toolradar.com/vendors/guides/g2-alternatives-for-software-vendors)).
- **SaaSHub.** Submit, then verify ownership before anything else. A verified listing is one of the few free ones with a real link, and its Submit tab can push the listing to other directories.
- **AlternativeTo.** Free. Request developer access so edits go live at once, then add the product as an alternative to the category leader. This is the "X alternatives" bait.
- **Product Hunt.** Launch on a weekday when you can answer comments all day. A listing alone still counts as a platform.
- **Kit.** One listing kit filled from `$OPS_HOME/facts/<id>.json` (name, one-liner, short and long description at each site's length limits, category, pricing, logo, screenshots), with the same name, one-liner, category and pricing on every site.
- **Reviews.** Three honest reviews already beat most profiles in a category. Ask the product's 10 most active real users, with a one-line note and the direct review link. Never incentivize reviews.

## local-profiles

Google Business Profile, Apple Business Connect, Bing Places and Yelp, with identical name, address, phone and hours everywhere. Google AI Mode leans on Google's own properties (google.com is the most-cited domain in some studies). For local businesses this is the highest-value item.

## wikidata

1. Search wikidata.org first so you don't duplicate an existing item.
2. Create a new item with a label (the exact brand), a one-line plain description ("inventory software for independent bookstores") and aliases.
3. Add statements: `instance of` (P31, e.g. software Q7397, web application, website or organization), `official website` (P856), developer or operator, `inception` (P571), and where they exist the GitHub repo (P1324) and social handles (X P2002, LinkedIn P4264).
4. Give each statement a reference to an independent source, such as a review-site profile, news coverage or a Show HN. Items that are promotional or reference only themselves get deleted ([Wikidata:Items](https://www.wikidata.org/wiki/Wikidata:Items)).

Kit: every statement with its value and reference URL, ready to paste. The owner creates the item from their own account.

## mcp-ready, claude-directory, mcp-registry

From Anthropic's docs ([submission](https://claude.com/docs/connectors/building/submission), [review criteria](https://claude.com/docs/connectors/building/review-criteria), [FAQ](https://support.claude.com/en/articles/11596036-anthropic-mcp-directory-faq)):

- **Before submitting.**
  - Every tool needs a `title` and a `readOnlyHint` or `destructiveHint` annotation.
  - OAuth 2.0 if the server needs auth.
  - Production deploy.
  - Test every tool in the MCP Inspector (`npx @modelcontextprotocol/inspector`), then add the server to Claude as a custom connector and use it.
- **Submit.** At claude.ai/directory/manage, choose "Submit new" then the MCP connector option. You need a paid plan, and on Team or Enterprise an Owner submits. An automated policy scan runs, then it's listed as a community connector. Poor reliability can get it removed.
- **Registries don't list you in Claude.** Publishing to the official MCP Registry or the `modelcontextprotocol/servers` repo doesn't put the server in Claude. Do both anyway, because other clients and agents read them.

## chatgpt-plugins

The app directory moved into the Plugins Directory in July 2026 ([OpenAI Help](https://help.openai.com/en/articles/11487775-connectors-in-chatgpt)). Approved apps are eligible for listing, and popular ones may be featured or suggested in conversation ([OpenAI](https://openai.com/index/developers-can-now-submit-apps-to-chatgpt/)). Process per third-party guides ([chatgptappsrank](https://chatgptappsrank.com/guides/submit-app-to-chatgpt-directory), [Transica](https://transica.dev/guides/chatgpt-app-directory)), which disagree on details, so read OpenAI's current page first:

- Build and test in ChatGPT Developer Mode against the production MCP server.
- Submit on the OpenAI Platform. Expect to need:
  - a 64×64 icon under 5 KB, a name of 30 characters or less, and short and long descriptions
  - screenshots, a privacy policy, terms and a verified website
  - test cases (about 5 that should pass and 3 that should fail), a demo account and a video walkthrough
  - possibly a challenge token at `/.well-known/openai-apps-challenge`
- Review is manual and only one version can be in review at a time. After approval, publish it yourself.

## public-repo, show-hn

- **Repo.** Open-source one useful piece: a CLI, an SDK, a dataset, a widget or the MCP server. The first line of the README names the category in buyer words and links the product. Add GitHub topics.
- **Show HN.** Only for something people can try without signing up ([rules](https://news.ycombinator.com/showhn.html)).
  - Title: `Show HN: <Name> – <what it does, plain>`, with no hype words, caps or exclamation marks.
  - The maker's first comment covers why it was built, how it works and what's rough.
  - Never ask for upvotes. A repost needs a significantly new version.
  - If it got little attention, email hn@ycombinator.com once about the second-chance pool.

## awesome-lists, roundups

- **Awesome lists.** Find them with `gh search repos "awesome <category>" --sort stars`. Also check where the competitor is listed: `gh search code "<competitor domain>" --filename README.md`. Each PR follows that list's CONTRIBUTING rules and adds one line in their format.
- **Roundups.** Use the pages the panel shows Gemini citing for category prompts, plus the first page of Google for "best <category>".
  - Kit per page: who maintains it, the contact route, and a 3-sentence pitch with one concrete fact that makes the product worth adding to their list.
  - Ask to be named in the text. Pitches go out only from the owner's own account and with their approval.

## youtube

One 1–3 minute screen-recorded demo per main comparison or category query. Put the product name in the title and the first line of the description. Add accurate captions, chapters, and the prompt's own words spoken early.

## reddit

Only threads the panel or Google show for the category's prompts. The draft is a genuinely useful answer that would stand without the product, with the maker disclosed when the product is mentioned. The owner posts from their own account. No sockpuppets, vote asks or reposting the same answer.

## branded-search

One free, public, named thing per product that people will search for by name: a calculator, a monthly report, a public map, a free tool or a dataset. Name it `<Brand> <thing>` (e.g. "Shelfwise bookstore sales index"). It's an on-site build, so `seo` and the repo own the page. This item tracks that it exists and gets cited.

## press-data

RentHop's Rat Report ranks 311 complaints by neighborhood, per 10k residents and year over year, under one headline like "Chicago rat capital". Re-run each year, it got CBS, Fox, Patch, Time Out, Washingtonian and Boston.com coverage, and those articles now fill the rat search results ([CBS Chicago](https://www.cbsnews.com/chicago/news/study-chicago-rat-capital-u-s), [Washingtonian](https://washingtonian.com/2024/10/08/is-dc-really-the-most-rat-infested-city-in-america/)). The report page is the `seo` item `data-report`.

Kit:
- the headline, three numbers and the chart
- a 120-word pitch tailored to each outlet (the region's TV stations, daily paper, nonprofit newsroom and local blogs, or the category's trade press)
- the methodology link and the CSV

The owner sends it. Repeat on the same calendar date each year so it becomes a recurring story.

Timing and shape (RentHop forensics, 2026-12-08): its July and August editions (2018, 2019) got the widest national pickup, often the same day, Monday to Wednesday mornings. Later editions moved to October–November, where Orkin's mid-October list crowds them out. Give each city its own crown (raw-count capital, per-resident capital, biggest riser), and keep one stable hub URL with city anchors, because outlets link to `#city` rather than embed. Experiment, not proof.

## partner-pages

Anticimex SMART wins its US buyer queries through about 75 near-identical SMART pages on 15 local pest-company sites it owns, not through us.anticimex.com (an 11-page site last edited 2021). Viking Pest's page dates to 2019 in Wayback; modernpest.com alone has 20 (forensics 2026-12-08). Without owning partners, the cheap copy is a service block or embed that partners (installers, resellers, listed pros) paste on their own sites, naming the product and linking back. Building the block is code; offering it to partners is outreach, so the owner sends.

## installable-artifacts

GitHub has 37,600 repos tagged `topic:supabase` and about 84k `SKILL.md` files mentioning Supabase, against 603 and about 16k for PostHog. `supabase/agent-skills` gained 3,207 stars in 2026. For "best firebase alternative", supabase.com isn't in the results, yet the pages that are pick it first.

Ship things people commit into their own repos:
- a starter template
- a `SKILL.md` that teaches an agent to use the product, its API or its MCP
- a GitHub Action or an SDK

Each one names the product and links it in its first line.

## partner-perks

Granola has landing pages for `/sequoia`, `/a16z-speedrun`, `/stripe-atlas`, `/station-f` and `/south-park-commons`, plus a free Business year in Lenny's Product Pass. Indexed referral URLs like `?referee=Lenny` spread its name through each partner's audience. Apply to perk catalogs: Stripe Atlas, accelerator portals, startup programs (AWS, Google Cloud and Notion each run one), newsletter bundles. Kit: an offer, a landing page per partner (`seo` builds it) and the application text.

## affiliate

Gamma pays 30% of first-year revenue with a 60-day cookie on PartnerStack ([listing](https://market.partnerstack.com/page/gammaapp)), and coupon and review sites fill its brand searches. Only for paid products with margin. Setting one up touches billing, so it's the owner's decision, with the kit ready (Rewardful or PartnerStack, terms, a payout cap).

## community-listings

IndyHackers is listed on TechPoint's and IUPUI's resource pages, and those pages rank and are quoted for Indianapolis jobs and events queries. For each local product, list the region's ecosystem pages: accelerators, universities, chambers, meetups, city or county resource pages and local newsletters. Kit per page: the contact and a 2-sentence ask to be listed.
