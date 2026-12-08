---
name: ask
description: The front door to the ops family. Use for any question about growing or improving a product when it isn't obvious which skill to run ("what should I do next", "why isn't this working", "how do we get more users", "is this good"). Picks one skill from the family and hands off. Routes only to seo, geo, aao, cro, plg, ret, mon, out and use.
---

# ask

Pick the one family skill that owns the question, say which in one line, and run it. Don't answer from general knowledge, and never route outside the family.

| The question is about | Skill |
|---|---|
| Being found in search, pages, indexing, Search Console | `seo` |
| Being named by ChatGPT, Claude, Perplexity or Google AI; listings and directories | `geo` |
| Whether agents can use the product's MCP server or API | `aao` |
| Visitors who arrive and don't finish the core job | `cro` |
| Users bringing in new people: sharing, invites, link previews | `plg` |
| Users and their agents coming back | `ret` |
| What to charge, who pays, where the paywall goes | `mon` |
| Reaching organizations who didn't ask | `out` |
| How a screen looks, reads or feels, and its copy | `use` |

- Vague ("what next?"): read the product's ledger at `$OPS_HOME/presence/<id>.json` and route to the skill whose block is emptiest or has the oldest open opening.
- Two skills fit: run the one earlier in the path (found, named, used, converted, spread, kept, paid, reached), then name the second.
- Nothing fits: say so in one line and stop.
