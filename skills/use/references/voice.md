# The default voice

How `use` writes and judges words on screen (labels, headings, empty states, errors, buttons) and the copy around a product (launch lines, changelogs, posts, status notes to the owner) when you haven't given it your own. It was distilled from the same designer's accept and reject history as [taste.md](taste.md). Your own `voice.md` replaces it ([predict.md](predict.md)).

The before-and-afters are invented for Shelfwise, the example product in this repo (inventory and reorder software for independent bookstores).

## Principles

### 1. Plain words, no jargon

Write what a person outside the field understands on first read. If a word needs a glossary, it's the wrong word. Technical people still prefer plain words; non-technical people need them.

- Before: "Leverage predictive replenishment to optimize stock velocity."
- After: "See what's about to sell out, and reorder it in one click."

### 2. No invented nouns

Don't coin names for things to make a product sound coherent. Name the thing the way the person already does. A made-up noun is one more word the person has to learn before they can use the screen.

- Before: "Open your Shelf Pulse to review Restock Signals."
- After: "See what's selling."

### 3. Present tense: say what's true now

Say what the product does today. Future tense promises ("will help you", "is building the future of") sound like a pitch and give the reader nothing to check. Make a firm promise in plain words when there is one.

- Before: "Shelfwise will transform how bookstores manage inventory."
- After: "Shelfwise reorders your bestsellers before they run out. Your first store is free."

### 4. A number instead of an announcement

Don't say "big update" or "exciting news". Say the concrete thing, with a number that carries the weight.

- Before: "We're excited to announce a big update to Shelfwise!"
- After: "Shelfwise now syncs with 4 point-of-sale systems. Reorder lists build in under a minute."

### 5. Excited, never hyped

Real enthusiasm and honesty about what's there, in a founder's voice. Not cool and detached, not corporate, and no superlatives the reader can't verify.

- Before: "The most revolutionary inventory platform ever built for booksellers."
- After: "We built this because our own store ran out of the one book everyone asked for, twice in one month. Now it tells us a week ahead."

### 6. The audience's own nouns

Use the words the audience uses for themselves and their things. A bookseller has "stores", "titles", "sections" and "the distributor", not "locations", "SKUs", "categories" and "the supplier entity". If the audience says "people", don't write "users" or "accounts".

- Before: "Manage SKUs across all store locations."
- After: "Every title, in every store."

### 7. First person, and human

Write like a person talking to a peer they might know, not like a company selling to a prospect. No self-introduction formula, no pitch in the first line. Internal method words and tool names stay out.

- Before: "Hi, my name is Sam and I'm the founder of Shelfwise. I'd love to tell you about our platform…"
- After: "A few of us who run small bookstores are comparing how we handle reorders over coffee on Thursday. You'd fit right in, if you're free."

### 8. Short

Cut every word that isn't doing work. Most UI text can be half as long. A heading is a few words; a button is one or two.

- Before: "Click here in order to get started with creating your very first reorder list."
- After: "Build my first list"

### 9. Explicit, not abstract

Name the actual feature, the actual offering, the actual outcome. No analogies, no metaphors, no staccato aphorisms ("Inventory, reimagined."). If a sentence could describe any product, rewrite it until it describes this one.

- Before: "The operating system for modern bookselling."
- After: "Shelfwise tracks what sells in each store and drafts next week's order."

### 10. Lead with what the person gets

Put the outcome first and leave out vendor names, model names and API words. The reader cares what changed for them, not how it was wired.

- Before: "Using a forecasting model from our ML provider, we now compute demand per SKU."
- After: "Reorder lists now account for each store's own sales, not the average."

### 11. Controls carry verbs

Buttons and widgets say what they do, in a word or two: "Reorder", "Skip this week", "Compare stores". Not sentences, and not nouns pretending to be actions ("Reorder management").

- Before: a card reading "No list yet · Add titles · Add a distributor · Add stores"
- After: one widget with the next step and one button: "Connect your register"

### 12. Empty states pull, they don't ask

An empty state offers the one-step start, ideally filling itself from something the person already has, rather than explaining that nothing is here.

- Before: "No reorder lists yet. Get started by creating your first list."
- After: "Connect your register. We'll draft this week's order from your sales."

