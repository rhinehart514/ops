# RET playbook

This file covers how to do each `ret` checklist item, what is true today about bringing users' agents back, and what peers ship. Every claim about the outside world has a source and a date. A claim older than 90 days gets re-checked before it drives a decision. Last checked: 2026-12-08.

Examples use Shelfwise, a fictional inventory tool for independent bookstores at shelfwise.example: a store tracks stock, and Shelfwise drafts reorders.

## instrument-returns

Identity across visits lives in the product's own database and logs, never in consented GA4, which loses everyone who declines and can't follow one person across devices. Look for these first:

- A last-activity timestamp on the user record (Shelfwise: `stores.last_active_at` next to `stores.created_at`). A `cohorts` metric turns the two into signup week against "active again 28+ days after signup". It is one latest value, so it proves "came back at least once after day 28", not weekly activity. For a weekly series, store an `active` metric in each weekly run file. Never add a per-visit log of people to get one.
- Sign-in events. One row per email-link sign-in or token use, counted per week (a `sql` or Firestore count on `used_at`).
- Agent callers. A keyed hash of the caller, logged per MCP call as one line (`[mcp-usage] {"method":"tools/call","tool":"…","caller":"<hash>","client":"…"}`). An `agent-returns` metric counts callers per week and callers seen in 2 or more weeks. Drop the owner's own hashes and test suites.
- Notification outcome. The job that sends a digest or alert logs `evaluated, emails, sent, failed` once per run. Links carry `utm_source=<channel>` so landings can be counted server-side, and acting on a result is counted as its own event (Shelfwise: a drafted reorder approved).

A metric with no source goes in `ret.metrics` as `"source": "missing"`, with `why` and `fix`. Instrumenting it is the first item, before any bet that depends on it. The pattern for a fix: one aggregate counter per day, or one structured log line per run with counts. No addresses, no ids, no input values.

## test-login

Most re-entry pages are signed in. A cold browser on `/app` sees a login page, so the rule is:

- The owner creates a test account (never their own), signs in once in a browser, saves the storage state (Playwright's `storageState` JSON: cookies and localStorage), and points `$OPS_HOME/presence/<id>/config/test-login.json` at it.
- ret never uses the owner's session, cookies or signed-in browser.
- Without a test login, the run says "needs test login" and checks only public re-entry surfaces: email and notification deep links that land on public pages, alert landing pages, and stale-token pages.

## reentry-links

- Use the real link shapes. Take the exact shapes the product's emails hand out from the email template code (Shelfwise's low-stock alert links `/items/<id>?utm_source=alerts&utm_medium=email`). Load each shape cold and require the promised thing to render.
- Load stale and mangled tokens too. An unsubscribe, manage or sign-in link with a bad token must answer 4xx with words and a way forward ("This link is not valid. No settings were changed." plus a link home), never 5xx and never a blank page.
- Check where an expired session lands. A product that moved to email-link sign-in can still send an expired session to an old password form. A returning user then meets a door the product no longer uses.

## loops-fire

For each loop, find the record that proves it ran and the record that proves it reached a person. They are different:

| Loop kind | Proof it ran | Proof it reached someone |
|---|---|---|
| Scheduled route (cloud scheduler, cron) | request log: GET <route> with a 2xx | the route's own count of sends, logged |
| A job on a maintainer's machine | the job's log file per run | the `sent` number in that log, not `rendered` |
| Feed (ICS, Atom, RSS) | the feed answers with a recent item | polls in the request log |
| In-app result | the job's run count | a "seen" stamp when the user opens it (aggregate) |

Shelfwise example probes: the nightly reorder-draft route through `requests` (`path: "^/cron/reorder$"`, `method: "POST"`, `secret: "SCHEDULER_SECRET"`), the alert digest through `log-file` with `delivered_key: "sent"`, and the restock calendar through `feed`.

A feed that gets polled with no promotion is a loop that already brings people back without email. Count its polls before building anything new.

## delta-only

Every notification needs a path where nothing changed and nothing is sent (the digest job logs "empty" and stops). Peers agree. Every listings and content alert inspected on 2026-12-08 fires only on new matching items:

