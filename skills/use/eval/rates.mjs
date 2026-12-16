#!/usr/bin/env node
// Rates from mined /use runs (runs.mjs) and their labels (reactions.mjs): how often each step and rule
// was followed, faked or skipped, how often what was shown got accepted, what each step costs, and
// which parts of the skill no run ever used.
//
// Usage: node rates.mjs --runs=runs.json --reactions=reactions.json [--hand=hand-labels.json] [--skill=../] [--json=rates.json]
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const runs = JSON.parse(readFileSync(arg("runs", "runs.json"), "utf8"));
const lab = JSON.parse(readFileSync(arg("reactions", "reactions.json"), "utf8"));
// Hand labels win over the rubric's: { "<run uuid>": { "reaction": "...", "why": "..." } }.
if (arg("hand")) for (const [k, v] of Object.entries(JSON.parse(readFileSync(arg("hand"), "utf8")))) lab[k] = { ...(lab[k] ?? {}), ...v, hand: true };
const skillDir = arg("skill", join(dirname(fileURLToPath(import.meta.url)), ".."));
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : "n/a");
const era = (r) => r.at < "2026-12-11" ? "1 dec08-10" : r.at < "2026-12-12" ? "2 dec11" : r.at < "2026-12-15T19:39" ? "3 dec12-15" : "4 dec15-16 (current)";
const R = runs.map((r) => ({ ...r, L: lab[r.uuid] ?? {}, era: era(r) }));
// Judged runs: a next message that judged what was shown.
const judged = (xs) => xs.filter((r) => ["accept", "partial", "reject"].includes(r.L.reaction));
const acc = (xs) => { const j = judged(xs); const a = j.filter((r) => r.L.reaction === "accept").length, p = j.filter((r) => r.L.reaction === "partial").length; return { n: xs.length, judged: j.length, accept: pct(a, j.length), accept_or_partial: pct(a + p, j.length), reject: pct(j.length - a - p, j.length) }; };
const median = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const out = {};

// ---- 1. What runs did, by mode
const modes = {}; for (const r of R) (modes[r.L.mode ?? "?"] ??= []).push(r);
out.modes = Object.fromEntries(Object.entries(modes).map(([m, xs]) => [m, xs.length]));
out.reactions = Object.fromEntries(["accept", "partial", "reject", "redirect", "continue", "none"].map((k) => [k, R.filter((r) => r.L.reaction === k).length]));
out.pushed_for_more = pct(R.filter((r) => r.L.pushed_for_more).length, R.filter((r) => r.next).length);