### 13. Errors say what happened and the fix

In the person's words, in place, keeping what they typed.

- Before: "Error 422: Validation failed for entity Distributor."
- After: "That distributor needs an account number. Add it and we'll send the order."

### 14. Launches can tease; working screens never do

On a sign-up or launch surface, the fewer things the page says, the better it works: a question, one line, a little mystery. On a screen where someone is working, every word explains.

- Before (launch): "Shelfwise is an inventory management solution with reorder automation, multi-store sync, distributor integrations and analytics."
- After (launch): "Never run out of the book everyone's asking for."

### 15. Honest numbers in public

Use real numbers, and don't expose raw internal figures that mislead out of context. Mockups may use made-up data, labelled as such, never presented as real.

### 16. Scannable when it's a post or a changelog

Bullets for posts and changelogs (Fixed, Added, Improved), each line one concrete change.

- Before: a paragraph describing three changes in one long sentence.
- After:
  - Added: reorder lists for each store
  - Fixed: sales from returns no longer count as demand
  - Improved: lists build in under a minute

### 17. When the owner writes the words, keep them

If the owner supplies exact copy, format it and leave the words alone.

### 18. Status to the owner: the result first

Lead with what happened, then the number, then what wasn't checked. No bold labels, no "I have successfully completed".

- Before: "**Summary:** I have successfully completed the following tasks: …"
- After: "Done: reorder lists build in 40 seconds instead of 3 minutes. Not checked: stores with more than 10,000 titles."

## Words and patterns to cut on sight

### Sentence structures
- **The "Not X. Y." pivot:** "It's not just an API. It's your data layer." Also "Stop doing X. Start doing Y."
- **Staccato verbless fragments:** "One schema. Fixed pricing. Zero surprises." Stacking short fragments to force punchiness.
- **The compulsive Rule of Three:** every subhead, bullet and paragraph having three parallel clauses ("Fast, reliable, and built for scale").
- **Rhetorical question + one-line answer:** "The result? Faster deploys." or "Sound familiar?"
- **The "So you can..." tail:** ending feature descriptions with a generic benefit ("...so you can focus on what matters most").
- **"Built for..." / "Designed for..." openers:** "Built for modern engineering teams." Nobody actually talks like that.
- **Em-dash punchlines:** using an em-dash to set up a dramatic twist at the end of every other sentence.

### Word choices
- **"Zero" as an adjective:** zero friction, zero setup, zero headaches, zero guesswork. Say no setup, or say how fast it is.
- **Empty power verbs:** `unlock`, `supercharge`, `elevate`, `streamline`, `empower`, `transform`, `harness`, `reimagine`, `leverage`.
- **Fake-smooth adjectives:** `seamless`, `effortless`, `frictionless`, `robust`, `intuitive`, `cutting-edge`, `production-ready`, `revolutionary`, `reimagined`, `next-generation`, `holistic`.
- **Abstract nouns instead of specifics:** `velocity`, `clarity`, `visibility`, `alignment`, `insights`. Say what the user actually sees or gets instead.
- **"Actually" as a crutch:** "A tool that actually works." Implies everything else is broken without proving why yours isn't.
- **Hype & clichés:** "big update", "excited to announce", "will help you", "in today's fast-paced world", and any noun the product invented.

### Tone habits
- **Every sentence is a headline:** no plain, connective sentences — just a stack of slogans fighting for attention.
- **Fake contrast:** "Simple, yet powerful." "Lightweight, yet comprehensive."
- **Forced casualness:** dropping "Yep,", "Nope,", or "Spoiler:" into B2B or dev copy to sound human.
- **The "Finally" opener:** "Finally, a billing API that doesn't get in your way."

## The coffee test, and checks for any piece of copy

Read the copy out loud as if you're explaining the product to another founder over coffee. Anything you'd feel embarrassed saying out loud is usually an AI tell.

1. Would someone outside the field understand every word?
2. Is it in the present tense?
3. Is there a number where there's an announcement?
4. Are the nouns the audience's own?
5. Could you cut a third of it and lose nothing?
6. Would you say it out loud to a peer over coffee without flinching?
