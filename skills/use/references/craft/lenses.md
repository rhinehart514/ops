# Craft: the lenses

`use` owns taste, direction and the loop. The exact craft values (radius math, a type scale, contrast pairs, focus rings, easing curves, durations) belong to dedicated craft skills: the `better-*` family (`better-ui`, `better-typography`, `better-layout`, `better-colors`, `better-writing`, `better-accessibility`, `better-design-system`, and `better-interface`, which reviews across all of them) and Emil Kowalski's design-engineering skills (`emil-design-eng`, `animate`, `choreograph`, `review-animations`). They're worth having installed beside `use`.

Read the one file for the part you're touching, at the moment you touch it, from the folder where that skill is installed. Never load them all, and never design a direction from them. They make a chosen thing correct. They don't choose it. When one isn't installed, use the values in [components.md](components.md) and say in the judgment which lens was missing.

## Which file, when

| You're touching | Read | For |
|---|---|---|
| A card, panel, popover, any rounded or shadowed surface | `better-ui/surfaces.md` | Concentric radius (outer = inner + padding), optical alignment, shadow recipes |
| Icons | `better-ui/icons.md` | Stroke matched to text weight, one SVG recoloured per state, outline by default and fill when active |
| The type ladder, headings, line height | `better-typography/spacing-and-sizing.md` | Scale, heading hierarchy, line height as size grows |
| Choosing or loading a face | `better-typography/choosing-fonts.md`, `variable-fonts-and-opentype.md` | Display and text cuts, fallbacks, tabular figures, features |
| Line length, wrapping, punctuation, truncation | `better-typography/wrapping-and-punctuation.md` | Measure, balance and pretty, smart punctuation |
| Which layout at all (the shape of the job) | `use`'s own [layout.md](layout.md) | Precedent by job shape. The `better-layout` rows below make the chosen layout correct |
| Grouping, alignment, regions, reading order | `better-layout/grouping-and-alignment.md` | Group with space, not lines, and align to shared edges |
| Phone width, resizing, edge insets | `better-layout/spacing-and-adaptivity.md` | Clearance, insets, hinting at hidden content |
| Colour roles, the one accent, semantic tokens | `better-colors/color-usage.md`, `token-naming.md` | One colour, one meaning, one coloured action per view |
| A new ramp or palette | `better-colors/palette-structure.md`, `palette-generation.md` | Ramps where every step has a job |
| Any text on a background | `better-colors/contrast.md` | WCAG and APCA thresholds |
| Labels, errors, empty states, confirmations | `better-writing/SKILL.md`, `patterns.md` | One vocabulary, direct address, destructive and status copy |
| Focus, keyboard, overlays | `better-accessibility/focus-and-keyboard.md` | Focus rings, focus not obscured |
| Touch targets | `better-accessibility/hit-areas.md` | Target sizes, expanding the hit area |
| Buttons, links and divs, landmarks | `better-accessibility/semantics-and-aria.md` | Native elements first |
| Forms | `better-accessibility/forms.md` | Labels, error messages, input types |
| Primitives, props, tokens, the index, design lint | `better-design-system/SKILL.md`, `docs.md`, `lint.md` | Two levels, one direction, code as the source of truth |
| Press, hover, popover origin, tooltips, transitions and keyframes, clip-path, drag | `emil-design-eng/SKILL.md` | Whether it should animate at all, custom ease-out curves, durations, a small scale on press, never from scale(0) |
| Building one animation | `animate/SKILL.md` | Decisions in order: whether, why, tool, properties, curve, interruption, exit |
| Several things moving together (an entrance, a list, a view change) | `choreograph/SKILL.md` | What moves, in what order, how much overlap, what stays still |
| Reviewing motion that already exists | `review-animations/SKILL.md` | Flag by default, approval earned |

## How they plug into the loop

- **Step 5, material.** Route each blind-read tell to its lens and fix it with that lens's exact value. "Square inner corners in a rounded card" goes to `better-ui/surfaces.md`. "Uneven gaps between the stats" goes to `better-layout/grouping-and-alignment.md`. "Three typefaces in one header" goes to `better-typography`. Then run the blind read again.
- **The lens pass, before the owner sees anything built.** Run `better-interface`'s review on the built screen: read its `SKILL.md` and follow it. It reads each domain skill in a fixed order (accessibility, layout, writing, typography, colour, UI, motion) and returns one ranked table. Its escalation triggers are floor failures ([../floor.md](../floor.md)). Its other findings feed the material fixes, cheapest fix first: delete, use the platform, reuse, correct the value, add.
- **Motion.** Before any animation, ask how often people will see it. Keyboard actions and things seen a hundred times a day don't animate. Motion that does a job (it shows where something went, what changed, what's live) is welcome; motion as decoration isn't. Find the job, then use the curve and duration the lens gives.

## Where they stop

A lens can pass and the screen can still be generic: correct radii on the wrong idea. That's why direction comes first (step 4) and the blind read and the owner come last. When a lens's rule and the owner's dated reaction disagree on something that's taste, not correctness (density, voice, how many hairlines), the reaction wins. The lens wins on correctness: contrast, focus, hit areas, radius math.
