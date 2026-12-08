# Grounding in the stack

Before writing code that uses a UI library, read the exact version from the repo's `package.json` (and the lockfile when it's a range), then look its API up in current docs for that version (Context7, or the library's own docs). Don't trust this page over the docs. It records what was true on the date given, so you know what to check.

Verified 2026-12-08:

| Thing | What was checked | Source |
|---|---|---|
| Base UI | The package is `@base-ui/react` (1.9.0). Components take a `render` prop (an element or a function of props and state) to replace or compose the rendered element, and `useRender` gives your own components the same prop. `Button` has `nativeButton` for when the render target isn't a `<button>` | Base UI docs, v1.9.0 |
| Tailwind v4 | Tokens live in CSS in an `@theme { --color-…; --font-…; --spacing: … }` block after `@import "tailwindcss"`, not in `tailwind.config.js`. `--*: initial` clears the defaults | Tailwind CSS docs |
| Motion | The package is `motion`, imported from `motion/react` for React (13.x and 14.x). `useReducedMotion()` reads the user's setting. `<MotionConfig reducedMotion="user">` turns off transform and layout animations site-wide and keeps opacity | motion.dev docs |
| oxlint | `-f, --format` accepts `agent`, `json`, `stylish`, `github` and others | `oxlint --help`, 1.95.0 |
| outtrue | 0.1.3 ships the `outtrue-baseline` bin and `configs/recommended.json` | the package's `package.json` |

When something here is more than 90 days old, check it again before it drives a decision, and update the row with the new date.
