#!/usr/bin/env node
// Cold read: a reader with no context sees one screenshot at a time and says what it noticed, what
// the page is for, what it offers, what it would do first, what other ways it sees to do the same
// thing, and what it expects next. Every shot (each device, each option) gets its own independent
// read: never one answer across several images. A second call, also with no repo, judges each read
// on four separate counts against the ledger's screen:
//   purpose          vs intent
//   priority         the main thing it offers vs lead_capability (incomplete when not written)
//   first_move       what it would do first vs first_action (incomplete when not written)
//   discoverability  did it see the ways in `alternatives` (incomplete when not written)
// Each is yes | partial | no | incomplete. With --compare, a preference run (which would you pick)
// follows the independent reads, as separate calls, with A/B order swapped on alternate runs.
// Both run through the installed `claude` CLI in an empty folder with no settings, no MCP and no instructions.
//
// Usage: node coldread.mjs <id> --screen=<id> --shots=a.jpg[,b.jpg] [--compare=c.jpg[,d.jpg]]
//                          [--runs=3] [--label=before|after] [--model=sonnet]
import { mkdtempSync, copyFileSync, rmSync, realpathSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename, extname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { args, stop, runPath, today, home } from "../../../lib/ops.mjs";
import { useBlock, run, requireValues } from "./uselib.mjs";

const { id, flag } = args();
requireValues(flag, ["screen", "shots", "label", "model", "runs", "compare"]);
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
const alternatives = Array.isArray(screen.alternatives) ? screen.alternatives : screen.alternatives ? [String(screen.alternatives)] : [];

const SYSTEM = "You are a person seeing a product's screen for the first time. You know nothing about the product beyond what the images show. Look only at the image files in the current folder. Answer plainly and briefly.";
const fence = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };

