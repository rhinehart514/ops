# MON playbook

How to price, with evidence and dates. Every line was seen on the date given. Re-check anything older than 90 days before it drives a decision. Last checked: 2026-12-08.

## Order of work

1. Promises. List every free promise, with a receipt, before anything else. Use `facts/<id>.json`, the rendered `/about`, `/pricing` and home page, and AGENTS.md on `origin/main`. Write what each one rules out. Only what's left can be priced.
2. Payer. Name who gets the value: a person, an organization, or an agent working for one of them. An agent can trigger a billable unit. A person agrees to the terms.
3. Unit. Charge for the unit where value happens, using the other blocks:
   - Heavy agent or MCP use (`agent.usage`, `agent.scores`): metered runs or outcome packs, not seats.
   - External opens of shared outputs (`plg`): custom domains, white-label output, team approvals.
   - Reliance on background work (`ret`): the first manual run is free and automating it is paid.
   - First win (`conversion.baseline.jobs`): the paywall sits right after it.
   - Demand (`seo` queries, `geo` prompts): it tells you what buyers already ask for.
4. Margin. Price only a workflow whose cost per unit is measured. Until then there's no flat or unlimited tier, and any bundle needs a cap.
5. Placement. The trigger appears right after a concrete, verified result, on that result.

Shelfwise example: the first win cro measures is "a reorder list generated from last month's sales". The paywall, if any, sits on that list ("send this reorder to your distributor"), never on the sign-up page.

## Pricing models with evidence

