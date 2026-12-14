# The ops standard

What every skill in this family does, so a new one is a page of judgment on top of shared rules instead of a fresh set of mistakes. A skill that can't meet this doesn't join.

## The family

Each skill owns one stage, from what the product should be to how it reaches people and keeps them. Together they cover the path end to end.

| Stage | Skill | Ledger block | Outside scoreboard |
|---|---|---|---|
| Worth building | `prd` | `prd` | The owner's accept, reject and defer calls on each move, then the building skill's own KEEP or KILL verdict on it, and net surface (routes, core-flow steps, fields) counted from the repo and a live walk |
| Found by search | `seo` | `site` | Search Console, live-page checks, experiments against unchanged pages |
| Named by AI | `geo` | `items` | Answer panel (who gets named, which pages get cited), footprint checks, agent search score against what agents pick instead, ASO score against ranking peers |
| Used by agents | `aao` | `agent` | Real agents running real tasks on the live server, server usage logs |
| Converted on arrival | `cro` | `conversion` | Stranger runs in a cold browser, funnel counts from the product's own sources |
| Spread by users | `plg` | `plg` | Link previews and cold recipient loads, counts of shared links opened |
| Reached on purpose | `out` | `out` | Deliverability checks, replies and activations credited to the signals that triggered them |
| Paid for | `mon` | `mon` | Stripe or the product's billing tables (aggregates), provider billing per workflow, pricing pages in a cold browser |
| Kept coming back | `ret` | `ret` | Re-entry links in a cold browser, return loops proven fired from their logs, returning users and agents counted from the product's own database and logs |
| Worth using | `use` | `use` | The owner's accept and reject reactions in the repo's design verdicts log, cold reads by a reader with no context, prediction hit rate, `cro`'s finish rate, clicks and seconds on changed screens |

Boundaries: what should exist (cut, merge, wedge, new capability) is `prd`, which never edits product code and hands accepted moves to the skill that builds them. On-site pages and indexing are `seo`. Third-party mentions and directories are `geo`. Anything an agent calls is `aao`. What happens after someone arrives is `cro`. Anything one user makes for another person is `plg`. Anything the owner sends to someone who didn't ask is `out`. What gets charged, who pays and when the paywall appears is `mon`, and it never prices anything the product promised free. Existing users and their agents coming back to do the core job again is `ret`: `cro` ends at the first win, `plg` pulls in new people, and "what changed since" tools stay `aao`'s. `cro` asks whether a stranger can finish the job; `use` owns how the screens and the design system are built and how they feel, and `cro` hands `use` the stalls a UI causes. When an opening belongs to another skill, write it to `opportunities` tagged with that skill. Don't build it.

## Earning a place

A new skill joins only if all of these hold:

1. It owns a stage none of the others cover, in one sentence.
2. Its score comes from outside the agent: a log, an API, a live check, a real agent or a person's action. If the only way to fill a number is to type it in, the skill isn't ready.
3. It works for every product type in the matrix below, or marks a type `n/a` with a reason. It never pretends.
4. It reads at least one other skill's block, and at least one other skill can use what it writes.
5. It has a readiness mode that does useful work at zero traffic, and a loop mode that judges on real counts once they exist.
6. It ran once on a real product before joining, and its gotchas come from that run.
7. It's proactive. Every run hunts for new openings from named outside sources, not only fixes what broke, and it runs on a schedule without being asked.

## Hunting for openings

Fixing breakage keeps a product where it is. The hunt is what moves it, so it runs every time, and once the checklist is done it is the whole run.

- Each skill names its sources: the places where demand shows up before anyone files a ticket. `seo` reads search queries with no page, `geo` reads what engines cite instead of us, `aao` reads what agents ask that our tools can't answer, `cro` reads entry pages where visitors stall, `plg` reads what peers make shareable, `ret` reads what retained users do and what the product computes but tells nobody, `mon` reads where value and cost concentrate across the other blocks, `out` reads stacked signals on accounts, and `prd` reads the gaps between the other blocks, the manual effort in a live walk and new capabilities (APIs, datasets, MCP servers, model releases). Look for what people want that the product doesn't do yet, not only for defects.
- Read the other skills' blocks first. The best openings usually sit between two skills: a query `seo` found, a prompt `geo` lost, a call `aao` saw come back empty.
- Look at rivals on a schedule (monthly by default): what they ship, how their first minute works, which tactics we lack.
- Every opening carries a receipt and is ranked by reach divided by effort. Keep the top 5 `open`, mark the rest `dropped` with a reason, and never re-propose a dropped one.
- An opening that belongs to another skill goes to `opportunities` tagged with that skill.
- If a hunt finds nothing, the run says "none found" and lists the sources it checked. Silence isn't a result.
- Each skill also checks once a month for new surfaces in its stage (new directories, new agent clients, new channels, new studies) and adds what's real to its playbook with a source and date.

## Product types

Set `type` once per product in the ledger. Every skill's checklist has a column per type.

