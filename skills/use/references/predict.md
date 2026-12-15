# Taste in effect, your own model, and predictions

## Which taste is in effect

Read these before judging or proposing anything. Later sources are more specific and win where they disagree.

1. **The default**: [taste.md](taste.md) and [voice.md](voice.md) in this skill.
2. **Your own model**, when it exists: `$OPS_HOME/taste/` (or the folder `OPS_TASTE` names). Its `taste.md` replaces the default `taste.md`, and its `voice.md` replaces the default `voice.md`, file by file. A file you haven't written yet falls back to the default. `reactions.md` is different: it's generated from every product's verdict log (`taste.mjs reactions --write`), replaces nothing, and is read alongside whichever taste is in effect as dated precedent.
3. **The product's own precedent**: the repo's verdict log (`use.repo.verdicts`, default `design/verdicts/log.md`) and its cases (`design/cases/`), then the repo's `DESIGN.md`. For the same kind of screen, the newest dated reaction wins.

`eval-use.mjs` and `context.mjs` print which taste files are in effect on every run.

Your taste folder is private. It holds your own words about real screens, and it never goes into a product repo or a public file. Cite entries from it in the inbox and in predictions, but don't paste it anywhere.

## Building your own

The default is one designer's taste. Yours will predict your reactions better within a few weeks. Build it from your reactions as they happen, not from a list of what you think you like:

- `taste.md`: one line per reaction, grouped by kind of screen. The date, the screen, accept or reject, your words, and what on screen you were reacting to. When several lines agree, write the pattern above them as a principle with the situation it fits, and keep the lines. When two disagree, write down when each side applies. That's the most useful part.
- `voice.md`: words you cut or rejected, words you use for your own products, and how you label things, each with a date.
- `references.md`: every product or page you pointed at, with the date and what about it you meant (its composition, its interaction or its material).
- `predictions.log`: the log below.

Don't summarize reactions into bans. "No cards" gets applied where cards were right. A dated reaction carries its situation with it.

## Predictions

Every taste-led move `use` brings the owner carries a prediction made before they see it. Two places hold them:

- The ledger's `use.predictions`, resolved from the verdict log entry the prediction names, never from memory:

  ```json
  { "id": "use-p-001", "date": "2026-12-08", "screen": "reorder-list", "move": "direction | reference | copy", "what": "one line",
    "rests_on": ["taste #7 weight means something", "verdict log: <heading>"], "predicted": "accept | reject",
    "conf": "high | medium | low", "why": "one line", "verdict_heading": null }
  ```

- Optionally, your private `$OPS_HOME/taste/predictions.log`, one line per prediction, across products:

  ```
  2026-12-08 | shelfwise | use-p-001 | predicted=accept | conf=high | rests_on=taste#7 | shown=<shot path> | outcome=accept
  ```

  `outcome` is `accept`, `reject`, `mixed` or `none` (no reaction in the session; it doesn't count either way). Anything you add after the fields, such as the owner's words, stays in your file. The script reads only the fields.

Confidence: high means three or more precedents, the latest recent. Medium means two, or older ones. Low means seen once.

`eval-use.mjs` reports the hit rate overall and by confidence: of resolved predictions, how many came out as predicted. Once a month, look at which principles keep predicting wrong. A principle that keeps missing is stale: rewrite it with the new reaction as a dated change, and keep the history.

A good move predicts `accept` and is a surprise. A safe move the owner would obviously accept teaches nothing.

Keep the log honest, or the hit rate means nothing:

- Take a side. Aim for at least one in four predictions being something other than `accept`; the stretch direction ([aim.md](aim.md)) usually is. `eval-use.mjs` reports the share as a stat, and a one-sided log lowers the confidence of the hit rate rather than failing anything.
- One id per move, never reused. Check the log's last id before writing. A prediction in both the ledger and `predictions.log` is counted once, by id.
- Resolve each move from the owner's words about that move. One quote that covers three moves resolves only the moves it names; the rest stay unresolved. `eval-use.mjs --reconcile` resolves only exact single matches; anything else is a question for the owner.
- Predict the stage too. A sketch accept doesn't predict a material accept ([material.md](material.md)).

What isn't a prediction: obeying `DESIGN.md` (that's the floor), or copying a reference's surface (taste #5).

Don't use a prediction to argue. When the owner rejects one, their words are the new precedent.
