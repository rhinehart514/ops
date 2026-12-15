# The cold read

A reader with no context sees one screenshot at a time, never the repo, the brief or the product's name unless the page shows it. Each shot (each device, each direction) gets its own independent read, never one answer across several images. It answers:

1. What did you notice first, and what next?
2. What is this page for?
3. What is the main thing it offers you?
4. What would you do first?
5. What other ways do you see to do the same thing?
6. What do you expect to happen next?

With two options, a separate run after the independent reads asks which it would pick for the job, and why.

A separate judge, which also has no repo, compares the answers with what the builder meant (on the screen in the ledger's `use.core_screens`) and scores each on its own, `yes`, `partial`, `no` or `incomplete`, with one sentence:

- **Purpose**, against `intent`.
- **Priority**: did it name `lead_capability` as the main thing? `incomplete` when none is written.
- **First move**, against `first_action`.
- **Discoverability**: did it see the `alternatives`? `incomplete` when none are written.

A dimension is `yes` when more than half the reads say yes, `no` when more than half say no, and `incomplete` in between. A screen can score yes on purpose and no on priority: the person understood the page and missed the thing that makes it different. That's the composition failing, and the split shows it.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/coldread.mjs" <id> --screen=<screen-id> --shots=<a.jpg,b.jpg> [--compare=<c.jpg,d.jpg>] [--runs=3] [--label=before|after]
```

- The reader runs through `claude -p` in an empty folder holding only copies of the shots. It gets only the Read tool, no settings, no MCP, and a neutral system prompt. A run that reads any file outside that folder fails.
- Three runs per screen. A single run is noise.
- The run file stores the shots, the reader's words, the judge's verdict and the intent it was judged against.
- With `--compare`, the preference run comes after the independent reads, and the order of A and B is swapped on alternate runs so position doesn't decide.

What it's for: catching a screen whose purpose, lead or first step only the builder can see. What it isn't: a taste score. A screen can be read perfectly and still be generic. The owner decides that, not the reader.

Write `intent` as one purpose and one first action, in plain words. An intent that lists two first actions, or features the screen needn't name, costs the reader marks it didn't earn.

Record the before read when you start on a screen, and the after read when the change is ready. `eval-use.mjs` compares the two.