// ---- 2. Steps and rules: did / claimed without evidence (faked) / skipped. Product runs only (not meta).
const P = R.filter((r) => r.L.mode !== "meta" && !r.subagent);
const did = {
  "0 load product (context.mjs)": (r) => !!r.scripts.context,
  "  read why.md first": (r) => r.refs.some((f) => /why\.md|why-the-old/.test(f)),
  "  read verdict log": (r) => r.reads_verdict_log || !!r.scripts.context,
  "  read taste/voice (or context.mjs)": (r) => r.refs.some((f) => /taste|voice/.test(f)) || !!r.scripts.context,
  "1 situation written": (r) => r.claims.situation,
  "2 compose.mjs": (r) => !!r.scripts.compose,
  "2 used it in a browser": (r) => r.evidence.browser_calls > 0 || !!r.scripts.look || !!r.scripts.compose || !!r.scripts.move,
  "2 phone look": (r) => r.evidence.phone,
  "3 peers opened live": (r) => r.evidence.external_nav.length > 0 || !!r.scripts["material:spec"] || !!r.scripts["material:crops"],
  "4 move rendered (move.mjs)": (r) => !!r.scripts.move,
  "5 material spec/crops": (r) => !!r.scripts["material:spec"] || !!r.scripts["material:crops"],
  "5 blind read (material blind)": (r) => !!r.scripts["material:blind"],
  "6 floor.mjs": (r) => !!r.scripts.floor,
  "7 cold read (coldread.mjs)": (r) => !!r.scripts.coldread,
  "8 showed images / render": (r) => r.evidence.images_shown > 0 || r.evidence.html_render > 0,
  "8 verdict log written": (r) => r.verdict_writes > 0,
  "rule: Return to you / Not done": (r) => r.claims.return_to_you || r.claims.not_done,
  "rule: Beyond what you asked": (r) => r.claims.beyond,
  "rule: confidence on claims": (r) => r.claims.confidence,
  "recording of it working": (r) => r.evidence.recording > 0,
};
// A claim with no evidence in the same run counts as faked.
const claimed = {
  "2 phone look": (r) => /\b(on|at) (a |the )?phone|phone (shot|look|width)|390px|at 390/i.test(r.final),
  "3 peers opened live": (r) => /(opened|seen|looked at|captured) (it )?live|live peer|peers? (today|live)/i.test(r.final),
  "5 blind read (material blind)": (r) => /blind read|parity/i.test(r.final),
  "7 cold read (coldread.mjs)": (r) => /cold read(er)?s? (said|picked|won|ran)|cold reads?/i.test(r.final),
  "8 verdict log written": (r) => /(logged|recorded|wrote) (it |the |his |your )?(verdict|reaction)|in the verdict log/i.test(r.final),
};
const byEra = {}; for (const r of P) (byEra[r.era] ??= []).push(r);
out.steps = Object.entries(did).map(([k, f]) => {
  const row = { step: k, did: pct(P.filter(f).length, P.length) };
  for (const [e, xs] of Object.entries(byEra).sort()) row[e] = pct(xs.filter(f).length, xs.length);
  if (claimed[k]) { const c = P.filter((r) => claimed[k](r)); row.claimed_without_evidence = `${c.filter((r) => !f(r) && !r.agents.length).length} of ${c.length} claims`; }
  return row;
});
out.product_runs = P.length;

// ---- 3. Acceptance, overall, by era, by what was shown, and with vs without each step.
out.accept_overall = acc(P);
out.accept_by_era = Object.fromEntries(Object.entries(byEra).sort().map(([e, xs]) => [e, acc(xs)]));
const kinds = {}; for (const r of P) (kinds[r.L.shown_kind ?? "?"] ??= []).push(r);
out.accept_by_shown = Object.fromEntries(Object.entries(kinds).map(([k, xs]) => [k, acc(xs)]));
out.accept_with_without = Object.fromEntries(Object.entries(did).map(([k, f]) => [k, { with: acc(P.filter(f)), without: acc(P.filter((r) => !f(r))) }]));

// ---- 4. Cost: tokens and minutes, median per run, with vs without each step.
const cost = (xs) => ({ n: xs.length, median_minutes: median(xs.map((r) => r.minutes)), median_output_tokens: median(xs.map((r) => r.tokens.output)), median_new_input_tokens: median(xs.map((r) => r.tokens.input + r.tokens.cache_write)), median_tool_calls: median(xs.map((r) => r.tool_calls)) });
out.cost_overall = cost(P);
out.cost_with_without = Object.fromEntries(Object.entries(did).map(([k, f]) => [k, { with: cost(P.filter(f)), without: cost(P.filter((r) => !f(r))) }]));

// ---- 5. Never used: references and scripts in the skill today that no run opened or ran.
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(skillDir).map((p) => relative(skillDir, p)).filter((p) => /^(references|scripts|assets)\//.test(p));
const usedRefs = new Set(R.flatMap((r) => r.refs));
const usedScripts = new Set(R.flatMap((r) => Object.keys(r.scripts).map((s) => s.split(":")[0])));
out.never_used = files.filter((f) => f.startsWith("scripts/") ? !usedScripts.has(f.replace(/^scripts\//, "").replace(/\.mjs$/, "")) && !/lib\.mjs$/.test(f) : !usedRefs.has(f));
out.ref_reads = Object.fromEntries([...usedRefs].map((f) => [f, R.filter((r) => r.refs.includes(f)).length]).sort((a, b) => b[1] - a[1]));
out.script_runs = Object.fromEntries([...usedScripts].map((s) => [s, R.filter((r) => Object.keys(r.scripts).some((k) => k.split(":")[0] === s)).length]).sort((a, b) => b[1] - a[1]));

if (arg("json")) writeFileSync(arg("json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