- Indeed: "A job alert is an email notification about new jobs on Indeed." You can choose daily or weekly emails. https://www.indeed.com/help/job-seekers/articles/204488890-starting-stopping-and-managing-job-alerts (undated, fetched 2026-12-08).
- LinkedIn: "You can choose whether you want to receive these alerts on a daily or weekly basis through email, app notifications, or both." https://www.linkedin.com/help/linkedin/answer/a511279 (fetched 2026-12-08).
- Google Scholar: "We will then email you when we find new articles that cite yours." https://scholar.google.com/intl/en/scholar/help.html (undated, fetched 2026-12-08).
- Google Alerts: "You'll get emails whenever we find matching search results." https://support.google.com/alerts/answer/4815696 (undated, fetched 2026-12-08).
- Ring Unusual Event Alert "will only send a notification for events that deviate from recent patterns". https://ring.com/support/articles/97l0i/Ring-Video-Descriptions-Single-Event-Alert-Beta (fetched 2026-12-08).

None of the pages read describes a "we miss you" email. Indeed and LinkedIn are not faster than daily. None of them described acting in one click from the email.

## work-while-away

The product does the work between sessions, and the user returns to a finished result with approve or skip. The clearest peers are agent products:

- OpenAI Codex cloud: "Each task has its own workspace and can keep working while your computer is asleep." You then "Inspect changed files and check results, request follow-up changes, and commit or open a pull request when you're ready." https://learn.chatgpt.com/docs/cloud (undated, fetched 2026-12-08).
- Jules: "You'll be notified when the task completes or needs your input." Scheduled tasks allow "recurring tasks ensuring continuous execution of routine codebase maintenance." https://jules.google/docs and https://jules.google/docs/scheduled-tasks (undated, fetched 2026-12-08).
- Linear Pulse: "Optionally, receive daily or weekly update summaries to your Inbox." https://linear.app/docs/pulse (undated, fetched 2026-12-08).

For a product, the move is to find a job that already runs at night and point its output at the user. A nightly re-check whose code says "no outbound notification" or keeps its result in-app only is the commonest opening: Shelfwise already computes tomorrow's stock-outs nightly, so the bet is a drafted reorder waiting on the dashboard with approve or skip.

## compounding-state

Show the user's own history against today, so the product says more the longer they stay. Baselines come from the user's own history, never from an industry number.

- Ring: "Unusual Event Alert takes time to learn what is unusual, with learning times varying based on how often motion occurs." Event videos are stored "up to 180 days from recording." https://ring.com/support/articles/16fks/Using-Event-History-Timeline (fetched 2026-12-08).
- SimpliSafe sells history as a tier. On lower plans "your timeline will expire after 7 days", while higher plans have "unlimited access to your timeline". https://support.simplisafe.com/articles/getting-started/what-is-the-timeline-in-the-simplisafe-mobile-and-web-app/65f1db134b1a19097b61fb4c (updated 2026-06-26, fetched 2026-12-08).

Shelfwise example: "This item sold 30% faster than your usual December" needs only the shop's own past sales.

## agent-wake

How a user's agent comes back on its own, as of 2026-12-08. Don't claim a "wake event" standard beyond what is listed here.