Outcome or completion pricing. Charge only when the work verifiably happened.
- Intercom Fin charges "$0.99 per outcome". An outcome is the customer confirming resolution, not asking again, or Fin completing a workflow, "only charged once per conversation" (https://www.intercom.com/pricing, seen 2026-12-08).
- Zendesk:
  - Automated resolutions cost $1.50 committed or $2.00 pay-as-you-go, and plans include "5 ARs per agent/month" (https://www.zendesk.com/pricing/, dateModified 2026-11-19).
  - Since the launch, "customers will only incur costs for issues that are resolved autonomously by AI" (https://www.zendesk.com/newsroom/articles/zendesk-outcome-based-pricing/, 2024-08-28).
- Sierra: "Sierra gets paid only when we complete a task for you." It publishes no rates (https://sierra.ai/blog/outcome-based-pricing-for-ai-agents, 2024-12-10).

Credits, and base plus usage.
- Salesforce Agentforce:
  - Flex Credits are $500 per 100k, and "Agentforce actions are 20 Flex Credits", about $0.10 per action.
  - Conversations are $2 each.
  - Source: https://www.salesforce.com/agentforce/pricing/, seen 2026-12-08.
- Firecrawl:
  - Free gives 1,000 credits a month. Paid plans run from Hobby at $19/mo for 5,000 credits to Scale at $749/mo for 1M credits.
  - Pay-as-you-go adds credits "in 5 USD increments, up to a monthly limit you set."
  - Source: https://www.firecrawl.dev/pricing, seen 2026-12-08.
- Anthropic API: "billed through prepaid usage credits", with auto-reload below a threshold (https://support.claude.com/en/articles/8977456-how-do-i-pay-for-my-api-usage, seen 2026-12-08).

## Reading rivals

Pick 2 to 4 rivals who charge the payer you're considering, and put their pricing pages in `mon.peers`. `readiness.mjs --peers=only` reads each page today, counts its Wayback capture days since `--from`, and compares price amounts in the earliest capture's raw HTML with today's rendered page.

Treat a difference as a lead. Confirm it in both captures before you write it down: script-drawn prices show up as "new", and "$50" against "$50/mo" reads as a change. What's worth writing down:
- a tier price that moved (every tier up by the same amount is a deliberate repricing)
- public prices removed in favor of "book a demo" (the rival is moving upmarket, which leaves room below)
- a cheaper package that disappeared
- a new add-on or meter (what the rival found people will pay extra for)
- a free tier or free-forever line added or removed

Write each to `mon.openings` with the URL, the quote, both capture dates and what it means for your payer.

## Agent billing that exists (seen 2026-12-08)

Stripe Billing Meters
- "Meters specify how to aggregate meter events over a billing period", by sum, count or last.
- Events can be cancelled only within 24 hours.
- Source: https://docs.stripe.com/billing/subscriptions/usage-based/meters/configure

Stripe billing credits
- "prepaid or promotional usage credit allocated through credit grants".
- They apply only to metered prices that use Meters.
- Source: https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits

Stripe LLM token billing
- "public preview and available to all users with a Metronome account".
- It syncs token prices for OpenAI, Anthropic and Google models.
- Source: https://docs.stripe.com/billing/token-billing

Stripe MCP server
- Lives at https://mcp.stripe.com.
- "Starting 11 Jan 2027" it will no longer accept full-access secret keys or non-agent restricted keys.
- Source: https://docs.stripe.com/mcp

Shared Payment Tokens and machine payments
- Shared Payment Tokens are "scoped grants that let an agent use a customer's payment method… usage and expiration limits".
- Machine payments let "agents pay for APIs and services programmatically", through MPP and x402. The minimum card payment is $0.50.
- Source: https://docs.stripe.com/payments/machine

Agentic Commerce Protocol
- Co-developed by Stripe and OpenAI (https://stripe.com/blog/developing-an-open-standard-for-agentic-commerce, 2025-09-29).
- OpenAI dropped Instant Checkout in ChatGPT in March 2026, according to Forrester (https://www.forrester.com/blogs/what-it-means-that-the-leader-in-agentic-commerce-just-pulled-back/, 2026-03-07). There's no primary OpenAI source for this.

x402
- Spec: https://github.com/coinbase/x402/tree/main/specs. A server answers "402 Payment Required" with a PAYMENT-REQUIRED header.
- The site says "x402 is production-ready" (https://www.x402.org/, updated 2026-12-07).
- Cloudflare is a co-founder of the x402 Foundation (https://blog.cloudflare.com/x402/, 2025-09-23).
- Cloudflare's pay per crawl was a private beta on 2025-07-01. Its current status is unverified.

Cards and Google
- Google AP2 uses "Mandates—tamper-proof, cryptographically-signed digital contracts" (https://cloud.google.com/blog/products/ai-machine-learning/announcing-agents-to-payments-ap2-protocol, 2025-09-16).
- Visa Intelligent Commerce was announced 2025-04-30 (https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.21361.html).
- Mastercard Agent Pay is unverified: the primary page returned 403.

What this means. Agents can read prices and allowances and trigger metered units today, through Meters events, credits and the Stripe MCP with agent-restricted keys. Agent-initiated spend exists (Shared Payment Tokens, x402), but it stays behind a person's approval under the billing lock. Never build on Instant Checkout.

## Price testing: ethics and law

The rules:
- Test one price after another, or by disclosed segment. Never show different prices to similar buyers at the same time without disclosure.
- Existing customers keep their price.
- Never use personal data to set an individual's price.

The law behind them:
- EU.
  - The Omnibus Directive 2019/2161 adds CRD Art. 6(1)(ea): a trader must say "that the price was personalised on the basis of automated decision-making". It has applied since 2022-05-28. EUR-Lex blocked the fetch, so this is from secondary copies seen 2026-12-08.
  - The Digital Fairness Act proposal, COM(2026) 1100, published 2026-11-11, "would introduce limits to profiling-based advertising and personalised pricing". It's a proposal and not yet law (https://www.europarl.europa.eu/legislative-train/package-consumer-protection/file-digital-fairness-act, updated 2026-11-20).
- US FTC.
  - The surveillance pricing 6(b) study found "a person's precise location or browser history can be frequently used to target individual consumers" (https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-surveillance-pricing-study-indicates-wide-range-personal-data-used-set-individualized-consumer, 2025-01-17).
  - Click-to-cancel: the 8th Circuit vacated the 2024 amendments on 2025-07-08. The FTC published an ANPRM on 2026-03-13. ROSCA and state auto-renewal laws still apply (https://www.ftc.gov/legal-library/browse/rules/negative-option-rule, seen 2026-12-08).
  - The Rule on Unfair or Deceptive Fees has applied since 2025-05-12, to live-event tickets and short-term lodging only (https://www.ftc.gov/news-events/news/press-releases/2025/05/ftc-rule-unfair-or-deceptive-fees-take-effect-may-12-2025).
- States.
  - New York GBL §349-a has been in effect since November 2025. It requires the label "THIS PRICE WAS SET BY AN ALGORITHM USING YOUR PERSONAL DATA" (law-firm alerts, 2026-03-17).
  - New York's One Fair Price Act passed both chambers in June 2026. Whether it was signed is unverified.
- Robinson-Patman. It covers commodities, not services (https://www.ftc.gov/advice-guidance/competition-guidance/guide-antitrust-laws/price-discrimination-robinson-patman-violations).

A sequential test, with no personal data, disclosed and with existing customers kept on their price, stays clear of all of the above. That's an inference, not legal advice. Take anything near a line to a lawyer and to the owner.

## Honest readiness signals

- A waitlist or price-interest page. It says plainly that it's a waitlist or asks what something is worth. It never takes a card, and it never looks like a checkout. readiness.mjs flags a priced page that leads to an undisclosed form.
- Checkout starts from Stripe, once a real checkout exists.
- Buyer conversations the owner logs in `config/conversations.json`, by date, kind and segment, with no names. Shelfwise example: `{ "date": "2026-12-01", "kind": "asked-price", "segment": "three-store chain" }`.

## Unit cost sources

| Provider | Kind | How | Needs |
|---|---|---|---|
| Anthropic | `anthropic-admin` | Admin API cost report (`/v1/organizations/cost_report`, amounts in cents) | an admin key, by env var name in `key_env` |
| OpenAI | `openai-admin` | `/v1/organization/costs` | an admin key, by env var name in `key_env` |
| GCP (Cloud Run, Firestore, Vertex) | `gcp-billing-export` | BigQuery billing export, read with `bq` | the export turned on; it only collects data from then on |
| A host whose billing only shows in a dashboard or connector | `receipt` | a saved billing response in `config/<file>` | a plan that exposes billing charges |

Attribute cost to a workflow by its share of logged traffic: for Shelfwise, `POST /mcp` requests against all requests on the same bill, with `volume_metric: "mcp-calls"` and `share_of_metric: "all-requests"`.
