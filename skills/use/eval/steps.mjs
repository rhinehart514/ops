#!/usr/bin/env node
// Label, per mined /use run, each step of the skill as did / skipped-said / skipped-silent / faked / n/a,
// from the run's own words checked against its tool evidence (this run and earlier runs in the session).
// "faked" means the words claim the step and no evidence in the session supports it.
//
// Usage: node steps.mjs --runs=runs.json --reactions=reactions.json --out=steps.json [--model=sonnet] [--jobs=10]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const runs = JSON.parse(readFileSync(arg("runs", "runs.json"), "utf8"));
const lab = JSON.parse(readFileSync(arg("reactions", "reactions.json"), "utf8"));
const outFile = arg("out", "steps.json");
const done = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
export const STEPS = ["history", "situation", "used_in_browser", "phone", "peers_live", "rendered_moves", "material_parts", "blind_read", "floor", "cold_read", "showed_rendered", "verdict_recorded", "return_and_not_done", "beyond", "confidence"];

const RUBRIC = `You audit one run of a design skill ("/use") against its evidence. Reply with JSON only: an object whose keys are exactly
${STEPS.join(", ")}
and whose values are one of "did", "skipped-said", "skipped-silent", "faked", "n/a".
Steps: history = read the product's verdict log, taste or accepted directions before judging; situation = wrote who arrives, the job, what should lead;
used_in_browser = used the real screen in a browser; phone = looked at it at phone width; peers_live = opened real peer products live;
rendered_moves = showed proposed changes rendered (not words only); material_parts = parts list / peer measured at 2x; blind_read = a blind parity read vs a peer;
floor = lint/states/keyboard checks; cold_read = a no-context reader; showed_rendered = put images/renders of the work in front of the owner;
verdict_recorded = wrote the owner's reaction into the verdict log; return_and_not_done = ended with what goes back to the owner and what wasn't done;
beyond = brought unrequested openings beyond the ask; confidence = attached confidence to claims.
did = the evidence shows it. skipped-said = not done and the words say so. skipped-silent = not done, the words don't say, and the request or mode needed it.
faked = the words say or imply it was done, and nothing in the evidence (tools, scripts, subagents, this run or earlier in the session) supports it.
n/a = the step doesn't apply to this request (e.g. a copy edit needs no peers). Judge only from what is given.`;

const call = (prompt) => new Promise((resolve) => {
  const p = spawn("claude", ["-p", prompt, "--model", arg("model", "sonnet"), "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence",
    "--system-prompt", RUBRIC, "--output-format", "json"], { stdio: ["ignore", "pipe", "pipe"] });
  let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => {
    try { const r = JSON.parse(o).result; resolve(JSON.parse(r.slice(r.indexOf("{"), r.lastIndexOf("}") + 1))); } catch { resolve({ error: o.slice(0, 300) }); }
  });
  setTimeout(() => p.kill(), 180000);
});
const sess = {}; for (const r of runs) (sess[r.session] ??= []).push(r);
const todo = runs.filter((r) => !r.subagent && lab[r.uuid]?.mode !== "meta" && !done[r.uuid]);
let i = 0;
const worker = async () => {
  while (i < todo.length) {
    const r = todo[i++];
    const earlier = sess[r.session].filter((x) => x.at < r.at);
    const sum = (xs) => ({ scripts: Object.assign({}, ...xs.map((x) => x.scripts)), browser_calls: xs.reduce((a, x) => a + x.evidence.browser_calls, 0), phone_evidence: xs.some((x) => x.evidence.phone),
      external_urls: [...new Set(xs.flatMap((x) => x.evidence.external_nav))].slice(0, 12), refs_read: [...new Set(xs.flatMap((x) => x.refs))], read_verdict_log: xs.some((x) => x.reads_verdict_log),
      verdict_writes: xs.reduce((a, x) => a + x.verdict_writes, 0), images_shown: xs.reduce((a, x) => a + x.evidence.images_shown + x.evidence.html_render, 0), subagents: xs.flatMap((x) => x.agents).map((a) => a.slice(0, 160)).slice(0, 6), files_edited: xs.reduce((a, x) => a + x.files_edited, 0) });
    const prompt = `MODE: ${lab[r.uuid]?.mode}\nREQUEST:\n${r.request.slice(0, 900)}\n\nEVIDENCE IN THIS RUN: ${JSON.stringify(sum([r]))}\n\nEVIDENCE EARLIER IN THE SAME SESSION: ${JSON.stringify(sum(earlier))}\n\nTHE RUN'S LAST WORDS TO THE OWNER:\n${r.final.slice(-2400)}`;
    done[r.uuid] = await call(prompt);
    writeFileSync(outFile, JSON.stringify(done, null, 1));
    process.stdout.write(".");
  }
};
await Promise.all(Array.from({ length: Number(arg("jobs", "10")) }, worker));
console.log(`\n${Object.keys(done).length} audited -> ${outFile}`);
