# The default taste

This is the taste `use` judges and proposes with when you haven't given it your own. It was distilled from one designer's accept and reject history. Your own model, when you have one, replaces it ([predict.md](predict.md)).

Three kinds of guidance live in this skill, and only one of them is taste. **Correctness** (accessibility, legibility, clipping, recovery, reliable interaction) is the floor, and it holds for every product ([floor.md](floor.md)). **Composition** (hierarchy, grouping, alignment, rhythm, weight that means something) is craft, and holds unless a dated reaction says otherwise ([craft/layout.md](craft/layout.md)). **Taste** (monochrome, imagery, type choices, mystery, hairlines, a specific treatment) is this file, and it's replaced by your own model and the product's verdicts where they speak. When another reference names a stylistic default, it's this file's default, and the taste in effect wins.

Read it as judgment, not rules. Each principle says the situation it fits and why it holds there. A principle applied outside its situation produces the generic screen it was meant to prevent. When two principles pull against each other, the section [Contradictions](#contradictions-and-when-each-side-applies) says which side wins where. That's where most of the judgment lives.

## The core

A good screen looks like a small, serious team built it for one job: technical, quiet and precise, with one thing on it worth showing someone. It shows more than it says. Working isn't the bar. The bar is whether a stranger would want to be on that page, or want one of their own. When a screen feels weak, the fix is almost never better sentences. It's a picture, a real number, a live component or an action in place of the words.

## Principles

### 1. Show, don't tell

- **Applies to:** every surface, most of all public pages, records, canvases and marketing.
- **Judgment:** replace sentences with the thing itself: a real image, a live component, a number, an action. A widget with a picture or a short name, two or three numbers and the verbs it can do beats a card of prose.
- **Why:** people decide from what they can see in a second or two. A page that needs reading to be understood has already lost most visitors, and a page carried by words looks like every other page carried by words.
- **Check:** delete every sentence. Does the screen still show what it does? If not, it's a letter.
- **Shelfwise:** the sign-up page shows a reorder list being built from a sample catalog, titles and covers filling in, instead of three paragraphs on how reordering works.

### 2. Generic is the main failure

- **Applies to:** every surface.
- **Judgment:** a screen that could belong to any product has failed, even when its structure is correct. Template gravity is the usual cause: a "now in beta" pill, a 2×2 stat box, numbered 01/02/03 columns, a grid of identical tiles, a near-white page with grey rows and one blue button.
- **Why:** a correct but generic screen gives a visitor no reason to remember it or come back, and it tells them nobody looked hard at their problem.
- **Check:** would a returning visitor recognize this as ours with the logo covered?

### 3. Source it; hand-build last

- **Applies to:** components, layouts and visual effects.
- **Judgment:** start from a crafted, real component (21st.dev, a well-made library, a real shader or a pattern in Mobbin) and adapt it to the product's fonts, tokens and icons. Put invention into layout and composition, not into rebuilding a button, a timeline or a chart from divs.
- **Why:** a hand-built part looks hand-built. Someone else has already spent weeks on the details (focus, motion, edge cases) that a quick build skips, and those details are what make a screen feel expensive.
- **Check:** for each part on the screen, could a better one already exist? Did you look?

### 4. Almost monochrome, one accent that never fills an area

- **Applies to:** product UI and most marketing.
- **Judgment:** neutrals carry the screen. One brand colour does one job (for example, "this is the action"), and it never becomes a background, a tinted card or a filled panel. Other colour appears only as a small tag or dot that means something.
- **Why:** when colour is rare, it points. When it's everywhere, it's decoration, and nothing on the page stands out.
- **Check:** list every colour on the screen and the one thing each means. Anything without a meaning goes grey.

### 5. Take a reference's geometry, never its signature effects

- **Applies to:** whenever someone names a product as the model ("like Linear", "like pen.dev").
- **Judgment:** borrow spacing, proportion, alignment, how records and properties sit, and the finish of edges and shadows. Leave behind the effects that are the reference's own fingerprint: its gradients, glass, glows and hero colour.
- **Why:** geometry is what makes the reference feel precise, and it transfers. Signature effects make your product look like a copy of theirs, and they date fast.
- **Check:** if someone who knows the reference saw your screen, would they say "they learned from it" or "they copied it"?

### 6. Composition over containers

- **Applies to:** page layout, panels, phone screens.
- **Judgment:** hierarchy comes from size, position and space, not from boxes. Not everything lives in a card, and a card inside a card is a tell. Inspectors and properties panels beat stacks of SaaS cards. Pages shouldn't feel narrow or cramped when the screen is wide.
- **Why:** boxes make every region equal weight, so nothing says what matters first, and the page reads as a form.
- **Check:** remove every border and background. Is the order still clear?

### 7. Weight means something

- **Applies to:** any page someone uses to decide (a list, a dashboard, an overview).
- **Judgment:** make size, colour and position each answer one question on the page. Size can mean urgency, colour can mean whose it is, position can mean order. The largest thing on the page answers the visitor's main question.
- **Why:** when visual weight follows meaning, a person reads the page without reading it.
- **Shelfwise:** on the weekly reorder list, the titles about to sell out are the largest rows, and the one accent marks only the button that approves the order.

### 8. Dense means fuller cells, not tighter rows

- **Applies to:** tables, records, lists, profiles.
- **Judgment:** when a page needs to be "denser", fill each cell with a fact the person wants, from data the product already has, before you touch the spacing. Read every cell aloud as the visitor would hear it. "12 items" and an internal id say nothing; "3 left · sells 4 a week · reorder by Friday" says everything.
- **Why:** squeezing empty cells closer just makes a cramped empty page. Density is information per glance, not pixels per row.

### 9. Go for wow over timid

- **Applies to:** choosing between directions that are equally correct.
- **Judgment:** show the braver one. Restraint is a virtue only when something on the page is unforgettable. The safe consolidation (fewer boxes, tidier spacing, the same parts) is the most common reject.
- **Why:** nobody screenshots a tidy page. A screen that one person would send to another is a distribution surface. A timid one isn't.

### 10. Sign-up asks one thing

- **Applies to:** sign-up, waitlist and launch pages.
- **Judgment:** one question, one field, one button, and something real and alive behind it: a real photograph treated with care, the product working, slow and quiet motion. Leave some mystery. Don't explain everything.
- **Why:** the page has one job. Every extra section is another reason to leave, and a little mystery makes people want to see what's behind the door. Abstract decoration (floating shapes, stock gradients) looks cheap beside one real image.

### 11. Public pages should make people want in

- **Applies to:** profiles, shared pages, public records, anything a stranger lands on.
- **Judgment:** a public page needs a face, imagery and pride, not just a correct record. Centre the people, not the companies or tools behind them. Faces get real photos or a real treatment, not a default placeholder. Empty sections collapse instead of showing empty outlined boxes. The page should still look good with little in it.
- **Why:** a public page is a distribution surface. A visitor decides in seconds whether this is something they want to be part of, and a functional page doesn't make that case.

### 12. An agent does the work; the person supervises

- **Applies to:** chat with an agent, and any screen an agent edits. For the person's own agent outside the product (a prompt handed off, a link that comes back), see #22.
- **Judgment:** the person's message sits in a soft block. The agent's steps run on a thin rail, collapsed by default. A change shows as one row with what changed and inline Undo and Keep. The agent updates the work itself; the person shouldn't have to copy results into place. When the agent changes something on screen, the person sees it happen there.
- **Why:** a thread with a header on every message, boxes inside boxes and the same run repeated is clutter that hides what changed. The person cares about the change and the decision, not the transcript.

### 13. Canvases are free-form regions at scale

- **Applies to:** boards, maps, canvases, anything spatial.
- **Judgment:** sections are soft regions, not rigid columns. A card holding many items shows a count, not hundreds of cards. Links between things can carry numbers. It should feel like a sketchpad someone is working in, not a form.
- **Why:** rigid columns break the moment there's real volume, and they force an order the person may not think in.

### 14. Simple surface, deep underneath

- **Applies to:** consolidating or "cleaning up" a product.
- **Judgment:** cut chrome and words, keep the power. Never cut a feature to look minimal. Keep the idea simple; the screen can still be rich.
- **Why:** people want an easy first step and room to grow. A page that looks minimal because it does less is a worse product, not a cleaner one.

### 15. The person's words, not ours

- **Applies to:** every label, heading, empty state and error.
- **Judgment:** use the words and shapes the person already uses for the job. No invented nouns, no system mechanisms, no graph or version-control words on screens for people who don't use them. Full detail in [voice.md](voice.md).
- **Why:** every word that exists only because of how the product was built is a cost the person pays to learn it.

### 16. Motion only on the core job

- **Applies to:** animation and interaction.
- **Judgment:** motion carries meaning or it doesn't happen. Make clicking in the important places feel impactful and tactile. Let the core action respond. Skip decorative demos, looping flourishes and motion added to make a page feel "alive" when nothing is happening.
- **Why:** meaningful motion tells a person their action worked and where things went. Decorative motion is noise, and it's the first thing that looks cheap.

### 17. Organization a person grasps at a glance

- **Applies to:** overviews, navigation, anything with many parts.
- **Judgment:** group things the way a person would draw them on a napkin: regions with clear names, a few lines between what's related, a shape they get in one look. Then check it against how they already think about the job.
- **Why:** when someone asks for "better organized", they almost never mean a style. They mean a structure they understand without being taught.

### 18. Every mark counts something real

- **Applies to:** icons, dots, lines, sparklines, badges, decorative shapes.
- **Judgment:** a mark on the screen has to show something in the person's world. A square that is one sale is data. A dot that stands for "our design system" is machinery. A sparkline on every number, an icon in a coloured square on every row, sparkle icons on every AI action: all of them go.
- **Why:** decoration dressed as data trains people to ignore the marks that matter.

### 19. Judge only what's rendered

- **Applies to:** showing any direction to anyone, including the owner.
- **Judgment:** a direction is shown, never described: the real screen now, a real outside reference captured today, and the move rendered in the product's own fonts, colours, icons and real data, on desktop and a phone. A grey wireframe doesn't count. Two or three options when the direction is open, one finished thing when it's set.
- **Why:** nobody can decide on a description, and a rough sketch in someone else's look makes a good idea look bad (learned 2026-12).

### 20. One way in to one job

- **Applies to:** any screen where several paths do the same job (type it, paste a repo, import, hand it to an agent, paste a link back).
- **Judgment:** to the person, five ways to start a project are one decision, not five features. One way leads as the biggest thing on the page; the others are folded into it as quiet alternatives, each reachable, none competing. A backup path that outweighs the main one argues for the wrong thing.
- **Why:** every door the eye has to stop at is another decision before the first move. The capabilities stay; the choosing goes.
- **Learned (2026-12):** a "Start a project" screen offered typing, a GitHub repo in the same box, a prompt for your agent as a five-line mono block, paste-the-link and import-from-GitHub. The agent block was the largest thing on screen while labelled "Or".

### 21. Wow can be the structure itself

- **Applies to:** choosing between directions, and "hold as much as possible, simple and coherent".
- **Judgment:** the most memorable thing on a page doesn't have to be an image or a big number. It can be the structure that carries everything: the person's own sentence as the headline, the city's month as a line you can see, a board everyone on the project shares. One structure that absorbs the parts beats a stack of sections, and it holds more while asking less.
- **Why:** a stack of bands at equal width reads as a form, however tidy. A structure nobody expected for this job is what gets screenshotted, and it's simpler, because there's one thing to understand.
- **Check:** delete every section header. Does the page still read as one thing?

### 22. The person's own agent is a first-class way in

- **Applies to:** prompts handed to the person's agent, share and import links, keys and commands ([craft/handoff.md](craft/handoff.md)).
- **Judgment:** when the product can start from work that already exists through an agent the person already uses, that handoff can be the hero, not a footnote under a form. The person reads a verb and a promise; the machine text stays whole behind one control. Whether it leads is decided in the situation, and when it's unsettled, directions vary it.
- **Why:** it's the thing older products can't do, and hiding it behind "Or" makes the product look like every other form.
- **Learned (2026-12):** the owner said the agent handoff is the focus of "Start a project", after two directions had both demoted it to a link.

### Small calls

- Type: a precise sans for display and UI. A serif statement reads as editorial and rarely fits a tool.
- Hairlines and grids need content. On an empty or near-empty page they make it look unfinished.
- Light or dark is a product decision. Pick one per product and don't carry it across products.

## Contradictions, and when each side applies

These are pairs that both hold. Each one needs the situation to decide.

1. **Spacious or dense.** Space belongs on look-around and marketing surfaces, and inside components (padding that lets one thing breathe). Density belongs on working pages, tables and records. Both can be right about different screens on the same day. Space always needs something in it: an empty spacious page reads as unfinished, not calm.
2. **Minimal or wow.** Minimal words and steps, with one maximal moment. A page can be nearly empty and still have something on it people remember.
3. **Learning from a celebrated product.** Borrow its composition and precision for the same kind of screen (an issue tracker's record with properties beside it, for records). Don't borrow its look. Copying the surface is how a product ends up "like X" and nothing else.
4. **Tile grids.** A page made of uniform tiles in a grid is generic. Soft, organic regions on a canvas, sized by what they hold, are fine. The difference is whether the layout comes from the content or from a template.
5. **Build or source.** Source components, build compositions. If a well-made part exists, adapt it. Build from scratch only when nothing real does the job, and then build it properly as a reusable part with typed props.
6. **Dark or light.** It depends on the product and the moment it serves. A choice that's right for one product says nothing about the next.
7. **Options or ownership.** Bring options for a visual direction, because that's the owner's call. Take ownership of execution inside an accepted direction, and don't ask permission between steps.
8. **Motion or none.** Motion that serves the job is wanted. Motion as decoration isn't. A page with no response to anything feels dead; a page that moves for no reason feels cheap.
9. **Mystery or clarity.** Sign-up and launch surfaces can withhold, because curiosity is the point. Working screens never withhold: the person came to do something and should see how at once.
10. **The reaction or its target.** A harsh reaction during a process (a slow tool, a layout pass that dragged) is often about the process, not the look. Before changing a direction, ask whether the shape was rejected or what it was made of, and whether the reaction was aimed at the design or at how it was made.
11. **The newest reference or the lasting one.** A reference adopted this week can be replaced next week. Before building a whole system on one, check it still holds.

## Questions before showing anything

1. If I deleted every sentence, would the screen still show what this does? (Text another system reads, like a prompt for an agent, isn't a sentence for the person.)
2. Could this belong to any other product?
3. Did I hand-build something a real library or reference already does better?
4. Is the biggest thing on the page the answer to the visitor's main question, and is it the capability that should lead?
5. Would a stranger want to be on this page, or want one of their own?
6. Is there one moment someone would screenshot?
