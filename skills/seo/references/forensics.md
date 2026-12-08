# Winner forensics

How to find out what a winning site actually does. Winners don't publish their real playbook, so read what they ship: files, history, headers and footprint. Use this when a product's checklist is done, when a query has a winner we can't explain, or monthly for each product's top 2 rivals. Both `seo` and `geo` use it.

## Pick the targets

Run the product's 10 best queries and prompts (Search Console top queries plus the ledger prompts) through web search. Use the panel too when the Gemini key has search quota. Note which non-giant domains keep showing up. Skip Indeed, Yelp, Wikipedia, Reddit and the like. Study the 2 that win the most queries we want.

## Methods (about 40 tool calls per site)

1. **Sitemaps.**
   - Fetch robots.txt and every sitemap. Count URLs per path template.
   - Sample 3 pages per template to see whether it's programmatic: same skeleton, swapped variables.
   - Read the `lastmod` distribution. Real edits are spread out; a bulk bump stamps many URLs within seconds.
   - Cloudflare sites sometimes serve the sitemap only to a `Googlebot` user agent.
2. **Wayback CDX.**
   - Query `http://web.archive.org/cdx/search/cdx?url=<domain>/<path>/*&output=json&fl=timestamp,original&collapse=urlkey`.
   - Find when each page type first appeared and its growth spurts, and tie spurts to dates.
   - It rate-limits, so keep queries few and broad.
3. **Repo archaeology**, when the site's repo is public.
   - Shallow-clone into the scratchpad. Grep for `seo|llms|markdown|schema|json-ld|compare|alternative|programmatic|sitemap|lastmod|robots|canonical|noindex|indexnow`.
   - Read `AGENTS.md`, `CLAUDE.md` and `.claude/skills/` for content and SEO rules. PostHog's link-map CSV and competitor verifier live there.
   - Date the SEO commits with `git log --format='%h %ad %s' --date=short -- <path>`. Find data files that drive page templates, and any LLM prompts.
   - The marketing site may not be in the app repo (Dub's isn't).
4. **What bots get.**
   - Curl key pages with a browser user agent, then `OAI-SearchBot`, `ChatGPT-User`, `Claude-User` and `PerplexityBot`. Diff sizes and md5s.
   - Try `Accept: text/markdown` and `<url>.md`, and check `Link` and `X-Robots-Tag` headers.
   - Check JSON-LD types, `dateModified`, server-rendered content, FAQ markup and internal-link modules.
5. **Footprint.**
   - `gh search code "<domain>" --filename README.md` finds awesome lists. `gh search repos "topic:<brand>"` shows repos people build on them.
   - Count `SKILL.md` mentions.
   - Search Reddit, HN, YouTube, review sites and roundups that name them, then press coverage of their data.
   - Look for perk programs, affiliate programs (PartnerStack, Rewardful) and app-directory listings.
6. **Citations.** Run 3–4 category queries and note which of their URLs show up, and which third-party pages about them.

## Output

Write `$OPS_HOME/presence/<id>/forensics-<date>-<rival>.md` with up to 6 tactics, each as: tactic, then the evidence (URL, count, commit, header), then the cheap copy for our product. Then:

- Each tactic we don't have yet becomes an opening in the ledger: `skill: seo` for on-site, `geo` for off-site.
- A tactic that's new to both playbooks goes into `references/site-playbook.md` (seo) or `references/playbook.md` (geo), with the evidence and date.

Shipping something isn't proof it causes the win. Mark tactics we copy as experiments, never as facts.

## Don't copy

- Bulk `lastmod` re-stamps. Granola and Dub both do them, and they're easy to spot.
- Indexable `.md` twins without `noindex`. PostHog now has four URLs ranking for the same content.
- Empty programmatic shells.
- Unfiltered public user pages: 17% of Gamma's sitemap is spam.
- Different content for bots and browsers. Nobody we checked does it.
