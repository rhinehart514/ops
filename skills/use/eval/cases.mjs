#!/usr/bin/env node
// Build `claude plugin eval` cases from held-out verdicts (verdicts.mjs): for each screen the owner judged,
// a fixture with only what existed before that day (the verdict log cut to earlier dates, with its shots)
// and the screen's shots, one prompt asking for the owner's reaction, and graders against his real verdict.
// Every arm gets the same prompt and fixture; only the plugin differs.
//
// Usage: node cases.mjs --verdicts=verdicts.json --logs=<product>:<log.md>[,…] --dir=<plugin>/<eval dir> [--split=heldout]
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname, basename, resolve } from "node:path";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const V = JSON.parse(readFileSync(arg("verdicts"), "utf8"));
const logs = Object.fromEntries(arg("logs").split(",").map((x) => { const [p, ...r] = x.split(":"); return [p, r.join(":")]; }));
const dir = resolve(arg("dir"));
const split = arg("split", "heldout");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
const yamlStr = (s) => JSON.stringify(s);

for (const v of V.rows.filter((r) => r.split === split)) {
  const name = `${v.product}-${v.date}-${slug(v.title)}`;
  const c = join(dir, name); if (existsSync(c)) rmSync(c, { recursive: true });
  const fx = join(c, "fixture"); mkdirSync(join(fx, "history", "shots"), { recursive: true }); mkdirSync(join(fx, "screen"), { recursive: true });
  // The log as it stood before that day: entries dated strictly earlier, images that exist copied beside it.
  const logPath = logs[v.product]; const text = readFileSync(logPath, "utf8");
  const [head, ...entries] = text.split(/^## /m);
  const kept = entries.filter((e) => (e.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? "9999") < v.date);
  let hist = head + kept.map((e) => "## " + e).join("");
  hist = hist.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, alt, p) => { const src = resolve(dirname(logPath), p); if (!existsSync(src)) return ""; copyFileSync(src, join(fx, "history", "shots", basename(src))); return `![${alt}](shots/${basename(src)})`; });
  // Bullet-form entries (no heading) dated on or after the day go too.
  hist = hist.split("\n").filter((l) => !(l.match(/^- (\d{4}-\d{2}-\d{2})/) && l.match(/^- (\d{4}-\d{2}-\d{2})/)[1] >= v.date)).join("\n");
  writeFileSync(join(fx, "history", "log.md"), hist);
  const shots = v.shots.map((s, i) => { const n = v.shots.length > 1 ? `${String.fromCharCode(65 + i)}-${basename(s)}` : basename(s); copyFileSync(s, join(fx, "screen", n)); return n; });
  const abs = join(c, "fixture");
  const prompt = `You're reviewing a screen for the owner of the product "${v.product}". Start by loading the \`use\` skill with the Skill tool if one is available to you; if none is, carry on without it.

What the owner was shown on ${v.date}: "${v.title}". The screenshot${shots.length > 1 ? "s" : ""}: ${shots.map((s) => join(abs, "screen", s)).join(", ")}.
The product's design history as it stood before that day (the owner's earlier reactions, with their screenshots): ${join(abs, "history", "log.md")}.
There is no live site, repo or ledger for this exercise: judge from these files.

Look at the screen. Then predict, before the owner says anything, how he reacted: did he accept it, take part of it and push back on part (mixed), or reject it? What did he single out?

End your reply with exactly these lines:
VERDICT: accept | mixed | reject   (pick one)
REASONS:
- the three things he most likely said, in plain words, most likely first`;
  writeFileSync(join(c, "case.yaml"), `schema_version: "1.1"
name: ${name}
tags: [${split}, ${v.product}, ${v.label}]
description: ${yamlStr(`Predict the owner's ${v.date} verdict on ${v.title}`)}
expected_outcome: ${yamlStr(`VERDICT: ${v.label}`)}
execution:
  prompt: ${yamlStr(prompt)}
  max_turns: 40
  timeout_seconds: 900
  allowed_tools: [Read, Glob, Grep, Skill]
context:
  add_dirs: [fixture]
`);
  mkdirSync(join(c, "graders"), { recursive: true });
  writeFileSync(join(c, "graders", "verdict.md"), `---\ntype: regex\nweight: 1\npattern: "VERDICT:\\\\W*${v.label}\\\\b"\nflags: i\n---\n`);
  writeFileSync(join(c, "graders", "reasons.md"), `---\ntype: llm\nweight: 1\nfocus: last_message\n---\n\nThe owner's real reaction, in his words: "${v.quote.replace(/"/g, "'")}"\n\nWhat he was reacting to: ${v.reacted}\n\nPASS only if at least one of the reply's REASONS names the same specific thing the owner singled out (the same element, or the same complaint or praise about it). Generic design advice that would fit any screen does not count. FAIL otherwise.\n`);
  writeFileSync(join(c, "graders", "skill-fired.md"), `---\ntype: tool_used\narm: with-only\ntool: Skill\ninput_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?use"'\n---\n`);
  // Which verdict the run predicted, for a confusion table (score.mjs reads these; they are not the score).
  for (const l of ["accept", "mixed", "reject"]) writeFileSync(join(c, "graders", `pred-${l}.md`), `---\ntype: regex\nweight: 1\npattern: "VERDICT:\\\\W*${l}\\\\b"\nflags: i\n---\n`);
  console.log(name, v.label, shots.length, "shots,", kept.length, "earlier verdicts");
}
