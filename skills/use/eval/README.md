# Measuring `use`

These scripts score the skill against what its owner actually said, not against its own rules. Everything they write holds the owner's words and screenshots, so point `--out` and `--dir` at a private folder (`$OPS_HOME/evals/use/<date>/`), never this repo.

## From the session logs

```bash
D=$OPS_HOME/evals/use/$(date +%F); mkdir -p $D
node runs.mjs --out=$D/runs.json                                     # every /use run: steps, scripts, references, evidence, tokens, time, the owner's next message
node reactions.mjs --runs=$D/runs.json --out=$D/reactions.json       # what each run showed, and accept / partial / reject / redirect from the next message
node steps.mjs --runs=$D/runs.json --reactions=$D/reactions.json --out=$D/steps.json   # each step: did, skipped and said so, skipped silently, or claimed without evidence
node rates.mjs --runs=$D/runs.json --reactions=$D/reactions.json [--hand=$D/hand-labels.json] --json=$D/rates.json    # rates, costs, parts no run used
node gates.mjs --runs=$D/runs.json --reactions=$D/reactions.json --out=$D/gates.json   # each blind and cold read, tied to its run and the owner's next message
```

Check the labels before trusting a rate. A merge notice, a relay from another agent and a context-reset summary all look like replies; put corrections in `hand-labels.json` (`{ "<run uuid>": { "reaction": "none", "why": "…" } }`).

## Against held-out verdicts

```bash
node verdicts.mjs --log=<product>:<repo>/design/verdicts/log.md [--log=…] --out=$D/verdicts.json   # screens with shots; every third by date is held out
node leak.mjs --verdicts=$D/verdicts.json --skill=.. --out=$D/leak.json                             # verdicts the skill's own text already encodes
# A plugin copy per arm (the current skill, a variant), cases inside each:
node cases.mjs --verdicts=$D/verdicts.json --logs=<product>:<log.md>,… --dir=<plugin copy>/evals-use --split=heldout
cd <plugin copy> && claude plugin eval . --eval-dir evals-use --runs 3 --model <the model you run> --judge-model sonnet --no-publish --json $D/<arm>.json
node score.mjs --arm=full:$D/full.json:with --arm=none:$D/full.json:without --arm=variant:$D/variant.json:with --verdicts=$D/verdicts.json --leakfile=$D/leak.json
```

Each case gives the agent the screen and the verdict log cut to the days before it, asks for the owner's reaction (accept, mixed or reject) and the three things he'd say, and grades the verdict exactly and the reasons against what he singled out. It measures judgment on a screenshot, not building. Read results by screen, not by run: runs on one screen rarely disagree.

## 2026-12-16, the first measurement

- 149 runs from 80 session files, 139 on products. The owner judged what was shown in 31. Steps were skipped far more than faked: the parts list 90% skipped silently, the blind read 76%, the written situation 52%; claims without evidence were 3% or less on every step.
- 24 judged screens across two products, 3 arms, 3 runs each (plus 5 runs on the 8 held out). Screens with the right verdict: current 8/24, trimmed main file 8/24, no skill 8/24. Reasons naming what the owner singled out: 16/24, 16/24, 15/24. Cost per review run: $0.238, $0.206, $0.137.
- 16 of the 24 verdicts are already written into the skill's references, and the skill still didn't beat no skill on them.
- Every arm hedges: about three in four predictions say "mixed"; accepted screens were predicted accepted in 5 of 81 runs.
- Blind parity never passed a whole screen (0 of 29 runs) and failed a screen the owner accepted that day. A cold reader's preference matched the owner's pick in 6 of 12 known pairs.
