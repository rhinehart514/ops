#!/usr/bin/env node
// The family's roster lives in a few hand-written tables. This keeps them in step.
//
//   node lib/family.mjs check              every skill is registered everywhere, no TODO left
//   node lib/family.mjs new <name> "<stage>"   scaffold skills/<name>/SKILL.md and add TODO rows
//
// `check` runs in CI, so a skill that isn't fully wired in can't merge.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FRONT_DOOR = 'ask-jacob'; // routes to the others; not a stage of its own
const read = (p) => readFileSync(join(root, p), 'utf8');

// Where each skill must appear. `row` finds its line; `after` finds the line a new row goes under.
const REGISTRY = [
  {
    file: 'README.md',
    what: 'the skills table',
    row: (n) => (l) => l.startsWith(`| \`${n}\` |`),
    after: (lines) => lastIndex(lines, (l) => /^\| `[a-z-]+` \|/.test(l)),
    make: (n, stage) => `| \`${n}\` | TODO: ${stage} | TODO: scored by |`,
  },
  {
    file: 'STANDARD.md',
    what: 'the family table',
    row: (n) => (l) => l.startsWith('| ') && l.includes(`| \`${n}\` | \``),
    after: (lines) => lastIndex(lines, (l) => /^\| [^|]+ \| `[a-z-]+` \| `/.test(l)),
    make: (n, stage) => `| ${stage} | \`${n}\` | \`${n}\` | TODO: outside scoreboard |`,
  },
  {
    file: 'docs/ledger.md',
    what: 'the block table',
    row: (n) => (l) => new RegExp(`^\\| \`[^\`]+\` \\| \`${n}\` \\|`).test(l),
    after: (lines) => lines.findIndex((l) => l.startsWith('| `opportunities` |')) - 1,
    make: (n) => `| \`${n}\` | \`${n}\` | TODO: what it tracks |`,
  },
  {
    file: `skills/${FRONT_DOOR}/SKILL.md`,
    what: 'the routing list',
    row: (n) => (l) => l.startsWith(`- \`${n}\` (`),
    after: (lines) => lastIndex(lines, (l) => /^- `[a-z-]+` \(/.test(l)),
    make: (n) => `- \`${n}\` (TODO: a few words)`,
  },
];

function lastIndex(arr, fn) {
  for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) return i;
  return -1;
}

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return {};
  return Object.fromEntries(
    m[1].split('\n').map((l) => l.match(/^([a-z_-]+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]),
  );
}

function skills() {
  return readdirSync(join(root, 'skills'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== FRONT_DOOR)
    .map((d) => d.name)
    .sort();
}

function check() {
  const problems = [];
  const names = skills();
  for (const n of names) {
    const path = `skills/${n}/SKILL.md`;
    if (!existsSync(join(root, path))) { problems.push(`${path} is missing`); continue; }
    const text = read(path);
    const fm = frontmatter(text);
    if (fm.name !== n) problems.push(`${path}: frontmatter name is "${fm.name ?? ''}", expected "${n}"`);
    if (!fm.description || fm.description.length < 40) problems.push(`${path}: description is missing or too short to route on`);
    if (/TODO/.test(text)) problems.push(`${path}: still has TODO`);
    for (const r of REGISTRY) {
      const line = read(r.file).split('\n').find(r.row(n));
      if (!line) problems.push(`${r.file}: \`${n}\` is not in ${r.what}`);
      else if (/TODO/.test(line)) problems.push(`${r.file}: \`${n}\`'s row in ${r.what} still has TODO`);
    }
  }
  if (problems.length) {
    console.error(`family check: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'));
    process.exit(1);
  }
  console.log(`family check: ${names.length} skills registered everywhere (${names.join(', ')})`);
}

function scaffold(name, stage) {
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(name ?? '')) die('usage: node lib/family.mjs new <name> "<stage, e.g. Kept coming back>"');
  if (!stage) die('give the stage it owns in a few words, e.g. "Kept coming back"');
  const dir = join(root, 'skills', name);
  if (existsSync(dir)) die(`skills/${name} already exists. Never overwrite a skill (STANDARD.md, Safety).`);

  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), template(name, stage));

  for (const r of REGISTRY) {
    const lines = read(r.file).split('\n');
    if (lines.some(r.row(name))) continue;
    const at = r.after(lines);
    if (at < 0) die(`couldn't find ${r.what} in ${r.file}; add the row by hand: ${r.make(name, stage)}`);
    lines.splice(at + 1, 0, r.make(name, stage));
    writeFileSync(join(root, r.file), lines.join('\n'));
  }
  console.log(`made skills/${name}/SKILL.md and added rows to ${REGISTRY.map((r) => r.file).join(', ')}.
Next: fill every TODO, add the \`${name}\` block schema to docs/ledger.md, run it once on a real product
(STANDARD.md, Earning a place), then \`node lib/family.mjs check\` passes.`);
}

function template(n, stage) {
  return `---
name: ${n}
description: TODO. What it gets the product (${stage.toLowerCase()}), what it checks and from which outside source, what it pitches, that it keeps a \`${n}\` block in the shared presence ledger, the phrases that should trigger it, and its boundaries with the siblings.
---

# ${n.toUpperCase()}

TODO: one paragraph. The stage it owns that no other skill covers, in one sentence first.

## Files

Everything lives under \`OPS_HOME\` (env var, default \`~/.ops\`). Schemas are in the repo's \`docs/ledger.md\`.

- Ledger: \`$OPS_HOME/presence/<id>.json\`. \`${n}\` owns \`${n}\` and tags its openings \`"skill": "${n}"\`. TODO: which other blocks it reads.
- Run files: \`$OPS_HOME/presence/<id>/${n}-<kind>-<date>.json\`. A second run that day gets \`-2\`.

## Ledger block

\`\`\`json
"${n}": {
  "mode": "readiness | loop",
  "items": { },
  "experiments": [ ],
  "hunt": { "date": "", "sources_checked": [], "dropped": [] }
}
\`\`\`

## The score

TODO: what outside source fills the score. If the only way to fill a number is to type it in, the skill isn't ready.

## Trust

| Action | \`owner: self\` | \`owner: other\` |
|---|---|---|
| Ledger, run files, research, drafts | the agent's | the agent's |
| TODO | | |

## The run

**Readiness mode** (works at zero traffic): TODO checklist table.

**Loop mode** starts once TODO. Verdicts come from a script reading the real source.

**The hunt** runs every time. TODO: named outside sources, by weight.

**Inbox.** \`## TODO (${n})\` in \`$OPS_HOME/reports/<date>/INBOX.md\`, otherwise \`${n.toUpperCase()}.md\`.

## Gotchas

TODO: from its first run on a real product, each with the month.
`;
}

function die(msg) { console.error(msg); process.exit(1); }

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'check') check();
else if (cmd === 'new') scaffold(args[0], args[1]);
else die('usage: node lib/family.mjs check | new <name> "<stage>"');
