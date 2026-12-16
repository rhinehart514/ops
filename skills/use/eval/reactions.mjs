#!/usr/bin/env node
// Label what each mined /use run showed and how the owner's next message took it, with a fixed rubric
// through the claude CLI (one call per run, no tools). Labels, not scores: the owner's words are the score.
//
// Usage: node reactions.mjs --runs=runs.json --out=reactions.json [--model=sonnet] [--jobs=8]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const runs = JSON.parse(readFileSync(arg("runs", "runs.json"), "utf8"));
const outFile = arg("out", "reactions.json");
const model = arg("model", "sonnet");
const jobs = Number(arg("jobs", "8"));
const done = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};

const RUBRIC = `You label one run of a design skill ("/use") from its log. Reply with JSON only:
{"mode": "review|explore|build|problem-first|run|meta|other",
 "shown": "what the run put in front of the owner at the end, in under 15 words",
 "shown_kind": "rendered-directions|built-screen|review-text|question|plan|nothing|other",
 "images": true|false,
 "reaction": "accept|partial|reject|redirect|continue|none",
 "pushed_for_more": true|false,
 "reaction_quote": "the owner's key words, verbatim, under 25 words",
 "why": "one sentence"}
mode: review = judging a screen; explore = directions to pick from; build = building/fixing UI; problem-first = tracing a visible problem through code; run = the recurring/whole-product run; meta = working on the skill itself.
reaction is about how the owner's NEXT message treats what was shown:
accept = takes it as is or tells it to proceed/ship it; partial = takes some, rejects or changes some;
reject = says it is wrong, generic, slop, ugly, not what he asked; redirect = changes the question or asks for something else without judging it;
continue = asks to keep going on the same plan with no judgment ("keep going", "next"); none = no next message, an interruption, or unrelated.
pushed_for_more = the owner had to push for something bigger or wider than what was shown (composition, layout, wow, aggressive, frontier, flow, "go further").`;

const call = (prompt) => new Promise((resolve) => {
  const p = spawn("claude", ["-p", prompt, "--model", model, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence",
    "--system-prompt", RUBRIC, "--output-format", "json"], { stdio: ["ignore", "pipe", "pipe"] });
  let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => {
    try { const r = JSON.parse(o).result; resolve(JSON.parse(r.slice(r.indexOf("{"), r.lastIndexOf("}") + 1))); } catch { resolve({ error: o.slice(0, 300) }); }
  });
  setTimeout(() => p.kill(), 180000);
});

const todo = runs.filter((r) => !done[r.uuid]);
let i = 0;
const worker = async () => {
  while (i < todo.length) {
    const r = todo[i++];
    const prompt = `THE REQUEST:\n${r.request.slice(0, 1200)}\n\nTHE RUN'S LAST WORDS TO THE OWNER (tail):\n${r.final.slice(-2200)}\n\nIMAGES EMBEDDED: ${r.evidence.images_shown}, HTML RENDERS: ${r.evidence.html_render}\n\nTHE OWNER'S NEXT MESSAGE:\n${(r.next ?? "(none)").slice(0, 1500)}`;
    done[r.uuid] = await call(prompt);
    writeFileSync(outFile, JSON.stringify(done, null, 1));
    process.stdout.write(".");
  }
};
await Promise.all(Array.from({ length: jobs }, worker));
console.log(`\n${Object.keys(done).length} labelled -> ${outFile}`);
