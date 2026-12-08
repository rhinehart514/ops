# Step 7: lock what won, remember what was learned

## Lock

When a pattern wins (the owner accepts it, or the cold read and `cro` numbers hold up), make it the easy path for the next agent:

- A design decision becomes a typed prop with a closed set of values on the component.
- A value becomes a semantic token.
- A new component gets its index line, saying when to use it and when to use its neighbour instead.
- A mistake made twice becomes a lint rule whose message names the replacement.

## Remember: cases, not rules

When a reaction teaches something beyond this one screen, write a case, never a new ban or checklist line. Rules strip things out and drift into generic. Precedent keeps the situation that made the call right.

Cases live in the product repo at `<use.repo.cases>/<slug>.md` (default `design/cases/`), with an `INDEX.md` table of situation and question. Write one only when the owner has reacted.

```md
# <short title in plain words>
<product> · <date(s)> · <screen and how it was made> · <reject / accept / rejected then accepted>

**Situation.** Who arrives, how often, what they came to do.
**Shown.** What was on screen, concretely, with the image path.
**The owner's words.** Exact quotes, with times.
**What was going on.** What they were really reacting to, and what we got wrong.
**What would have caught it.** One check you could run next time.
**The question it leaves.** One question to ask on the next similar screen.
```

Before designing, read the two to four cases whose situation is closest to yours. Read the situation, not the conclusion, because a newer case for a different situation can point the other way.
