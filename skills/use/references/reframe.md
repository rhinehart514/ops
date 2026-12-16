# Reframe: the words that change what gets proposed

Read this at the start of every review, direction set and build. Each word names a trap or a move. Use a word only where it changes a finding or a move; never decorate a review with them.

Learned 2026-12-16 from a blind A/B on two screens of a live product: reviews that carried these words were more ambitious and easier to decide on (blind judges picked them on ambition 4 of 4 times), but on one screen the boldest move broke the owner's own rules (blue fills, a stat block over a list) and lost. **The taste in effect wins every tie between ambition and taste.** Separately, on the list screen every move in both arms reused the page's existing rows: none cut a region or pulled a part from outside the repo. That is the trap the first block below exists for.

## Getting out of the current screen

| Word | What it means | What it makes you do |
|---|---|---|
| **Local optimum** ([hill climbing](https://en.wikipedia.org/wiki/Hill_climbing)) | Improving only by small changes to what exists finds the nearest peak, not the best one. | Rearranging today's components is hill climbing. At least one move leaves the current component set: it cuts a region outright or pulls a part the repo doesn't have. |
| **Subtractive change** ([Adams et al., Nature 2021](https://www.nature.com/articles/s41586-021-03380-y)) | People systematically overlook removing things as a fix and default to adding. | Name the cut before any add. Every review asks "what goes?" first ([craft/less.md](craft/less.md)). |
| **Chesterton's fence** ([source](https://en.wikipedia.org/wiki/G._K._Chesterton%27s_fence)) | Before removing something, know why it was put there. | Each cut names what the part did and who used it. A cut that loses a capability is wrong, not bold. |
| **Make-or-buy** ([source](https://en.wikipedia.org/wiki/Make-or-buy_decision)) | Decide per part whether to build it or take it from outside, on cost and quality. | The parts list says, for the lead part and any part the blind read calls generic: ours, or which library, and why. |
| **Not invented here** ([source](https://en.wikipedia.org/wiki/Not_invented_here)) | Preferring your own build over a better outside one. | "We already have a table" is not a reason. Compare the repo's part with the specialist library for the job. |
| **Best of breed** ([source](https://en.wikipedia.org/wiki/Best_of_breed)) | Pick the specialist for each job instead of one kit for everything. | Name the library that is best at this job (a list of thousands of rows wants a virtualizer like [TanStack Virtual](https://tanstack.com/virtual/latest), a map wants a map library), not the kit's generic part. |
| **Headless primitives** ([Radix](https://www.radix-ui.com/primitives/docs/overview/introduction)) | Unstyled components that ship the behaviour and accessibility, with no look. | Pull behaviour from outside, keep the look in our tokens. This is how a new library doesn't break the taste. |
| **Open code** ([shadcn](https://ui.shadcn.com/docs)) and **registry namespaces** ([docs](https://ui.shadcn.com/docs/registry/namespace)) | Components are copied into the repo as source you own; namespaced registries let one CLI pull from many third-party catalogs. | Pull from any registry, then own and adapt the source. No lock-in excuse for staying inside our kit. |
| **Strangler fig** ([Fowler](https://martinfowler.com/bliki/StranglerFigApplication.html)) | Replace an old part by growing the new one around it, a screen at a time, then delete the old. | A pulled part ships on one screen first; the old one is deleted once its last caller moves. |

## Judging candidates

| Word | What it means | What it makes you do |
|---|---|---|
| **Mode collapse** ([Verbalized Sampling](https://arxiv.org/abs/2510.01171)) | Models drift to the most typical answer; "generic" is the screen at its category's mode. | Before converging, sample directions with an estimated chance of accept each, and keep a low-probability one. |
| **Pairwise preference** ([Christiano et al.](https://arxiv.org/abs/1706.03741)) | "A or B" is judged more reliably than a score. | Show moves as pairs the owner picks between. |
| **2AFC** ([source](https://en.wikipedia.org/wiki/Two-alternative_forced_choice)) | Two unlabeled options, forced pick; 50% picked as the shipped product is parity. | This is what the blind read measures ([material.md](material.md)). |
| **Single focal point** ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)) | Hierarchy guides the eye to the most important element. | Name the one dominant element per viewport. |
| **Data-ink ratio** ([source](https://en.wikipedia.org/wiki/Data-ink_ratio)) | The share of the screen that carries information. | Replace sentences with numbers, imagery or live components. |
| **Ratio decidendi** ([source](https://en.wikipedia.org/wiki/Ratio_decidendi)) | The reason behind a ruling, not its incidental details. | Apply a past verdict's reason, not its surface. |
| **Goodhart's law** ([source](https://en.wikipedia.org/wiki/Goodhart%27s_law)) | A measure that becomes the target stops measuring. | The owner's taste stands in for "a stranger wants this"; keep the cold read and real finishes beside it. |

## Before pulling a library

- Check the API at the repo's version in current docs (Context7) ([stack.md](stack.md)).
- Health: maintained, more than one maintainer ([bus factor](https://en.wikipedia.org/wiki/Bus_factor)), an [OpenSSF Scorecard](https://scorecard.dev/) you'd accept, a license the product can ship.
- Weight: what it adds to the page against a [performance budget](https://web.dev/articles/performance-budgets-101). A heavy library for one small part is a cost to name.
- Theme it to our tokens before it reaches the owner. Two visual languages on one screen fails **Coherent**.
