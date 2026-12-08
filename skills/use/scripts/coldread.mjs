#!/usr/bin/env node
// Cold read: a reader with no context sees only screenshots and says what the screen is for,
// what it would do first, and (with --compare) which option it would pick. A second call, also
// with no repo, judges whether that matches what the builder meant. Both run through the
// installed `claude` CLI in an empty folder with no settings, no MCP and no instructions.
//
// Usage: node coldread.mjs <id> --screen=<id> --shots=a.jpg[,b.jpg] [--compare=c.jpg[,d.jpg]]
//                          [--runs=3] [--label=before|after] [--model=sonnet]
import { mkdtempSync, copyFileSync, rmSync, realpathSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename, extname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { args, stop, runPath, today, home } from "../../../lib/ops.mjs";
import { useBlock, run } from "./uselib.mjs";

const { id, flag } = args();
const screenId = flag("screen");
const paths = (v) => String(v || "").split(",").filter(Boolean).map((p) => resolve(home(p)));
const shotsA = paths(flag("shots")), shotsB = paths(flag("compare"));
if (!id || !screenId || !shotsA.length) stop("usage: coldread.mjs <id> --screen=<id> --shots=a.jpg[,b.jpg] [--compare=c.jpg] [--runs=3] [--label=before]");
for (const p of [...shotsA, ...shotsB]) if (!existsSync(p)) stop(`no file at ${p}`);
const U = useBlock(id);
const screen = (U.core_screens ?? []).find((s) => s.id === screenId);
if (!screen?.intent) stop(`not configured: use.core_screens has no screen ${screenId} with an intent`, 0);
try { execFileSync("claude", ["--version"], { stdio: "ignore", timeout: 20000 }); } catch { stop("not configured: the claude CLI isn't installed or signed in; the cold read uses it", 0); }
const runs = Number(flag("runs", 3)), model = String(flag("model", "sonnet")), label = String(flag("label", "baseline"));

const SYSTEM = "You are a person seeing a product's screen for the first time. You know nothing about the product beyond what the images show. Look only at the image files in the current folder. Answer plainly and briefly.";
const fence = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };

async function readerRun(i) {
  const cwd = mkdtempSync(join(tmpdir(), "use-cold-"));
  const swap = shotsB.length && i % 2 === 1; // alternate which option is A, so position doesn't decide
  const [first, second] = swap ? [shotsB, shotsA] : [shotsA, shotsB];
  const name = (set, tag) => set.map((p, k) => { const f = `${tag}-${k + 1}${extname(p)}`; copyFileSync(p, join(cwd, f)); return f; });
  const A = name(first, "option-a"), B = second.length ? name(second, "option-b") : [];
  const prompt = B.length
    ? `Two versions of the same screen are in this folder: ${A.join(", ")} (option A) and ${B.join(", ")} (option B). Open each image. Then answer with only JSON: {"for": "<what this screen is for, one sentence>", "first": "<what you would do first, one sentence>", "pick": "A" | "B", "why": "<one sentence>", "confusing": "<what confused you, or none>"}`
    : `A screen from a product is in this folder: ${A.join(", ")} (the same screen at different sizes if there are several). Open each image. Then answer with only JSON: {"for": "<what this screen is for, one sentence>", "first": "<what you would do first, one sentence>", "confusing": "<what confused you, or none>"}`;
  const r = await run("claude", ["-p", prompt, "--model", model, "--tools", "Read", "--allowedTools", "Read", "--strict-mcp-config", "--setting-sources", "",
    "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM, "--output-format", "stream-json", "--verbose"], { cwd, timeout: 240000 });
  // Isolation: any read outside the folder fails the run.
  const reads = []; let answer = "";
  for (const line of r.out.split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "assistant") for (const b of e.message.content) if (b.type === "tool_use") reads.push(String(b.input?.file_path ?? ""));
    if (e.type === "result") answer = e.result ?? "";
  }
  const real = realpathSync(cwd);
  const outside = reads.filter((p) => p.includes("/") && !p.startsWith(cwd) && !p.startsWith(real));
  rmSync(cwd, { recursive: true, force: true });
  const ans = fence(answer);
  let pick = ans?.pick ?? null;
  if (pick && swap) pick = pick === "A" ? "B" : "A"; // map back: A always means --shots
  return { run: i + 1, swapped: !!swap, reads: reads.map((p) => basename(p)), isolation_broken: outside.length > 0, answer: ans,
    pick_of_shots: pick ? (pick === "A" ? "shots" : "compare") : null, raw: ans ? undefined : answer.slice(0, 400) };
}

async function judge(ans) {
  const prompt = `A builder meant a screen to do this: "${screen.intent}". The first thing a person should do there: "${screen.first_action ?? "not given"}".
A first-time reader, shown only a screenshot, said it is for: "${ans?.for ?? "no answer"}" and that they'd first: "${ans?.first ?? "no answer"}".
Does the reader's understanding match what the builder meant? Judge meaning, not wording. "yes" when the reader got the purpose and would take the first action or a step that leads straight to it; "partial" when one of the two is wrong or missing; "no" when both are. Don't mark down for details the builder's line mentions but a first-time reader needn't name (for example that a list is ranked). Reply with only JSON: {"match": "yes" | "partial" | "no", "why": "<one sentence>"}`;
  const cwd = mkdtempSync(join(tmpdir(), "use-cold-j-"));
  const r = await run("claude", ["-p", prompt, "--model", "haiku", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands",
    "--no-session-persistence", "--system-prompt", "You are a strict, literal grader. Reply with JSON only.", "--output-format", "json"], { cwd, timeout: 120000 });
  rmSync(cwd, { recursive: true, force: true });
  try { return fence(JSON.parse(r.out).result) ?? { match: null, why: "judge gave no JSON" }; } catch { return { match: null, why: "judge failed" }; }
}

const results = [];
for (let i = 0; i < runs; i++) {
  const res = await readerRun(i);
  res.judge = res.isolation_broken || !res.answer ? { match: null, why: res.isolation_broken ? "reader read outside its folder; run fails" : "no answer" } : await judge(res.answer);
  results.push(res);
  process.stderr.write(`run ${i + 1}: ${res.judge.match ?? "fail"}  for: ${res.answer?.for ?? "-"}${res.pick_of_shots ? `  picked ${res.pick_of_shots}` : ""}\n`);
}
const scored = results.filter((r) => r.judge.match);
const pts = { yes: 1, partial: 0.5, no: 0 };
const out = {
  id, date: today(), screen: screenId, label, model, intent: screen.intent, first_action: screen.first_action ?? null,
  shots: shotsA, compare: shotsB.length ? shotsB : undefined, runs,
  match_rate: scored.length ? Math.round((scored.reduce((s, r) => s + pts[r.judge.match], 0) / scored.length) * 100) : null,
  picks: shotsB.length ? { shots: results.filter((r) => r.pick_of_shots === "shots").length, compare: results.filter((r) => r.pick_of_shots === "compare").length } : undefined,
  results,
};
const f = runPath(id, "use", "cold");
writeFileSync(f, JSON.stringify(out, null, 2) + "\n");
console.log(`${screenId} cold read (${label}): match ${out.match_rate ?? "?"}% over ${scored.length} scored runs${out.picks ? `, picks ${JSON.stringify(out.picks)}` : ""}\nwrote ${f}`);
