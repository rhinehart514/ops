# ASO: scoring and benchmarks

Last checked: 2026-12-14.

App store optimization belongs in `geo` because it is the same job on a different shelf: getting the product named when someone asks for "an app that does X". The App Store and Google Play rank apps for that query, and AI assistants answering "best app for X" cite store pages and the roundups built from them. `scripts/aso.mjs` scores each listing and benchmarks it against the apps that rank for the same keywords.

## Ledger

Add an `apps` block to the product's ledger when it ships an app:

```json
"apps": {
  "ios": "<App Store id>",
  "android": "<Play package, e.g. com.example.app>",
  "country": "us",
  "keywords": ["habit tracker", "daily habits", "routine planner"],
  "peers": { "ios": [], "android": [], "count": 5 }
}
```

- `keywords`: 3–6 phrases a person would type into the store search, not category jargon. Take them from the panel prompts and the subtitles of the apps that already rank.
- `peers`: leave empty to benchmark against the top results for the first keyword, which is the real competition. Name apps only to track a specific rival.

## The score (out of 100 per store)

The script scores only what the store shows to anyone. A check the store doesn't show (Play's languages and review replies, for example) is left out, and the score is earned points divided by measurable points, with `coverage` saying how many of the 100 points were measurable.

| Group | Check | Points | Full marks when |
|---|---|---|---|
| Metadata 30 | title_length | 5 | title uses 25+ of 30 characters |
| | title_keyword | 7 | the title has a word beyond the brand |
| | subtitle_length | 5 | subtitle (Apple, 30) or short description (Play, 80) is within 6 characters of its limit |
| | no_repeats (Apple) | 5 | the subtitle repeats no title word (Apple indexes each word once) |
| | keyword_up_front (Play) | 5 | a target keyword is in the first 250 characters of the full description |
| | keyword_coverage | 8 | every target keyword is in the indexed text (Apple: title and subtitle; Play: title, short and full description) |
| Search 15 | search_rank | 15 | top 10 for every keyword. Top 25 earns 70%, top 50 40%, top 200 15%. Positions come from the iTunes Search API and Play's search page, so they are approximate |
| Product page 20 | screenshots | 7 | 5 or more (3–4 earn 4) |
| | video | 6 | a preview video |
| | description | 3 | 1,000+ characters and an opener that isn't "Welcome to…" |
| | localization (Apple) | 4 | 10+ languages (5+ earn 3, 2+ earn 1.5) |
| Ratings 25 | rating | 10 | 4.5+ (4.0 earns 7, 3.5 earns 3) |
| | rating_count | 10 | 10,000+ (1,000 earns 7, 100 earns 4, 10 earns 2) |
| | review_replies (Apple) | 5 | half or more of the visible reviews have a developer reply |
| Freshness 10 | freshness | 10 | updated in the last 30 days (60: 7, 90: 5, 180: 2) |

Grades: A 85+, B 70–84, C 50–69, D 30–49, F below 30.

The script can't judge what the screenshots say. After scoring, open the listing and check the first three screenshots by eye: each should carry one benefit in a short caption, because most shoppers never scroll past the third. Write what you saw in the run's notes. Don't fold it into the number.

## Benchmarks

### Live, from the scorer (2026-12-14, US)

Top 10 apps for six store searches, scored on both stores (120 listings; 4 App Store pages didn't parse under load, so their video, languages and replies are unmeasured). These apps rank in the top 10 by construction, so they all earn full `search_rank` marks; an app that doesn't rank loses up to 15 points against them.

| Search | App Store median (p25–p75) | Google Play median (p25–p75) |
|---|---|---|
| to do list | 86 (79–89) | 88 (84–92) |
| meditation | 84 (82–85) | 90 (82–93) |
| budget app | 84 (79–88) | 85 (78–86) |
| pill reminder | 82 (75–85) | 83 (71–89) |
| habit tracker | 79 (75–85) | 84 (77–87) |
| pest control | 58 (48–64) | 64 (59–71) |

All 60 listings per store:

| | App Store | Google Play |
|---|---|---|
| Score p25 / median / p75 / p90 | 72 / 82 / 86 / 90 | 71 / 84 / 88 / 93 |
| Rating p25 / median / p75 | 4.72 / 4.79 / 4.87 | 4.44 / 4.61 / 4.71 |
| Rating count p25 / median / p75 | 2,683 / 15,246 / 93,721 | 311 / 35,114 / 160,495 |
| Has a preview video | 18% | 18% |
| Screenshots, median | 8 (iPhone) | 12 (all devices) |
| Subtitle filled | 93% | n/a (short description is required) |

What the top apps most often miss, as a share of the points available: preview video (20% iOS, 18% Play), Apple review replies (40%), Apple localization (44%), a keyword in Play's first 250 characters (60%), and a keyword beyond the brand in the title (63%). Those are the cheapest places to beat a category.

Judge a product against its own category's peers, not these medians. `pest control` shows how thin some categories are (median 6 ratings on the App Store), where a well-made listing can lead within weeks.

Reproduce: `node aso.mjs --ios=<top app> --android=<top package> --keywords="<search>" --peers=9 --out=<file>`.

### Published industry numbers

Use these for context, not for scoring. Each one is a vendor's own data.

| Number | Value | Source |
|---|---|---|
| Average product page conversion, US, 2025 | App Store 8.56%, Google Play 16.15% | [AppTweak, Average app conversion rate per category](https://www.apptweak.com/en/aso-blog/average-app-conversion-rate-per-category) |
| Highest and lowest category conversion, 2025 | App Store: Food & Drink 52.8%, Games–Trivia 5.2%. Play: Auto & Vehicles 62.3%, Games–Strategy 6.6% | same |
| Older averages still quoted widely | 25% App Store, 27.3% Play (H1 2024) | [Adapty, citing AppTweak](https://adapty.io/blog/app-store-conversion-rate/). Superseded by the 2025 figures above: don't use |
| Rating rising from 3 to 4 stars | about +89% conversion | reported by AppFollow and others; not independently checked |
| Preview video, iOS | +20–40% conversion | reported by StoreMaven and SplitMetrics; not independently checked. Test it on the product's own page |
| Custom Product Pages | +5.9% average conversion for apps | reported by AppTweak and SplitMetrics; not independently checked |
| Screenshots past the third | about 90% of shoppers never see them | reported by AppTweak and others; not independently checked |

The fuller list of vendor figures, with their sources, is in the `aso` marketing skill's `references/benchmarks.md`. Its conversion averages are the superseded ones above.

## Gotchas

- Apple's App Store page keeps its data in one `serialized-server-data` JSON block. When Apple changes it, the script falls back to the iTunes Lookup API and says `store page didn't parse`. Video, languages and review replies then go unmeasured rather than scored zero.
- Google Play's page carries similar apps' trailers too. Only the app's own data block (`ds:5` today) counts for `video`. If the block moves, `video` reads as unknown.
- Play's screenshot count covers every device type, so it runs higher than Apple's iPhone-only count.
- Store search positions shift by hour and by person. Compare runs only by their medians over three runs, as with the panel.
- Apple's Lookup API returns an empty `languageCodesISO2A` for many apps. The script reads languages from the page instead.
