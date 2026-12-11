#!/usr/bin/env node
// The scoreboard, from its sources: the owner's verdicts in the repo's design verdicts log
// (built screens, tagged `· material`, scored first), material.mjs blind reads,
// predictions (the ledger's use.predictions, resolved from that log, plus your private
// prediction log if you keep one), cold-read run files, and cro's stranger runs. Nothing here
// is typed in by an agent. The floor gates a change (an experiment is killed if its
// after-floor failed) but never scores.
//
// Usage: node eval-use.mjs <id>                     scoreboard -> use-score-<date>.json
//        node eval-use.mjs <id> --experiment=<id>   KEEP / KILL / INCONCLUSIVE for one change
import { join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { args, stop, writeRun, runFiles, latestRun, PRESENCE, today, quote } from "../../../lib/ops.mjs";
import { useBlock, repoOf, repoRead, verdicts, tasteInEffect, predictionLog } from "./uselib.mjs";

const { id, flag } = args();
if (!id) stop("usage: eval-use.mjs <id> [--experiment=<id>]");
const U = useBlock(id);
const repo = repoOf(id, U);
// The log may be uncommitted in a shared checkout: fall back to reading it from disk (read-only).
const logText = repo.path ? (repoRead(repo, repo.verdicts) ?? (repo.ref ? repoRead({ ...repo, ref: null }, repo.verdicts) : null)) : null;
const log = verdicts(logText);
const find = (heading) => (heading ? log.find((v) => v.heading === heading || v.heading.includes(heading)) : null);
const readRun = (f) => { if (!f) return null; const p = f.includes("/") ? f : join(PRESENCE, id, f); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; };

// 1. The owner's reactions to what use showed them.
const shown = (U.shown ?? []).map((s) => { const v = find(s.verdict_heading); return { ...s, verdict: v?.kind ?? "pending", words: v?.quote ? quote(v.quote, 160) : null }; });
const judged = shown.filter((s) => s.verdict === "accept" || s.verdict === "reject");
const acc = judged.filter((s) => s.verdict === "accept").length;
// Built screens (verdicts tagged `· material`) are the main score; sketch verdicts are reported beside them.
const rateOf = (xs) => { const j = xs.filter((s) => s.verdict === "accept" || s.verdict === "reject"); const a = j.filter((s) => s.verdict === "accept").length; return { shown: xs.length, accepted: a, rejected: j.length - a, rate: j.length ? Math.round((a / j.length) * 100) : null }; };
const staged = shown.map((s) => ({ ...s, stage: find(s.verdict_heading)?.stage ?? "sketch" }));
const byStage = { material: rateOf(staged.filter((s) => s.stage === "material")), sketch: rateOf(staged.filter((s) => s.stage === "sketch")) };
// Blind reads (material.mjs blind): newest per screen.
const blind = []; { const seen = new Set(); for (const f of runFiles(id, "use", "blind").reverse()) { const r = f.read(); if (seen.has(r.screen)) continue; seen.add(r.screen); blind.push({ screen: r.screen, parity: r.parity, pass: r.pass, file: f.file }); } }
const acceptance = { shown: shown.length, accepted: acc, rejected: judged.length - acc, other: shown.length - judged.length, rate: judged.length ? Math.round((acc / judged.length) * 100) : null };

// 2. Predictions. Ledger ones resolve from the verdict log entry, never from memory.
const preds = (U.predictions ?? []).map((p) => { const v = find(p.verdict_heading); return { ...p, outcome: v ? v.kind : p.outcome ?? null }; });
const plog = predictionLog(id);
const all = [...preds.map((p) => ({ predicted: p.predicted, outcome: p.outcome, conf: p.conf ?? null })), ...plog.lines];
const resolved = all.filter((p) => (p.outcome === "accept" || p.outcome === "reject") && p.predicted);
const hits = resolved.filter((p) => p.outcome === p.predicted).length;
const byConf = {};
for (const p of resolved) { const k = p.conf ?? "unset"; byConf[k] ??= { resolved: 0, hits: 0 }; byConf[k].resolved++; if (p.outcome === p.predicted) byConf[k].hits++; }
// A log that only ever predicts accept says little: at least one in four should take the other side.
const nonAccept = all.filter((p) => p.predicted && p.predicted !== "accept").length;
const predictions = { one_sided: all.length >= 6 && nonAccept / all.length < 0.25, non_accept_predicted: nonAccept, made: all.length, from_ledger: preds.length, from_private_log: plog.lines.length, resolved: resolved.length, hits,
  hit_rate: resolved.length ? Math.round((hits / resolved.length) * 100) : null, by_confidence: byConf };

// 3. Cold reads: newest per screen and label.
const cold = []; { const seen = new Set(); for (const f of runFiles(id, "use", "cold").reverse()) { const r = f.read(); const k = `${r.screen}:${r.label}`; if (seen.has(k)) continue; seen.add(k); cold.push({ screen: r.screen, label: r.label, match_rate: r.match_rate, file: f.file }); } }

// 4. cro on changed screens: the jobs experiments name, from the newest stranger file.
const st = latestRun(id, null, "stranger");
const jobs = [...new Set((U.experiments ?? []).flatMap((e) => e.jobs ?? []))];
const cro = st ? { file: st.file, jobs: Object.fromEntries(jobs.filter((j) => st.data.tasks?.[j]).map((j) => [j, st.data.tasks[j]])) } : null;

function judgeExperiment(e) {
  const reasons = [];
  const v = find(e.verdict_heading);
  const cb = readRun(e.before?.cold), ca = readRun(e.after?.cold);
  const sb = readRun(e.before?.stranger), sa = readRun(e.after?.stranger);
  const fl = readRun(e.floor_after);
  let kill = false, keep = false;
  if (fl && fl.pass === false) { kill = true; reasons.push("floor failed after the change"); }
  if (v?.kind === "reject") { kill = true; reasons.push(`the owner rejected it (${v.heading})`); }
  if (cb && ca && cb.match_rate != null && ca.match_rate != null && ca.match_rate < cb.match_rate) { kill = true; reasons.push(`cold-read match fell ${cb.match_rate}% -> ${ca.match_rate}%`); }
  if (sb && sa) for (const j of e.jobs ?? []) for (const d of Object.keys(sa.tasks?.[j] ?? {})) {
    const b = sb.tasks?.[j]?.[d], a = sa.tasks[j][d];
    if (!b || b.runs < 3 || a.runs < 3) { reasons.push(`${j} ${d}: fewer than 3 stranger runs, not judged`); continue; }
    if (a.pass_rate < b.pass_rate) { kill = true; reasons.push(`${j} ${d}: finish rate ${b.pass_rate}% -> ${a.pass_rate}%`); }
    else reasons.push(`${j} ${d}: finish ${b.pass_rate}% -> ${a.pass_rate}%, clicks ${b.median_clicks} -> ${a.median_clicks}, seconds ${b.median_seconds_to_goal} -> ${a.median_seconds_to_goal}`);
  }
  if (!kill && v?.kind === "accept") { keep = true; reasons.push(`the owner accepted it (${v.heading})`); }
  if (!v) reasons.push("no reaction from the owner in the verdict log yet");
  return { id: e.id, verdict: kill ? "KILL" : keep ? "KEEP" : "INCONCLUSIVE", reasons, cold: { before: cb?.match_rate ?? null, after: ca?.match_rate ?? null }, floor_after: fl ? fl.pass : null };
}

if (flag("experiment")) {
  const e = (U.experiments ?? []).find((x) => x.id === flag("experiment"));
  if (!e) stop(`no experiment ${flag("experiment")} in use.experiments`);
  const r = judgeExperiment(e);
  console.log(`${r.id}: ${r.verdict}\n  ${r.reasons.join("\n  ")}`);
  process.exit(0);
}
const taste = tasteInEffect();
const out = { id, date: today(), mode: U.mode ?? "readiness",
  taste: taste.map((t) => ({ file: t.file, source: t.source })),
  score: { material: byStage.material, sketch: byStage.sketch, acceptance, predictions, blind, cold_reads: cold, cro },
  experiments: (U.experiments ?? []).map(judgeExperiment),
  shown,
  verdict_log: { path: repo.verdicts, found: logText != null, entries: log.length, accept: log.filter((v) => v.kind === "accept").length, reject: log.filter((v) => v.kind === "reject").length },
  note: "Floor results gate experiments and never enter the score." };
const f = writeRun(id, "use", "score", out);
console.log(`${id} use score ${out.date} (${out.mode})`);
console.log(`  taste: ${taste.map((t) => `${t.file} ${t.source === "own" ? "yours" : "default"}`).join(", ")}`);
console.log(`  verdict log: ${logText == null ? `not found at ${repo.verdicts}` : `${log.length} entries`}`);
console.log(`  built (material): ${byStage.material.shown} shown, ${byStage.material.accepted} accepted, ${byStage.material.rejected} rejected${byStage.material.rate != null ? ` (${byStage.material.rate}%)` : ""}  <- the main score`);
console.log(`  sketches: ${byStage.sketch.shown} shown, ${byStage.sketch.accepted} accepted, ${byStage.sketch.rejected} rejected${byStage.sketch.rate != null ? ` (${byStage.sketch.rate}%)` : ""}`);
for (const b of blind) console.log(`  blind read ${b.screen}: ours taken as shipped ${b.parity ?? "?"}% (${b.pass ? "pass" : "not yet"})`);
console.log(`  owner, all stages: ${acceptance.shown} shown, ${acceptance.accepted} accepted, ${acceptance.rejected} rejected${acceptance.rate != null ? ` (${acceptance.rate}%)` : ""}`);
if (predictions.one_sided) console.log(`  predictions are one-sided: ${nonAccept} of ${all.length} predicted anything but accept, so the hit rate says little`);
console.log(`  predictions: ${predictions.made} made, ${predictions.resolved} resolved${predictions.hit_rate != null ? `, hit rate ${predictions.hit_rate}%` : ""}${plog.exists ? "" : " (no private prediction log)"}`);
for (const c of cold) console.log(`  cold read ${c.screen} (${c.label}): ${c.match_rate ?? "?"}%`);
console.log(`  cro: ${cro ? `${cro.file}${jobs.length ? "" : " (no experiment names a job yet)"}` : "no stranger run yet"}`);
for (const e of out.experiments) console.log(`  ${e.id}: ${e.verdict}`);
console.log(`wrote ${f}`);
