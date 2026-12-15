# Problem-first: see it, find it in the code, hold it to the frontier, change whatever it takes

The loop starts from a direction. This mode starts from a problem you can see: the list jumps, the onboarding sends everyone to the wrong place, the team screens don't exist, the whole product reads like a draft. It's for work that is usually not small: a pattern rebuilt, a region re-laid, a dependency added or swapped, a layer of the system redone.

Run it on one problem (`use <id> <the problem in a sentence>`) or on the whole product (`use <id> problem-first`). The whole-product run is the diligence read in section 1. Every problem in it then goes through sections 2 to 6.

## Before anything: what's live, and what you can see

- **Find the code that's live.** Production often isn't the local checkout. Find the deployed commit (the host's latest production deployment, else `origin/main`) and read code at that ref with `git show <ref>:<path>`. Say which ref in the run file.
- **No ledger yet is fine.** The mode runs without a `use` block. To get `look.mjs` receipts, first write a minimal block with `core_screens` (`ledger.mjs <id> --create --domain=<d>`, then `--merge`); otherwise shoot with the browser tools and say `look.mjs` didn't run.
- **Signed-in problems.** Never make accounts on production. Reproduce on a throwaway local or preview build, else rest on dated earlier shots plus the code, and mark the memo `Seen from: code + <date> shots`. That's weaker proof, so the memo says so.

## The stance: the founder who just bought it

Read the product the way a founder-investor reads a company they've just backed: "Yes, this is the product we backed. And we're going to change a lot of it." Two halves, both required:

- **Name the thesis, and keep it.** The thesis is what makes the product itself: the person it's for, the job, the data or material only it has, its one signature part, its voice. Write it in five lines or fewer, from the situation and the verdict log. It's the only thing that doesn't move without the owner.
- **Everything else is open to propose.** Layout, flows, routes, components, tokens, layers, dependencies, the state model, the copy, the parts of the stack the UI stands on. The default answer to "should this change?" is "what would it buy, and what would it cost?", never "it's already there." Something stays only because it serves the thesis better than the frontier alternative, not because it works or because rewriting it is work.

Recorded owner decisions (the verdict log, the product doc, `DESIGN.md`, each dated) are kept by default too. Reopening one is allowed, but it becomes an owner decision in the memo, with the evidence that it's wrong.

Don't shrink the size of a change to make it easier to execute. If the honest answer is "this region is wrong and the component under it is wrong too", say that, size it, and slice the work. Never quietly turn it into a token tweak. Don't inflate it either: size each slice to the evidence, and hold a later slice behind a signal ("the members table waits until one real team joins") instead of building it on faith. Keep what works when there's no evidence the replacement is better. Being willing to change anything is not the same as wanting to.

## 1. The diligence read (whole-product runs)

One page, written before any fix:

```md
## <product> · diligence · <date>
Thesis (keep): <≤5 lines: who, the job, what only we have, the signature part, the voice>
Strong (keep, and say why): <what already serves the thesis at the frontier's level>
Must change, ranked: <problem · the layer it lives in · scale · what it buys the person>
What it would take: <slices in order, hours each, dependencies in and out>
What only the owner decides: <the calls at Rebuild or Re-platform scale, each with a pick>
```

When the owner hands you a list, keep their order unless you show why it should change, and say you re-ranked. Otherwise rank by people affected (entry traffic, how often the screen is used) times how much the change moves what the person gets, divided by hours. With no traffic data (`seo` and `cro` blocks absent), rank on production facts you can cite (counts from the product's own data or docs) and say what you used. The first slice is the one that ranks highest *and* can ship and be measured on its own.

## 2. See the problem

- Reproduce it in your own cold browser on desktop and a phone, signed out or on a throwaway account (`look.mjs` for receipts, a recording when it's about motion or a flow).
- Write it as the person feels it, in their words, with the shot: "my place in the list jumps when I open an item", not "layout shift on row click".
- If it came from an earlier pass, re-check it live and mark it `still true`, `partly fixed` or `gone`.
- Count where it shows up. Seen on one screen, it may live there. Seen on three, it lives lower down (section 3).

## 3. Find the layer, in the code

Trace from the pixel to the source: the route, the component, its imports, the tokens it reads, the data it waits on. In a React dev build, the element's component name in the React devtools tree, or a search for the element's text and class names, gets you to the file. Write down the files and line numbers.

Then name the layer that owns the problem. Fix it at the lowest layer that owns it, or it comes back as the same thing done two ways.

| Layer | What lives here | Signs the problem is here |
|---|---|---|
| **Token** | colour, space, radius, type step, shadow, duration | the same wrong value on many screens; raw values in components |
| **Primitive** | button, input, popover, dialog, sheet, menu, tooltip: behaviour, focus, the five states | focus, keyboard, overlay or state bugs everywhere the primitive is used |
| **Pattern** | row, card, filter bar, record panel, empty state, page header | the same part built differently on different screens; a row that can't hold real data |
| **Region** | the shell, rails, panels, what leads the first screen, the phone layout | nothing leads, two companions, the phone just stacks, the action is below the fold |
| **Flow** | routes, the order of steps, where each kind of person lands | the wrong first screen for who arrived, a screen that doesn't exist, a dead end |
| **Signature** | the one component built for the core job | the core job takes as many moves as a generic list or form would |

Running under all of them: **data and state** (loading, an edit that shows before the server confirms, a list that only draws visible rows, state in the URL, caching) and **motion**. A list that jumps is often a data-and-state problem dressed up as layout.

## 4. Hold it to the frontier, at the code level

Find two or three of the best builds of this exact thing, and open each one that day. Peers in the loop are about what a screen looks like. Here you also want how it's built.

1. **A shipped product doing it best, inspected live.** Drive it in your own browser: the DOM structure, the keyboard behaviour, what moves and what doesn't when you act, the network calls (is the list paged, streamed, cached?), what happens at phone width.
2. **Open source at the frontier, with the source read.** Products whose code is public (tldraw, Excalidraw, cal.com, Dub, Plane, Twenty, Supabase Studio, the shadcn, Base UI and Radix examples, 21st.dev components). Read the component and its imports through `gh api` or GitHub code search. If you must check it out, use a shallow sparse clone in the scratchpad and delete it after. Never make full clones.
When the best build sits behind a login, use what it shows in public (invite and share pages, docs, changelogs, its own demo videos, Mobbin flows) and the nearest open-source equivalent, and say which build you couldn't open.

3. **The library's docs at the repo's version** (Context7, or the library's own docs), and its source when the docs are thin ([stack.md](stack.md)).

Then write the standard as rules someone could check, and say where ours departs from it:

```md
Standard (A = <url>, B = <url>, C = <url>, opened <date>):
- selecting a row opens the record in a fixed panel; the list never reflows (A, B)
- past ~200 rows only visible rows render (virtualized); scroll position survives opening a record (A, C)
- arrow keys move through rows (one tab stop for the list), Enter opens, Esc closes and returns focus to the row (B)
Ours: renders every row; opening navigates away and loses scroll; each row is a tab stop.
```

A "frontier" you didn't open that day is memory, not a receipt.

## 5. Decide the change, its size and its dependencies

**Size it honestly.** Scale is about whose decision it touches, not hours or the layer. Work inside decisions the owner already made is Patch or Rework even when it's a flow; anything that changes or makes such a decision is Rebuild or above.

| Scale | What changes | Who ships it |
|---|---|---|
| **Patch** | a value, a token, copy, one state | the agent, through the repo's gate |
| **Rework** | a component, pattern or flow rebuilt inside the accepted direction and recorded decisions | the agent, through the gate, with before and after |
| **Rebuild** | a region, screen or flow redone in a way no recorded decision covers; a new pattern family | the owner decides, from the memo |
| **Re-platform** | the system's shape: its layers, a token family, a primitive library, the signature part, a framework-level dependency | the owner decides, from the memo |

Proposing at any scale is always fine and never needs asking. What scale decides is who says yes to shipping it. Removing or renaming anything people, tests or agents depend on is always the owner's call.

**Dependencies are on the table in both directions.** Adding a library is often the right fix when the frontier is built on one: virtualization, a command menu, a drawer with snap points, drag and drop, a canvas, a date grid. Removing one is a fine outcome too. In order:

1. Use what the repo already has, if it meets the standard.
2. Check the curated picks: read `pick-ui-library/SKILL.md` in the skills folder directly (it can't be invoked by agents). When it isn't there, or doesn't cover the task, say so and pick from current docs and the frontier builds' own imports.
3. For each candidate, check: does it meet the standard from section 4, its weight in the bundle, whether it's maintained (last release, open issues), whether it's accessible, whether it's unstyled or can take our tokens, and what it replaces. Write it as one line per candidate.
4. Wrap it once as a primitive or pattern with typed props. Routes never import it directly.

**Write the memo.** Every problem gets one, in the run file:

```md
### <problem in the person's words>
Seen: <shots, desktop and phone, where else it shows up> · Status: <new | still true | partly fixed>
Lives in: <layer> · <files:lines at <ref>>
Standard: <the rules from section 4, each tagged with its source>
Gap: <where ours departs>
Change: <scale> · keeps <…> · changes <…> · removes <…>
Dependencies: + <added, why, weight> / − <removed>
Cost: <hours> · Risk: <what could break, who depends on it>
Proof: <how we'll know: blind read vs <frontier build>, cold read, cro's finish rate, the floor>
```

## 6. Build it in slices, and prove each one

- Rebuild and Re-platform ship in slices that each work on their own, so each is proven before the next. Lowest layer first: a new primitive before the patterns that use it, before the region that holds them.
- Every slice goes through the same gates as the loop: real content, the floor, desktop and phone looks at it running, a before-and-after recording, and the blind read of the changed part against the frontier build from section 4 ([material.md](material.md)).
- Lock what won ([cases.md](cases.md)): an index line, a typed prop, a lint rule if it's the second time. Docs ship in the same PR.

## Files

The run file is `use-problems-<date>.md` in `$OPS_HOME/presence/<id>/`: the diligence read (whole-product runs), then one memo per problem. Each opening from it goes to `opportunities` tagged `"skill": "use"`, with the scale in its note.
