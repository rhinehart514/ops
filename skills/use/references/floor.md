# Step 6: the floor

The floor must pass before anything reaches the owner, and it adds nothing to the score. A screen that passes every line below can still be generic: a gate can pass through a run of rejections in a row, because it was never what was being judged.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/floor.mjs" <id>
```

## What it checks

- **Lint.** The repo's own design-system lint: oxlint (with a design-system plugin such as `outtrue`) through `-f json`, or the repo's ESLint with `-f json`. For a shared checkout it reads the committed baseline instead, via `git show <ref>:<path>`, and shows how that baseline changed over `git log`. The source is `use.floor.lint`. The score counts only what the repo's own tool reports.
- **Index sync.** The component files on disk under the configured folders are compared with the index file (`COMPONENTS.md`, `components/INDEX.md`). It reports files missing from the index and index paths whose file is gone.
- **Five states, by hand.** Every screen and pattern you touched handles empty, loading, error, long or huge data, and a phone width. Empty and error get different words and actions. Use the repo's gallery (a dev route or Storybook) when it has one.
- **Keyboard.** `look.mjs` records the trail. You must be able to reach the first action, see focus at every stop, close what opened with Esc, and not lose focus behind an overlay.
- **Motion.** Motion carries meaning or it doesn't happen. Keyboard actions and anything seen a hundred times a day don't animate. 150 to 200 ms for small UI changes (open, close, a count changing), with custom ease-out curves for entering and exiting. Animate transform and opacity only, with no layout shift. Reduced motion keeps fades and drops movement. Drags follow the hand with no easing. Exact curves, durations and press and popover rules are in the motion lens ([craft/lenses.md](craft/lenses.md)). `look.mjs` reports layout shift.
- **Escalation triggers.** These fail the floor on sight (they're `better-interface`'s triggers): a control with no accessible name, no visible focus, a pointer-only path, motion that ignores reduced motion, clipping at 320px or 200% zoom, a failing contrast pair, meaning carried by colour alone, a destructive action with no confirmation or undo, truncation with no way to the full value, an error with no way to recover.

## How the system is built

These are the rules a change must leave true. Where the repo's `DESIGN.md` is stricter, the repo wins.

- **Two levels, one direction.** Primitives know nothing about the product. Patterns and composites are built from them. Imports go down only. A component moves down to the primitives once a second screen needs it.
- **className places, props restyle.** On a primitive, `className` handles placement only (margin, size, position, grid or flex placement). Anything that changes how it looks is a typed prop with a closed set of values.
- **Raw tokens, semantic tokens.** Raw tokens hold values (`gray-1` to `gray-12`). Semantic tokens say when to use them (`text-muted`). Components use semantic tokens only. No raw colours, and no arbitrary lengths where the scale has a step.
- **Rules name the mistake and the fix.** Write "Not X, use Y", with any exceptions. Never "avoid" or "prefer".
- **No hand-rolled primitives.** No raw `<button>`, `<input>` or `fixed inset-0` overlay outside the primitives. Use or extend the existing one.
- **No `any`.** Use a type, a discriminated union for exclusive states, or `unknown` plus a check.
- **Broken twice, then linted.** The second time a rule is broken, it becomes a lint rule whose message names the replacement.
- **Docs in the same PR.** A change to a component, token or rule updates its index line, `DESIGN.md` or `COMPONENTS.md`, and every rule that names it. The template is `assets/component-index.template.md`.

## If the repo has no design lint yet

`outtrue` is an oxlint JS plugin with rules named `design-system/*`. Read its README in the installed version before configuring it, because the rule list grows. Adopt it in this order, and add a rung only once the repo has what the rung checks:

1. `no-raw-values`, `layout-only-classname`, `one-way-imports`
2. `no-rebuilt-primitives` with each element mapped to its replacement, and `semantic-tokens-only` plus `known-tokens` once semantic tokens exist
3. `index-in-sync` once there's an index, `closed-variants`, `complete-composition`
4. The rest, as each one starts catching real mistakes.

Record existing debt as a per-file baseline (`outtrue-baseline` reads `oxlint -f json`) so the count can only go down. Never edit a baseline to get green.
