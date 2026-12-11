# Step 2: use it

Do the job the situation names, as that person, in the running product. Don't read the code first. The code tells you what was meant, and the screen tells you what happens.

## Where

- Use a browser you launch yourself. Never the owner's signed-in windows or their running app.
- For a repo with a throwaway build, build it from a fresh `git clone` in a scratch folder so the owner's working tree is never touched. `use.serve.how` says how.
- For a live product, use public pages and stay signed out. Never sign in, create an account or submit anything under anyone's name.
- On desktop at 1440×900, and on a phone with touch. Do the whole job on both.

## How

1. Start where they start: the page they land on from the arrival in the situation, not the home page you'd pick.
2. Do the job with mouse or touch the way they would. Don't use page search and don't type addresses. Note each moment you hesitated, guessed, went back, or read something twice.
3. Do it again by keyboard only: Tab, arrows, Enter, Esc. Can you reach the first action? Can you see where focus is? Does Esc close what opened?
4. Try the states a real person hits: nothing there yet, a lot there (long names, big counts), slow, wrong input, offline or failed. Use the repo's gallery or fixtures when it has them.
5. Run `node "${CLAUDE_SKILL_DIR}/scripts/look.mjs" <id>` for the receipts: first-screen and full-page shots at both sizes, the keyboard trail, errors, horizontal overflow and layout shift. It doesn't judge anything.

## What to write

Use `assets/judgment.template.md`. Write in the first person, as the person in the situation, plainly:

- What I thought this was for in the first five seconds, and whether I was right.
- Where I got confused, and the exact words or shapes that confused me.
- Where it felt dead: nothing moved, nothing answered me, nothing showed the product working.
- Where it fought how I think about the job: our nouns, an order that isn't mine, a thing split in two that's one thing to me.
- What I'd screenshot and send to someone, if anything.
- What differed on the phone.
- **Easy:** how many moves the job took, and the one it should have taken. Where my first move went somewhere that didn't help.
- **Coherent:** where two parts disagreed with each other or with the job. A thing with two names, a control for some other task, a count that contradicts the heading, two styles that don't belong together.
- **Simple:** what I could remove and not miss. Name each one; it's the cut list for step 4.

Then, separately, the receipts: the screenshot paths and the moments from the trail that back each sentence.

Don't fill the judgment with a checklist of smells. If you catch yourself writing "inconsistent spacing", ask what it did to the person. If the answer is nothing, leave it out. The tells worth a last glance are in [craft/slop.md](craft/slop.md); read them after writing, not before.