// One reader call in a fresh folder holding only `files` (copied under neutral names). Isolation: any read outside the folder fails the run.
async function reader(files, prompt) {
  const cwd = mkdtempSync(join(tmpdir(), "use-cold-"));
  for (const [src, name] of files) copyFileSync(src, join(cwd, name));
  const r = await run("claude", ["-p", prompt, "--model", model, "--tools", "Read", "--allowedTools", "Read", "--strict-mcp-config", "--setting-sources", "",
    "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM, "--output-format", "stream-json", "--verbose"], { cwd, timeout: 240000 });
  const reads = []; let answer = "";
  for (const line of r.out.split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "assistant") for (const b of e.message.content) if (b.type === "tool_use") reads.push(String(b.input?.file_path ?? ""));
    if (e.type === "result") answer = e.result ?? "";
  }
  const real = realpathSync(cwd);
  const outside = reads.filter((p) => p.includes("/") && !p.startsWith(cwd) && !p.startsWith(real));
  rmSync(cwd, { recursive: true, force: true });
  const ans = outside.length ? null : fence(answer);
  return { reads: reads.map((p) => basename(p)), isolation_broken: outside.length > 0, answer: ans, raw: ans ? undefined : answer.slice(0, 400) };
}

const READ_PROMPT = (f) => `A screen from a product is in this folder: ${f}. Open it. Then answer with only JSON: {"noticed_first": "<what you noticed first>", "noticed_next": "<what you noticed next>", "for": "<what this page is for, one sentence>", "main_offer": "<the main thing it offers you, one sentence>", "first": "<what you would do first, one sentence>", "alternatives": ["<another way you see on this screen to do the same thing>", "..."], "expect_next": "<what you expect to happen after that first move>", "confusing": "<what confused you, or none>"}`;

async function judge(ans) {
  const lead = screen.lead_capability ?? null, fa = screen.first_action ?? null;
  const prompt = `A builder meant a screen to do this: "${screen.intent}".
${lead ? `The main thing it should offer: "${lead}".` : ""}
${fa ? `The first thing a person should do there: "${fa}".` : ""}
${alternatives.length ? `Other ways to do the same thing that the screen offers: ${alternatives.map((a) => `"${a}"`).join(", ")}.` : ""}
A first-time reader, shown only a screenshot, said:
- it is for: "${ans?.for ?? "no answer"}"
- the main thing it offers: "${ans?.main_offer ?? "no answer"}"
- they would first: "${ans?.first ?? "no answer"}"
- other ways they see to do the same thing: ${JSON.stringify(ans?.alternatives ?? [])}
Judge meaning, not wording, each on its own. Don't mark down for details the builder's lines mention but a first-time reader needn't name (for example that a list is ranked).
purpose: did the reader get what the screen is for? ${lead ? "priority: is the reader's main thing the builder's main thing?" : ""} ${fa ? "first_move: would the reader take the first action, or a step that leads straight to it?" : ""} ${alternatives.length ? "discoverability: did the reader see the builder's other ways (yes all, partial some, no none)?" : ""}
"yes", "partial" or "no" for each. Reply with only JSON: {"purpose": "...", ${lead ? `"priority": "...", ` : ""}${fa ? `"first_move": "...", ` : ""}${alternatives.length ? `"discoverability": "...", ` : ""}"why": "<one sentence>"}`;
  const cwd = mkdtempSync(join(tmpdir(), "use-cold-j-"));
  const r = await run("claude", ["-p", prompt, "--model", "haiku", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands",
    "--no-session-persistence", "--system-prompt", "You are a strict, literal grader. Reply with JSON only.", "--output-format", "json"], { cwd, timeout: 120000 });
  rmSync(cwd, { recursive: true, force: true });
  let j = null; try { j = fence(JSON.parse(r.out).result); } catch {}
  const ok = (v) => (["yes", "partial", "no"].includes(v) ? v : "incomplete");
  const out = {
    purpose: ok(j?.purpose),
    priority: lead ? ok(j?.priority) : "incomplete",
    first_move: fa ? ok(j?.first_move) : "incomplete",
    discoverability: alternatives.length ? ok(j?.discoverability) : "incomplete",
    why: j?.why ?? (j ? null : "judge gave no JSON"),
    missing: [!lead && "no lead_capability written", !fa && "no first_action written", !alternatives.length && "no alternatives written"].filter(Boolean),
  };
  // match (deprecated, the old single verdict): purpose and first move together, as before.
  const pf = [out.purpose, out.first_move].filter((x) => x !== "incomplete");
  out.match = !pf.length ? null : pf.every((x) => x === "yes") ? "yes" : pf.every((x) => x === "no") ? "no" : "partial";
  return out;
}

// 1. Independent reads: every shot, every run, alone in its folder.
const sets = [["shots", shotsA], ...(shotsB.length ? [["compare", shotsB]] : [])];
const results = [];
for (let i = 0; i < runs; i++) for (const [set, files] of sets) for (const shot of files) {
  const name = `screen${extname(shot)}`;
  const res = { run: i + 1, set, shot, swapped: false, ...(await reader([[shot, name]], READ_PROMPT(name))) };
  res.judge = res.isolation_broken || !res.answer
    ? { match: null, purpose: "incomplete", priority: "incomplete", first_move: "incomplete", discoverability: "incomplete", why: res.isolation_broken ? "reader read outside its folder; run fails" : "no answer" }
    : await judge(res.answer);
  res.pick_of_shots = null;
  results.push(res);
  process.stderr.write(`run ${i + 1} ${set} ${basename(shot)}: purpose ${res.judge.purpose}, priority ${res.judge.priority}, first ${res.judge.first_move}, alternatives ${res.judge.discoverability}  for: ${res.answer?.for ?? "-"}\n`);
}

// 2. Preference, a separate run after the independent reads: both options in one folder, order swapped on alternate runs.
const preference = [];
if (shotsB.length) for (let i = 0; i < runs; i++) {
  const swap = i % 2 === 1; // alternate which option is A, so position doesn't decide
  const [first, second] = swap ? [shotsB, shotsA] : [shotsA, shotsB];
  const A = first.map((p, k) => [p, `option-a-${k + 1}${extname(p)}`]), B = second.map((p, k) => [p, `option-b-${k + 1}${extname(p)}`]);
  const prompt = `Two versions of the same screen are in this folder: ${A.map((x) => x[1]).join(", ")} (option A) and ${B.map((x) => x[1]).join(", ")} (option B). Open each image. Which would you pick to use? Answer with only JSON: {"pick": "A" | "B", "why": "<one sentence>"}`;
  const r = await reader([...A, ...B], prompt);
  let pick = r.answer?.pick ?? null;
  if (pick && swap) pick = pick === "A" ? "B" : "A"; // map back: A always means --shots
  preference.push({ run: i + 1, swapped: swap, reads: r.reads, isolation_broken: r.isolation_broken, pick_of_shots: pick ? (pick === "A" ? "shots" : "compare") : null, why: r.answer?.why ?? null, raw: r.raw });
  process.stderr.write(`preference run ${i + 1}: picked ${preference.at(-1).pick_of_shots ?? "nothing"}\n`);
}

// Per dimension, over the --shots reads: majority yes = pass, majority no = fail, otherwise incomplete (mixed, or not judged).
const DIMS = ["purpose", "priority", "first_move", "discoverability"];
const pts = { yes: 1, partial: 0.5, no: 0 };
function dims(rs) {
  return Object.fromEntries(DIMS.map((d) => {
    const v = rs.map((r) => r.judge[d]); const sc = v.filter((x) => x in pts);
    const c = { yes: 0, partial: 0, no: 0, incomplete: 0 }; for (const x of v) c[x in c ? x : "incomplete"]++;
    const status = !sc.length ? "incomplete" : c.yes * 2 > sc.length ? "pass" : c.no * 2 > sc.length ? "fail" : "incomplete";
    return [d, { ...c, rate: sc.length ? Math.round((sc.reduce((s, x) => s + pts[x], 0) / sc.length) * 100) : null, status }];
  }));
}
const mine = results.filter((r) => r.set === "shots");
const scored = mine.filter((r) => r.judge.match);
const rate = (rs) => { const s = rs.filter((r) => r.judge.match); return s.length ? Math.round((s.reduce((a, r) => a + pts[r.judge.match], 0) / s.length) * 100) : null; };
const byShot = Object.fromEntries([...shotsA, ...shotsB].map((s) => [s, dims(results.filter((r) => r.shot === s))]));
const dimensions = dims(mine);
const out = {
  id, date: today(), screen: screenId, label, model, intent: screen.intent, first_action: screen.first_action ?? null,
  lead_capability: screen.lead_capability ?? null, alternatives: alternatives.length ? alternatives : null,
  shots: shotsA, compare: shotsB.length ? shotsB : undefined, runs,
  // match_rate (kept): purpose + first move over the --shots reads, as before. Read `dimensions` for the four counts.
  match_rate: rate(mine), match_rate_compare: shotsB.length ? rate(results.filter((r) => r.set === "compare")) : undefined,
  dimensions, dimensions_compare: shotsB.length ? dims(results.filter((r) => r.set === "compare")) : undefined, by_shot: byShot,
  reads_per_run: shotsA.length + shotsB.length,
  picks: shotsB.length ? { shots: preference.filter((r) => r.pick_of_shots === "shots").length, compare: preference.filter((r) => r.pick_of_shots === "compare").length } : undefined,
  preference: shotsB.length ? preference : undefined,
  incomplete: DIMS.filter((d) => dimensions[d].status === "incomplete"),
  results,
};
const f = runPath(id, "use", "cold");
writeFileSync(f, JSON.stringify(out, null, 2) + "\n");
console.log(`${screenId} cold read (${label}): match ${out.match_rate ?? "?"}% over ${scored.length} scored reads (${mine.length} reads of ${shotsA.length} shot${shotsA.length === 1 ? "" : "s"} x ${runs} runs)${out.picks ? `, picks ${JSON.stringify(out.picks)}` : ""}`);
for (const d of DIMS) { const x = dimensions[d]; console.log(`  ${d.padEnd(16)} ${x.status.padEnd(10)} yes ${x.yes}, partial ${x.partial}, no ${x.no}, incomplete ${x.incomplete}${x.rate != null ? ` (${x.rate}%)` : ""}`); }
const miss = [!screen.lead_capability && "lead_capability", !screen.first_action && "first_action", !alternatives.length && "alternatives"].filter(Boolean);
if (out.incomplete.length) console.log(`Return to the owner: ${out.incomplete.join(", ")} incomplete${miss.length ? ` (use.core_screens.${screenId} has no ${miss.join(", ")})` : ""}`);
console.log(`wrote ${f}`);
