# Step 5: the cold read

A reader with no context sees only the screenshots, never the repo, the brief or the product's name unless the page shows it. It answers three questions:

1. What is this for?
2. What would you do first?
3. With two options: which would you pick for the job, and why?

A separate judge, which also has no repo, compares the answer with what the builder meant (`intent` and `first_action` on the screen in the ledger's `use.core_screens`) and returns `yes`, `partial` or `no` with one sentence.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/coldread.mjs" <id> --screen=<screen-id> --shots=<a.jpg,b.jpg> [--compare=<c.jpg,d.jpg>] [--runs=3] [--label=before|after]
```

- The reader runs through `claude -p` in an empty folder holding only copies of the shots. It gets only the Read tool, no settings, no MCP, and a neutral system prompt. A run that reads any file outside that folder fails.
- Three runs per screen. A single run is noise.
- The run file stores the shots, the reader's words, the judge's verdict and the intent it was judged against.
- With `--compare`, the order of A and B is swapped on alternate runs so position doesn't decide.

What it's for: catching a screen whose purpose or first step only the builder can see. What it isn't: a taste score. A screen can be read perfectly and still be generic. The owner decides that, not the reader.

Write `intent` as one purpose and one first action, in plain words. An intent that lists two first actions, or features the screen needn't name, costs the reader marks it didn't earn.

Record the before read when you start on a screen, and the after read when the change is ready. `eval-use.mjs` compares the two.
