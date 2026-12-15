# Craft: work that crosses into another system

Load this when the job passes between the person and something outside the screen: their own agent (Claude, ChatGPT, Codex) given a prompt, a share link, an import, an API key, an install command, a link that comes back. The "talk to an agent" shape in [layout.md](layout.md) is an agent inside the product; this is the person's own agent, outside it.

## Map the exchange first

Before any layout, write one line each:

- **Who does each step:** the person, their agent, our product, another product.
- **What passes between them:** a prompt, a link, a key, a file. Which parts the person must understand, and which only the other system reads.
- **How the person gets back:** what comes back (a link, a token), where they put it, and what they see when they do.
- **What success looks like,** and what they do when it fails (the agent found nothing, the link is wrong, the key expired).

## Compose it

- **The handoff can be the hero.** When it's what makes the product different (starting from work that already exists, through an agent the person already uses), it leads the screen: the biggest thing and the one accent. Doing it by hand is the alternative beside it, not the other way round. Which one leads is a product decision, written in the situation; when it's open, the directions vary it ([../aim.md](../aim.md)).
- **Separate the person's text from the machine's.** The person reads a verb and a promise ("Hand this to your agent: it finds what you're building and brings back one link"). The machine text (the prompt, the command, the key) stays whole and inspectable, in mono, behind or beside one control, never as a grey wall that outweighs the action. Don't apply "delete the sentences" to text another system consumes; shorten what the person reads instead.
- **One control does the handoff:** Copy, Open in Claude, Connect. It's the one filled accent on the screen when the handoff leads.
- **Show the round trip in one line:** copy it, give it to your agent, paste the link it returns here. Three steps the person can see at once beat three paragraphs.
- **The return lands where they started.** The field the link goes into sits with the handoff, not in a separate section below.
- **Recovery is part of it.** What to do when the agent comes back empty, with an obvious way to do it by hand.

## Check

- With the text blurred, is the handoff the first thing you see when it's meant to lead?
- Can someone who has never used an agent tell what will happen when they click?
- Does the machine text survive intact (copied exactly, nothing truncated) on a phone?
- Cold read: does the reader name the handoff as the main thing on offer, and still see the manual way?
