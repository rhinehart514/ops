# The best peers, live

A direction grounded in a real product gets accepted far more often than one built from a remembered idea of "clean". That second kind is where generic screens come from. Peers are how the agent decides well, not something the owner reviews to approve a two-way door: open them, take what works, and cite the one the pick rests on in a line ([decide.md](decide.md)).

## Pick them, from three pools

How many, and how fresh, depends on the mode: three to five for a screen you're building, opened that day; two or three per core job for the readiness baseline, opened within the month; for a direction shown in conversation, a peer in `use.peers` opened within the month counts, with its date. Say which you used. Build the set from three pools:

1. **The owner's references**, from their taste model (`references.md`) and the verdict log. These are already accepted, so start here, and read what each was for (a canvas an agent edits live, an issue view's composition, never a product's skin).
2. **Close neighbours nobody has named yet.** Teams making work in the same aesthetic family as those references: the same geometry, density, restraint and seriousness about craft. Look where that work collects (Mobbin, 21st.dev, Godly, Land-book, Awwwards' site of the day, the changelogs of tools the owner already uses), then confirm each one live. At least one peer per run comes from here. This is how the set grows past what the owner already knows.
3. **The same job, outside the category.** Products that do this person's job well even though they look nothing like ours. For Shelfwise's weekly reorder list, that means tools where someone approves or skips a batch quickly (an email triage app, a bank's transaction review), as well as other inventory software. At least one per run when the job allows it.

A peer earns a place by doing the job for a similar person, or by sharing the aesthetic family, and ideally both. A famous product that does neither doesn't count.

Look for the mechanism, not the category: the strongest example of the design question in hand (how a handoff shows its round trip, how a list holds a thousand rows), wherever it lives. When the product's own capability has no adequate precedent, don't force one (a novel agent handoff isn't a chat or a sign-up form): derive the composition from the work itself, say that no peer fits, and explain the invention. That's low confidence until the owner reacts ([confidence.md](confidence.md)).

Useful places to start, by kind of screen (each one a candidate, never a template): Linear for records with properties beside them and list precision; pen.dev for a canvas an agent edits live with an inspector beside it; Luma for a public page people share and want to be on; 21st.dev for crafted components and agent timelines; Mobbin for how shipped apps handle the same flow.

## Look at them live

- Open each one in your own browser that day, signed out, on desktop and phone. Do the same job there that you did in the first read.
- Write down three things separately. **Layout:** the regions and their sizes, what's fixed and what scrolls, where the primary action sits, how many columns, what happens at phone width. **Composition:** what's biggest and why, the order things come in, how space groups things, where imagery sits and how much of the first screen it takes, what's left out. **Components:** the specific parts doing the work (the row, the record panel, the filter, the empty state), how they're built, and whether a real source exists for them.
- Run `material.mjs spec` on each peer for the numbers behind its composition, and `crops` for the parts you'll take ([material.md](material.md)).
- Mobbin, 21st.dev and similar galleries are a way to find candidates. Confirm each candidate on the live product before you lean on it, and say when you couldn't.
- Save the shot and the URL with the date. A peer you didn't open that day isn't a receipt.

## Write

For each peer, one short paragraph: what it does for this person that ours doesn't, said concretely ("the selected item's properties sit in one fixed column on the right, so the list never moves when you pick something"). Then name what to take, and which it is: its layout, its composition or a component. Taking a peer's look without its reason is the "like X" trap (taste #5).

If you keep a taste model, add each new peer to its `references.md` as **proposed**, with what it was for. It only becomes the owner's reference when they react to it.

## Monthly

Once a month, as part of the hunt, check the top peers' new work and new component or library releases, and look for one new neighbour in the aesthetic family. Record what's real in the ledger's `use.peers` with the date.