| Type | Core job a visitor does | Typical signals worth acting on |
|---|---|---|
| `software` | sign up and do the first real task | a company hiring for the job the product does, a public complaint about a rival, a stack change |
| `local` | call, book or visit | a new location, a bad review streak, a listing with wrong hours, an inspection or permit filing |
| `content` | read, subscribe, return | a question with no good answer, a topic spiking in search, a source citing stale data |
| `listings` | find a listing and act on it (apply, buy, attend) | new supply that isn't listed yet, demand queries with no listing, a source that stopped publishing |
| `consumer-app` | install and come back | a community asking for the use case, a rival's store reviews turning, a seasonal spike |

## The ledger contract

- One file per product: `$OPS_HOME/presence/<id>.json`. One block per skill. A skill writes only its own block and `opportunities`.
- Write it by reading, changing your block and writing it back. Never rewrite the file from memory. Other sessions may hold edits.
- Every block has `items` (the checklist, each `todo | in-pr | kit-ready | waiting-owner | held | done | n/a` with `date` and `note`) and either `experiments` or `bets` (`out` keeps its bet on each of its `plays`), each with a before, an after and a verdict.
- `done` means checked live, with the URL or run file that shows it. Never from memory.
- Run files are dated: `$OPS_HOME/presence/<id>/<skill>-<kind>-<date>.json` (the first skills use their run's name alone, as in `panel-`, `suite-`, `stranger-` and `funnel-<date>.json`). A second run that day gets `-2`.
- Counts are aggregate. No names, emails, IP addresses or user ids in any file.

## Evidence

- Every claim in a playbook carries a source and a date. A claim older than 90 days gets re-checked before it drives a decision.
- Every opening and every bet carries a receipt: the URL, a short quote or a saved copy, and the date seen. A page answering 200 proves it exists, not what it shows. A 403 from a bot-blocking site is "unknown", not dead.
- No industry benchmarks as a scoreboard. Compare the product with itself (before and after, changed against unchanged) and with rivals you actually inspected.
- Measure what renders. Use a real browser for anything a person sees, and never count `<input>` tags in raw HTML. Use a real agent for anything an agent does.

## Verdicts

- Every change is an experiment or a bet, with a before, a pass bar (`metric`, `min_count`), a source for that metric, and a `kill_date` 14 to 30 days out.
- The verdict comes from a script reading the real source, never from a number an agent typed.
- Below the minimum sample the verdict is `inconclusive`. The defaults are 100 exposures and 10 conversions per window for funnels, and 3 runs per agent or device for suites and stranger runs. A skill may set stricter ones.
- Compare against what didn't change over the same dates, so seasonality and launches don't read as wins.
- `kept`, `harmed` or `inconclusive`. Roll back only a clear harm or a broken flow, never noise.

## Trust

| Action | Product the agent may merge (`owner: self`) | Anyone else's product (`owner: other`) |
|---|---|---|
| Ledger writes, run files, research, kits and drafts | the agent's | the agent's |
| Bug fixes and mechanical fixes with tests | the agent's, through the repo's release gate, then checked on prod | a PR |
| New surfaces, removing or renaming anything people or agents depend on | the owner's, with evidence in the inbox | the owner's |
| Gates, auth, pricing, data shape, release switches, privacy (what a link preview reveals) | the owner's | the owner's |
| Anything that posts publicly, creates an account, emails or messages a person, or spends money | the owner's, always. Skills prepare it; a person sends it | the owner's |

## The inbox

One file per run day, `$OPS_HOME/reports/<date>/INBOX.md`, with one section per skill. Each section has three parts: decisions (`- [ ]` lines, each with the exact action and the minutes it takes, cheapest first), shipped (change, prod check, experiment id), and movement (this run against the last). Nothing that needs a person lives only in a chat transcript.

## Safety

- Create a skill with `node lib/family.mjs new`, which refuses an existing path, and land it only when `node lib/family.mjs check` passes.
- Before creating a skill, check that nothing already lives at its path. Never overwrite an existing skill, even one that looks unused.
- Read a file before publishing or sending it anywhere.
- Never print a key. Mask anything key-shaped in output.
- Browser work happens in a browser the skill launches itself, never in the owner's signed-in windows.
- Test agents and stranger runs get an empty directory and no access to the owner's files, instructions or apps. If one reads the local disk, the run fails.

## What went wrong before, so it doesn't again

Drafts of these skills kept repeating the same mistakes. Each is now a rule above.

- A pass bar filled from a count no script measured.
- Counting form fields with a regex over server HTML, which misses everything rendered in the browser.
- Invented paths and fields (`site_url`, `seo/inbox.md`) instead of the ledger's real ones.
- A base URL built from a domain with no scheme, so every check failed.
- Grading against unsourced industry benchmarks.
- Auto-reverting on a handful of visitors.
- Overwriting an existing third-party skill with the same name.
- A test agent answering from the owner's local checkout instead of the product.
- A grader failing correct answers because it was shown too little of the evidence.
