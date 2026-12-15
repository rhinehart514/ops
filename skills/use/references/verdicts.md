# Verdicts: read them before designing, record them the moment they're given

Rubrics and model judges have never predicted the owner's verdict on a design. Their own past verdicts are the only reference that does. Load this before design work in a product repo (to read the log), whenever the owner reacts to how a screen looks or reads ("slop", "generic", "not wow", "this is it", "a lot better"), and when asked to review a screen against the log.

## The log

Each product repo keeps `design/verdicts/log.md` (`use.repo.verdicts`) and `design/verdicts/shots/`. Create both on the first verdict; don't create them otherwise. One entry per verdict, newest first, in the format already in the file. With no file yet, use:

```md
## 2026-12-08 · reorder list · reject · sketch
![](shots/2026-12-08-reorder-list.png)
> the owner's exact words
Shown: what was on screen, with the shot path. Reacted to: what they were really reacting to.
```

Another real-shaped entry:

```md
## 2026-12-01 · pricing page · reject
![](shots/2026-12-01-pricing.png)
> "this is generic, the plans look like every SaaS"
What he reacted to: three equal cards, stock feature checklist, no real usage numbers.
```

Both "Reacted to:" and "What he reacted to:" are read by the scripts.

- The heading is `date · screen · accept | reject | mixed | direction · sketch | material`: `material` for a built screen, `sketch` (or no stage) for a direction.
- Quote their words exactly. Never write a verdict they didn't give, and never upgrade "fine" to `accept`.
- "Reacted to" names the concrete thing on screen: content, data, layout, type, motion. Prefer content over geometry: rejects are usually about what a cell or row says, not its spacing.
- The screenshot is the rendered surface they judged, cropped to what they reacted to, saved under `shots/`.
- When one quote covers several moves, write which move each part of it is about. A mixed reaction can get two entries, one per part, each with its own crop. If you can't tell which part a quote is about, mark the moves `mixed` rather than copying one quote onto all of them, and ask (it's low confidence, [confidence.md](confidence.md)).
- Don't delete or rewrite entries. A newer verdict that contradicts an older one gets its own entry; the newer one wins.

## When the owner gives a verdict

Record it before doing anything else, in the repo the work is about. A reaction in conversation counts the same as one in the inbox. If the session isn't in that repo, find the repo from `use.repo.path`, else the product list in the global AGENTS.md or `$OPS_HOME/projects.json`. If there isn't one, say so in your reply.

- In a shared checkout (`use.repo.ref` set) never edit the working tree. Write the entry to `$OPS_HOME/presence/<id>/use-verdicts-pending.md` in the same format and put "verdict waiting to be copied into the repo log" under **Return to you**. `context.mjs`, `eval-use.mjs` and `material.mjs` read the pending file ahead of the log, so a pending verdict counts as precedent right away.
- Otherwise it goes in the next commit with the work it was about.
- Add the heading to the ledger's `use.shown` (and to the prediction's `verdict_heading`), so `eval-use.mjs` can count it. `eval-use.mjs <id> --reconcile` catches the ones that were missed; it applies only exact single matches and returns the rest to the owner.
- If the reaction teaches something beyond this screen, write a case ([cases.md](cases.md)).

## Before design work

1. Run `context.mjs` ([situation.md](situation.md)): it lists the verdicts for this screen and the newest of each label.
2. Open the screenshots of entries for the same kind of surface (landing, table, form, settings, empty state…), plus the 5 newest of each label.
3. Name in one line, citing the dated entries you opened, what the accepted ones share and what the rejects share. Build toward the first and away from the second.
4. Check what's live against the newest accepted direction for this screen. If they differ, that's drift: say it first, and ask whether the accepted direction still holds.

With no log yet, say so and proceed as usual: the default taste is in effect ([predict.md](predict.md)).

## Reviewing a screen against the log

Use a fresh-context reviewer (a subagent that didn't build the screen). It renders the real page with real data at 390, 1440 and 1920 px wide, compares each against the log, and returns flags: "looks like reject 2026-11-19 (KPI cards with no real numbers)". It never approves. The owner does, and their reaction becomes the next entry.

## Keep it honest

- Don't turn verdicts into a rubric or a score. Once a repo has 30 or more entries per label, testing a judge against held-out entries becomes possible, but that's a separate decision for the owner.
- `taste.mjs reactions --write` compiles every product's log into the private `$OPS_HOME/taste/reactions.md`, read alongside the taste in effect. It's a copy of the owner's words, not a summary of them.
