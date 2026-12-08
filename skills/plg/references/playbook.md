# PLG playbook

How to do each `plg` readiness item and each bet type, with dated evidence from live peer products and from our own runs. Each peer claim below comes from `recipient.mjs` on that page. Add what a bet's verdict proves, with the verdict file and the date. Examples use the fictional Shelfwise (`shelfwise.example`). Last checked: 2026-12-08.

## How chat apps build a preview

- Slack: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots) This robot responds to links that Slack users post into their channels. It fetches as little of the page as it can (using HTTP Range headers) to extract meta tags." (https://api.slack.com/robots, read 2026-12-08). Put the meta tags early in the `<head>`.
- LinkedIn caches what it fetched. After fixing a card, re-scrape the URL in the Post Inspector (https://www.linkedin.com/post-inspector/, answered 200 on 2026-12-08). That needs the owner's sign-in, so it goes in the inbox.
- X reads `twitter:card` and falls back to Open Graph for the rest (https://developer.x.com/en/docs/x-for-websites/cards/overview/abouts-cards, answered 200 on 2026-12-08; the page renders with JavaScript, so read it in a browser).
- The tags themselves: https://ogp.me/ (2026-12-08).
- Preview fetchers are invisible in some logs. Some managed hosts log every user agent as the host's own (cro's gotcha). A shared link's preview fetch then looks like a visit in request logs. Count recipients with a source that runs only for people: a page-side count after the page is visible, or GA4.

## link-previews

Run `recipient.mjs`. Every public surface needs:
- 200 to all three bots, with no redirect to sign-in
- og:title
- an og:image that answers `image/*`
- twitter:card

The usual breaks are a relative og:image with no `metadataBase`, an image route that throws for some items, bot blocking at the CDN, and a page that redirects signed-out visitors.

## private-previews

Private links (a shared project, a question, a team's list) decide what leaks into Slack, LinkedIn and X when someone pastes them. What a preview may show is the owner's decision, like a release switch. The skill checks and reports, and never changes it.
- Learn each private shape from the repo at `origin/main` (route, metadata, robots, referrer policy, any opengraph-image file). Write down what the preview should show.
- Ask the owner for one sample link per shape, made by them. Never create accounts or links to get one. Put it in the surface's `sample_url`. The script fetches only its previews, never opens it in a browser, because an open there can count as the recipient's on the owner's side.
- The choice is between a site-wide card (reveals nothing, and the recipient doesn't know what they're opening) and an item card (shows the item to whoever sees the chat, including people outside the share).
- Shelfwise example: `/l/<token>` (a shared reorder list) sets noindex and no-referrer and shows the site-wide card. Whether it should show the list's title is the owner's call.

## item-cards

A shared item should unfurl as that item. Generate a 1200×630 card per item from what the page already shows: title, the one or two facts that matter, the product's mark. Next.js has a per-route `opengraph-image` file convention for this. Keep the image route fast and cacheable, because Slack's fetcher gives up quickly.
- Luma event pages (2026-12-08): og:image is the event's own cover, served from Luma's image CDN at `width=1200,height=630`. og:title is the event name plus city.
- GitHub, https://github.com/modelcontextprotocol/servers (2026-12-08): og:image is `https://opengraph.githubassets.com/<hash>/modelcontextprotocol/servers`, a PNG generated for that repo.
- Cal.com booking pages (2026-12-08): og:image is a PNG generated per host and meeting type through `cal.com/api/social/og/image?type=meeting&title=…`.
- Loom shared videos (2026-12-08): og:image is that video's own thumbnail on Loom's CDN.
- A common state (2026-12): titles are already per item, but the image is the site-wide one. Only the image is generic, and the fix is one image route.

## cold-open

The recipient is signed out, on a phone half the time, and arrived from a chat app. `recipient.mjs` opens each surface cold on 1440×900 and an iPhone-sized screen and fails it on:
- a sign-in redirect
- page errors (uncaught errors and rejected promises; resource and console noise is recorded, not failed)
- visible text under the floor
- a CTA that is missing, goes nowhere or lands on an error

Reproduce a failure in a browser of your own before calling it a defect.

## recipient-next-step

The page a recipient opens should offer one next step into the product, on the first screen, that works signed out. It isn't a pop-up and it isn't a gate. The recipient keeps the thing they were sent either way.
- Loom (2026-12-08): the shared video shows "Copy link" and "Get Loom free" on the first screen on desktop and phone, next to the video.
- Cal.com (2026-12-08): the booking page shows a "Cal.com" link on the first screen while the invitee books with no account.
- GitHub (2026-12-08): "Star" on a repo sends a signed-out visitor to `/login?return_to=/<owner>/<repo>`, so sign-up returns them to the thing they were sent. On an iPhone-sized screen, "Sign up" is behind the menu and "Star" is the visible step.
- Luma (2026-12-08): "Register" is on the first screen on desktop and below it on an iPhone-sized screen.
- Shelfwise example: a shared reorder list could offer "Track your own store's stock" under the list, signed out.

## loop-metrics

Four counts make a loop visible. Each needs a real source:
- Shares created: link records, share records, or a share action's count.
- External opens: opens by a person, not by a preview fetcher. Best is a count the page sends after it has been visible for a moment.
- Recipient starts: a recipient who starts their own use, such as a check, a sign-up or a reply.
- Multi-user artifacts: things with more than one person on them.

Read the product's stores and logs first (`--ga4-events` lists GA4 events). A count that only exists as a name or an id (who passed it on) needs a new count field or a log line with no name. Don't read the names to count them.
- What a first pass usually finds (2026-12): share records that are all tests, share links deleted when turned off (so nobody can count links ever made), no recipient-start count at all, and a handful of chat and social sessions in GA4. Most loop metrics start as `missing`.

## attribution

Mark the link, not the person. A `?via=share`, `?via=card` or `?via=mcp` parameter, added by the share action or the card, tells a recipient's arrival apart from any other visit without an id. Count it where only people run (GA4 page views with `pageLocation` matching it, or a page-side count). Request logs also see preview fetchers.
- GitHub (2026-12-08): the signed-out "Sign up" link on a repo carries `ref_cta`, `ref_loc`, `ref_page=/<user-name>/<repo-name>`, `source=header-repo` and `source_repo=<owner>/<repo>`. Every sign-up is tied to the page type and repo it came from, with no person in it.

## baseline-window

A verdict needs a window of counts before the ship date as long as the bet's own window. Set `counting_since` on each metric to the first day its source holds real data. Request logs in a default bucket often keep only 30 days, so a request-log baseline can't reach further back than that (set `retention_days` on the source). GA4 and created-at fields keep their history.

## no-fake-virality

Fail anything that makes sharing the price of value: share-to-unlock, invite pop-ups, "invite 3 friends" walls, contact imports, points or credits for invites. People share what's useful to the person they send it to. The bet is to make that output better to receive, not to make sending it mandatory.

## Bet types

Every bet: a live outside receipt from a peer, one of ours, an isolated route or module, a measurable pass bar, and a kill date 14 to 21 days after shipping.

### artifact

Something a user makes or finds, sent as a link, that shows its value in the preview and on open. Cards, reports, results, booking pages.
- Peers: Luma event covers, GitHub repo cards, Cal.com meeting cards, Loom video thumbnails (all above).
- Measure arrivals on those pages from chat and social apps (GA4 `sessionSource` listed whole) against a control such as all views of those pages.
- Shelfwise example: a card per shared reorder list showing the store's low-stock count.

### multiplayer

The product gets better when a second person is in it, and the work itself invites them. Think of a guest list or a shared project, not an invite form.
- Luma (2026-12-08): the event page a recipient opens leads with "Register".
- Loom (2026-12-08): "Copy link" sits on the recipient's own view, so a recipient can pass the video on.
- Measure with a marker the share action adds (`new_with_bet`) and an exposure metric for the sample guard.
- Shelfwise example: a reorder list a store's second staff member can tick off.

### agent_share

An agent answering a person hands them a link to the product, and the person lands somewhere that works. `aao` owns the tools. `plg` owns whether the handed-out link unfurls, opens and is counted.
- Read `aao`'s suite answers for our URLs, add those pages as surfaces, and check them.
- 2026-12: agents in one product's suite handed out its links in a large share of runs, but none of the links carried a marker, so arrivals from agent answers couldn't be counted. Adding `?via=mcp` to tool results is an `aao` opening.

### wedge

A free, no-account tool whose result a stranger wants to show someone. The result's link is the distribution.
- GitHub per-repo cards are the model for a result that unfurls as itself.
- Cal.com embeds (https://cal.com/docs/developing/guides/embeds/embed-events, answered 200 on 2026-12-08) put the booking flow on the owner's own site, where every visitor is a recipient.
- Shelfwise example: a free "how many days of stock do I have" calculator whose result link unfurls with the answer.

## New surfaces

Once a month, check:
- how the main chat apps build previews (Slack, LinkedIn, X, iMessage, WhatsApp, Discord, Teams)
- new card or embed formats
- how share sheets behave on phones
- new mechanics on the peers above

Add what's real here with its source and date.
- 2026-12-08: the first check. Sources read are listed under "How chat apps build a preview". A design tool's community page answered 403 to LinkedInBot and Twitterbot and 200 to Slackbot from the same machine. That reads as `unknown`, so check it by hand before using it as a receipt.