MCP spec 2026-07-28 (https://modelcontextprotocol.io/specification/2026-07-28/changelog.md, fetched 2026-12-08):

- It removed protocol-level sessions (SEP-2567).
- It replaced `resources/subscribe` and the HTTP GET stream with `subscriptions/listen`, "a single long-lived POST-response stream" (SEP-2575).
- It removed resumability, so missed events are lost.
- Subscriptions end when "the underlying transport closes". All four change notifications (`tools`, `prompts` and `resources` `list_changed`, plus `resources/updated`) need a live connection.

Events extension (SEP-3415, Final; the extension is in Beta): https://modelcontextprotocol.io/extensions/events/overview.md (fetched 2026-12-08).

- It is the only spec path to an agent that isn't connected: "A client that isn't connected receives nothing" without it.
- It has three modes: webhook (`events/subscribe`, signed POSTs under a renewable TTL), `events/poll`, and `events/stream`. A client resumes with a cursor and is told `truncated: true` if it missed too much.

Tasks extension (`io.modelcontextprotocol/tasks`, SEP-2663, Final): a durable task id that a client polls after reconnecting. https://modelcontextprotocol.io/extensions/tasks/overview.md (fetched 2026-12-08).

Client support, from the community-maintained matrix at https://modelcontextprotocol.io/extensions/client-matrix.md, fetched 2026-12-08. The official clients page was removed on 2026-05-27.

| Client | Change notifications | Events (push to a disconnected agent) | Source |
|---|---|---|---|
| ChatGPT | not stated | webhook: "ChatGPT subscribes through your MCP server and supplies a callback URL and signing secret" | https://developers.openai.com/plugins/build/mcp-events |
| Claude (web, desktop, mobile connectors) | "Claude doesn't yet support… Resource subscriptions" | no | https://claude.com/docs/connectors/building |
| Claude Code | handles `list_changed` over a stream it holds open | no | https://code.claude.com/docs/en/mcp |
| Codex CLI, Cursor, VS Code Copilot | not documented | no | matrix above; VS Code page dated 2026-12-02 |

What works today, in order of reach:

1. A long-poll tool with a cursor. The agent calls it in a loop and passes `since` back. It works in every client because it is just a tool. The tool itself is `aao`'s; ret measures whether callers return.
2. Feeds. RSS or Atom (`guid`, `ttl`: https://www.rssboard.org/rss-specification, dated 2009-03-30), or ICS for dated things. Any reader, scheduled task or agent can poll a feed, with no account.
3. A `since` parameter on a read API. GitHub notifications: `since` means "Only show results that were last updated after the given time", and the API is "optimized for polling with the `Last-Modified` header", with an `X-Poll-Interval` header (https://docs.github.com/en/rest/activity/notifications, fetched 2026-12-08). Stripe events page with cursors and keep 30 days (https://docs.stripe.com/api/events/list).
4. Scheduled agents on the user's side.
   - ChatGPT tasks "can run one-time or recurring tasks, monitor for changes, and respond to supported events". Active task limits run from 3 (Free) to 15 (Pro) (https://help.openai.com/en/articles/10291617, updated about 2026-12-02).
   - Claude Code cloud scheduled tasks "keep working when your laptop is closed", triggered by a schedule, an API POST or GitHub (https://code.claude.com/docs/en/routines.md, research preview).
   - The Claude Code GitHub Action runs "on any GitHub event, including a cron schedule".
   - GitHub Actions schedules run no more often than every 5 minutes, and stop in public repos after 60 days without activity.
   These come back only if the product gives them something cheap to read: a feed, a `since` endpoint or a wait tool.
5. Webhooks to the user's own endpoint, or MCP Events. These are worth it only for a client that supports them (ChatGPT today).

A health endpoint is not a wake check, because it says nothing about whether any agent comes back. Measure returning callers from the usage logs.

## email-hygiene

Use this item only if the product sends lifecycle or alert email. Reuse `out`'s DNS checks when `out` checked the same domain within 7 days.

- RFC 8058 (https://www.rfc-editor.org/rfc/rfc8058.html, January 2017):
  - "The List-Unsubscribe header field MUST contain one HTTPS URI."
  - "The List-Unsubscribe-Post header MUST contain the single key/value pair 'List-Unsubscribe=One-Click'."
  - Both headers "MUST be covered by the [DKIM] signature."
  - The unsubscribe endpoint must not answer with a redirect.
- Gmail (https://support.google.com/a/answer/81126 and https://support.google.com/a/answer/14229414, fetched 2026-12-08):
  - Bulk senders are those sending "more than 5,000 messages per day to Gmail accounts". The FAQ says 5,000 or more.
  - Bulk senders need SPF, DKIM and DMARC.
  - "Marketing messages and subscribed messages must support one-click unsubscribe."
  - Keep spam rates below 0.10% and never reach 0.30%.
  - Unsubscribes should be fulfilled within 48 hours.
  - The rules started February 1, 2024, one-click was due June 1, 2024, and "Starting November 2025, Gmail is ramping up its enforcement".
- Yahoo (https://senders.yahooinc.com/best-practices/, fetched 2026-12-08): "Implement both SPF & DKIM." Publish DMARC "with at least p=none". "Honor unsubscribes within 2 days." Keep spam below 0.3%. Enforcement began February 2024.
- Outlook.com (Microsoft Tech Community post 4399730, 2025-04-02, updated 2025-04-30): senders of more than 5,000 a day need SPF, DKIM and DMARC of at least p=none from 2025-05-05. Mail that fails goes to Junk first and is rejected later.
- Check on a real message. Check the headers on a message the owner saved as `.eml`. Code that sets them is a hint, not proof.
- Before a dormant digest is turned back on, the sending provider's DKIM record has to exist (`<selector>._domainkey`), and SPF has to cover the provider unless it sends from its own return path. A DMARC of `p=none` with no `rua` tells nobody when mail fails.
