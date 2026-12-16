#!/usr/bin/env node
// The scoreboard, from its sources: the owner's verdicts in the repo's design verdicts log
// (built screens, tagged `· material`, scored first), material.mjs blind reads,
// predictions (the ledger's use.predictions, resolved from that log, plus your private
// prediction log if you keep one), cold-read run files, and cro's stranger runs. Nothing here
// is typed in by an agent. The floor gates a change (an experiment is killed if its
// after-floor failed) but never scores.
//
// A ledger heading matches a log entry only exactly, after normalising (trim, spaces collapsed,
// separator dots unified). Anything this run can't settle with high confidence is listed at the end
// under "Return to the owner".
//
// Usage: node eval-use.mjs <id>                     scoreboard -> use-score-<date>.json
//        node eval-use.mjs <id> --experiment=<id>   KEEP / KILL / INCONCLUSIVE for one change
//        node eval-use.mjs <id> --reconcile         headings the ledger is missing, and candidate headings for open predictions
//        node eval-use.mjs <id> --reconcile --apply also write the high-confidence matches into use.predictions (only key "use")
import { join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { args, stop, writeRun, runFiles, latestRun, PRESENCE, today, quote, writeBlock } from "../../../lib/ops.mjs";
import { useBlock, repoOf, verdicts, tasteInEffect, predictionLog, findVerdict, normHeading, verdictLogText, blindCalibration, blindStatus, headingNamesScreen } from "./uselib.mjs";

const { id, flag } = args();
if (!id) stop("usage: eval-use.mjs <id> [--experiment=<id>] [--reconcile [--apply]]");
const U = useBlock(id);
const repo = repoOf(id, U);
// The log may be uncommitted in a shared checkout: fall back to reading it from disk (read-only).
const logText = verdictLogText(repo, id);
const log = verdicts(logText);
const find = (heading) => findVerdict(log, heading);
const readRun = (f) => { if (!f) return null; const p = f.includes("/") ? f : join(PRESENCE, id, f); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; };
const owner = []; // "Return to the owner": every low-confidence or incomplete item from this run.

// ---------- --reconcile: what the ledger hasn't linked to the log yet ----------
if (flag("reconcile")) {
  if (logText == null) stop(`no verdict log at ${repo.verdicts}; nothing to reconcile`, 0);
  const shownSet = new Set((U.shown ?? []).map((s) => normHeading(s.verdict_heading)).filter(Boolean));
  const missingFromShown = log.filter((v) => !shownSet.has(normHeading(v.heading))).map((v) => v.heading);
  const shownNotInLog = (U.shown ?? []).filter((s) => s.verdict_heading && !find(s.verdict_heading)).map((s) => ({ id: s.id, heading: s.verdict_heading }));
  const screens = U.core_screens ?? [];
  // Words for ranking: 4+ letters, minus any that appear in over a quarter of the log's headings (the product's name, "project").
  const rawWords = (t) => new Set(String(t ?? "").toLowerCase().match(/[a-z0-9/]{4,}/g) ?? []);
  const df = {}; for (const v of log) for (const w of rawWords(v.heading.split(" · ")[1])) df[w] = (df[w] ?? 0) + 1;
  const contentWords = (t) => new Set([...rawWords(t)].filter((w) => (df[w] ?? 0) <= Math.max(1, log.length / 4)));
  const open = (U.predictions ?? []).filter((p) => !find(p.verdict_heading));
  const plan = open.map((p) => {
    const screen = p.screen ? screens.find((s) => s.id === p.screen) ?? { id: p.screen } : null;
    const after = log.filter((v) => p.date && v.date >= p.date);
    if (screen) {
      const cands = after.filter((v) => headingNamesScreen(v, screen));
      const conf = cands.length === 1 ? "high" : "low";
      return { id: p.id, date: p.date, screen: screen.id, what: quote(p.what, 100), stale_heading: p.verdict_heading ?? null, candidates: cands.map((v) => v.heading), confidence: conf,
        why: cands.length === 1 ? `the one heading on or after ${p.date} naming ${screen.id}` : cands.length ? `${cands.length} headings on or after ${p.date} name ${screen.id}` : `no heading on or after ${p.date} names ${screen.id}` };
    }
    // No screen on the prediction: rank headings by words shared with what it predicted; never high.
    const w = contentWords(p.what);
    const ranked = after.map((v) => ({ v, n: [...contentWords(v.heading.split(" · ")[1])].filter((x) => w.has(x)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
    return { id: p.id, date: p.date, screen: null, what: quote(p.what, 100), stale_heading: p.verdict_heading ?? null, candidates: ranked.map((x) => x.v.heading), confidence: "low",
      why: `the prediction names no screen; ${ranked.length ? "candidates share words with what it predicted" : "no heading on or after its date shares its words"}` };
  });
  const high = plan.filter((x) => x.confidence === "high");
  console.log(`${id} reconcile against ${repo.verdicts} (${log.length} entries)`);
  console.log(`\nVerdict-log headings missing from use.shown (${missingFromShown.length}):`);
  for (const h of missingFromShown) console.log(`  - ${h}`);
  if (shownNotInLog.length) { console.log(`\nuse.shown headings the log doesn't have (${shownNotInLog.length}):`); for (const s of shownNotInLog) console.log(`  - ${s.id}: ${s.heading}`); }
  console.log(`\nOpen predictions (${open.length}; no heading that matches the log exactly):`);
  for (const x of plan) {
    console.log(`  ${x.id} (${x.date}${x.screen ? `, ${x.screen}` : ", no screen"}): ${x.confidence} - ${x.why}`);
    for (const c of x.candidates) console.log(`      ${c}`);
  }
  const applied = [];
  if (flag("apply") && high.length) {
    writeBlock(id, "use", (b) => {
      for (const x of high) {
        const p = (b.predictions ?? []).find((q) => q.id === x.id);
        if (!p || find(p.verdict_heading)) continue;
        p.verdict_heading = x.candidates[0];
        p.reconciled = { date: today(), by: "eval-use --reconcile --apply", previous_heading: x.stale_heading, rule: x.why };
        applied.push({ id: x.id, verdict_heading: x.candidates[0], previous_heading: x.stale_heading });
      }
      return b;
    });
  }
  const f = writeRun(id, "use", "reconcile", { id, date: today(), log: repo.verdicts, entries: log.length, missing_from_shown: missingFromShown, shown_not_in_log: shownNotInLog, predictions: plan,
    apply: !!flag("apply"), applied, note: "high = exactly one heading on or after the prediction's date names its screen; only those are ever applied. Everything else is the owner's call." });
  console.log(`\n${flag("apply") ? `Applied ${applied.length}:` : `High-confidence matches (${high.length}; re-run with --apply to write them):`}`);
  for (const a of flag("apply") ? applied : high.map((x) => ({ id: x.id, verdict_heading: x.candidates[0] }))) console.log(`  ${a.id} -> ${a.verdict_heading}`);
  const low = plan.filter((x) => x.confidence === "low");
  if (low.length || missingFromShown.length || shownNotInLog.length) {
    console.log("\nReturn to the owner (never applied):");
    for (const x of low) console.log(`  - ${x.id}: ${x.why}${x.candidates.length ? `; candidates: ${x.candidates.length}` : ""}`);
    if (missingFromShown.length) console.log(`  - ${missingFromShown.length} log headings no use.shown entry points to: say which were shown by use, if any`);
    for (const s of shownNotInLog) console.log(`  - ${s.id}: its heading isn't in the log (typo, or the entry was never written)`);
  }
  console.log(`wrote ${f}`);
  process.exit(0);
}

// 1. The owner's reactions to what use showed them.
const shown = (U.shown ?? []).map((s) => { const v = find(s.verdict_heading); return { ...s, verdict: v?.kind ?? "pending", words: v?.quote ? quote(v.quote, 160) : null, matched: !!v }; });
for (const s of shown) if (s.verdict_heading && !s.matched) owner.push(`shown ${s.id}: heading "${s.verdict_heading}" matches no log entry exactly (run --reconcile)`);
const judged = shown.filter((s) => s.verdict === "accept" || s.verdict === "reject");
const acc = judged.filter((s) => s.verdict === "accept").length;
// Built screens (verdicts tagged `· material`) are the main score; sketch verdicts are reported beside them.
const rateOf = (xs) => { const j = xs.filter((s) => s.verdict === "accept" || s.verdict === "reject"); const a = j.filter((s) => s.verdict === "accept").length; return { shown: xs.length, accepted: a, rejected: j.length - a, rate: j.length ? Math.round((a / j.length) * 100) : null }; };
const staged = shown.map((s) => ({ ...s, stage: find(s.verdict_heading)?.stage ?? "sketch" }));
const byStage = { material: rateOf(staged.filter((s) => s.stage === "material")), sketch: rateOf(staged.filter((s) => s.stage === "sketch")) };
// Blind reads (material.mjs blind): newest per screen.
const blind = []; { const seen = new Set(); for (const f of runFiles(id, "use", "blind").reverse()) { const r = f.read(); if (seen.has(r.screen)) continue; seen.add(r.screen);
  blind.push({ screen: r.screen, parity: r.parity, parity_screen: r.parity_screen ?? null, parity_parts: r.parity_parts ?? null, pass: r.pass, status: blindStatus(r), confidence: r.confidence ?? null, file: f.file }); } }
const acceptance = { shown: shown.length, accepted: acc, rejected: judged.length - acc, other: shown.length - judged.length, rate: judged.length ? Math.round((acc / judged.length) * 100) : null };

// 2. Predictions. Ledger ones resolve from the verdict log entry, never from memory. The private log
// adds only ids the ledger doesn't have (deduped by id).
const preds = (U.predictions ?? []).map((p) => { const v = find(p.verdict_heading); return { ...p, outcome: v ? v.kind : p.outcome ?? null, from_log_heading: !!v }; });
const plog = predictionLog(id);
const ledgerIds = new Set(preds.map((p) => p.id).filter(Boolean));
const plogOnly = plog.lines.filter((l) => !l.id || !ledgerIds.has(l.id));
const all = [...preds.map((p) => ({ id: p.id, predicted: p.predicted, outcome: p.outcome, conf: p.conf ?? null })), ...plogOnly];
const resolved = all.filter((p) => (p.outcome === "accept" || p.outcome === "reject") && p.predicted);
const hits = resolved.filter((p) => p.outcome === p.predicted).length;
const byConf = {};
for (const p of resolved) { const k = p.conf ?? "unset"; byConf[k] ??= { resolved: 0, hits: 0 }; byConf[k].resolved++; if (p.outcome === p.predicted) byConf[k].hits++; }
const nonAccept = all.filter((p) => p.predicted && p.predicted !== "accept").length;
const noHeading = preds.filter((p) => !p.from_log_heading && (p.outcome === "accept" || p.outcome === "reject")).length;
const predictions = {
  // one_sided (deprecated): the old failure flag. Kept for readers; the share below is a stat, not a failure.
  one_sided: all.length >= 6 && nonAccept / all.length < 0.25,
  non_accept_predicted: nonAccept, non_accept_share: all.length ? Math.round((nonAccept / all.length) * 100) : null,
  non_accept_note: "The skill asks that about one in four predictions take a side other than accept; below that, the hit rate says little. A stat, not a failure.",
  made: all.length, from_ledger: preds.length, from_private_log: plogOnly.length, private_log_duplicates_skipped: plog.lines.length - plogOnly.length,
  resolved: resolved.length, resolved_without_log_heading: noHeading, hits,
  hit_rate: resolved.length ? Math.round((hits / resolved.length) * 100) : null, by_confidence: byConf };
const openPreds = preds.filter((p) => !p.from_log_heading).length;
if (openPreds) owner.push(`${openPreds} of ${preds.length} ledger predictions have no heading that matches the log exactly${noHeading ? ` (${noHeading} carry an outcome typed without one)` : ""}; run --reconcile`);

// 3. Cold reads: newest per screen and label.
const cold = []; { const seen = new Set(); for (const f of runFiles(id, "use", "cold").reverse()) { const r = f.read(); const k = `${r.screen}:${r.label}`; if (seen.has(k)) continue; seen.add(k);
  cold.push({ screen: r.screen, label: r.label, match_rate: r.match_rate, dimensions: r.dimensions ? Object.fromEntries(Object.entries(r.dimensions).map(([d, v]) => [d, v.status])) : null, file: f.file }); } }
for (const c of cold) for (const [d, s] of Object.entries(c.dimensions ?? {})) if (s === "incomplete") owner.push(`cold read ${c.screen} (${c.label}): ${d} incomplete`);

// 4. cro on changed screens: the jobs experiments name, from the newest stranger file.
const st = latestRun(id, null, "stranger");
const jobs = [...new Set((U.experiments ?? []).flatMap((e) => e.jobs ?? []))];
const cro = st ? { file: st.file, jobs: Object.fromEntries(jobs.filter((j) => st.data.tasks?.[j]).map((j) => [j, st.data.tasks[j]])) } : null;

// 5. Is the blind gate calibrated against the owner's own material accepts?
const calibration = blindCalibration(id, U, log);
// The log itself, linked to the ledger or not: what the owner actually said. The ledger's shown list
// misses most entries (headings must match exactly), so this is the count to read first.
const kinds = (xs) => ({ entries: xs.length, accept: xs.filter((v) => v.kind === "accept").length, mixed_or_direction: xs.filter((v) => v.kind === "mixed" || v.kind === "direction").length, reject: xs.filter((v) => v.kind === "reject").length });
const fromLog = { all: kinds(log), material: kinds(log.filter((v) => v.stage === "material")) };
// Each gate against the verdicts: a verdict whose heading names a ledger screen, beside the blind runs on
// that screen within a day. Agree: pass with accept, or fail with anything else.
const blindRuns = runFiles(id, "use", "blind").map((f) => { let d = null; try { d = f.read(); } catch {} return { file: f.file, date: f.date, screen: d?.screen ?? null, status: blindStatus(d) }; });
const gateVsVerdicts = [];
for (const v of log) for (const sc of (U.core_screens ?? []).filter((s) => headingNamesScreen(v, s))) {
  const near = blindRuns.filter((r) => r.screen && (r.screen === sc.id || r.screen.startsWith(`${sc.id}-`)) && Math.abs(Date.parse(r.date) - Date.parse(v.date)) <= 86400000 && r.status !== "incomplete");
  if (!near.length) continue;
  const passed = near.some((r) => r.status === "pass");
  gateVsVerdicts.push({ verdict: v.heading, kind: v.kind, screen: sc.id, blind_runs: near.length, blind: passed ? "pass" : "fail", agree: passed === (v.kind === "accept") });
}
for (const g of gateVsVerdicts.filter((x) => !x.agree)) owner.push(`blind read disagreed with the owner on ${g.screen}: ${g.blind} vs "${g.verdict}"`);
if (calibration.gate !== "calibrated") owner.push(`blind gate ${calibration.gate} (${calibration.passing} of ${calibration.blind_runs} runs pass, ${calibration.accepted_with_blind_run} material-accepted screens with a nearby run): blind results are low confidence`);
for (const b of blind) if (b.status === "incomplete") owner.push(`blind read ${b.screen}: incomplete`);

function judgeExperiment(e) {
  const reasons = [];
  const v = find(e.verdict_heading);
  const cb = readRun(e.before?.cold), ca = readRun(e.after?.cold);
  const sb = readRun(e.before?.stranger), sa = readRun(e.after?.stranger);
  const fl = readRun(e.floor_after);
  const floorStatus = fl ? fl.status ?? (fl.pass === true ? "pass" : fl.pass === false ? "fail" : "incomplete") : null;
  let kill = false, keep = false;
  if (floorStatus === "fail") { kill = true; reasons.push("floor failed after the change"); }
  if (v?.kind === "reject") { kill = true; reasons.push(`the owner rejected it (${v.heading})`); }
  if (cb && ca && cb.match_rate != null && ca.match_rate != null && ca.match_rate < cb.match_rate) { kill = true; reasons.push(`cold-read match fell ${cb.match_rate}% -> ${ca.match_rate}%`); }
  if (sb && sa) for (const j of e.jobs ?? []) for (const d of Object.keys(sa.tasks?.[j] ?? {})) {
    const b = sb.tasks?.[j]?.[d], a = sa.tasks[j][d];
    if (!b || b.runs < 3 || a.runs < 3) { reasons.push(`${j} ${d}: fewer than 3 stranger runs, not judged`); continue; }
    if (a.pass_rate < b.pass_rate) { kill = true; reasons.push(`${j} ${d}: finish rate ${b.pass_rate}% -> ${a.pass_rate}%`); }
    else reasons.push(`${j} ${d}: finish ${b.pass_rate}% -> ${a.pass_rate}%, clicks ${b.median_clicks} -> ${a.median_clicks}, seconds ${b.median_seconds_to_goal} -> ${a.median_seconds_to_goal}`);
  }
  // KEEP needs all three: the owner's accept, a floor that passed after the change, and an after cold read.
  const missing = [];
  if (!kill && v?.kind === "accept") {
    if (floorStatus !== "pass") missing.push(fl ? `the after-floor is ${floorStatus}, not pass` : "no after-floor run (floor_after)");
    if (!ca) missing.push("no after cold read (after.cold)");
    if (missing.length) reasons.push(`the owner accepted it (${v.heading}), but ${missing.join(" and ")}`);
    else { keep = true; reasons.push(`the owner accepted it (${v.heading}), the floor passed after, and an after cold read exists`); }
  }
  if (!v) reasons.push(e.verdict_heading ? `no log entry matches "${e.verdict_heading}" exactly` : "no reaction from the owner in the verdict log yet");
  const verdict = kill ? "KILL" : keep ? "KEEP" : "INCONCLUSIVE";
  return { id: e.id, verdict, reasons, missing, cold: { before: cb?.match_rate ?? null, after: ca?.match_rate ?? null }, floor_after: fl ? fl.pass ?? null : null, floor_after_status: floorStatus };
}

if (flag("experiment")) {
  const e = (U.experiments ?? []).find((x) => x.id === flag("experiment"));
  if (!e) stop(`no experiment ${flag("experiment")} in use.experiments`);
  const r = judgeExperiment(e);
  console.log(`${r.id}: ${r.verdict}\n  ${r.reasons.join("\n  ")}`);
  if (r.verdict === "INCONCLUSIVE") console.log(`Return to the owner: ${r.id} is inconclusive${r.missing.length ? ` (${r.missing.join("; ")})` : ""}`);
  process.exit(0);
}
const experiments = (U.experiments ?? []).map(judgeExperiment);
for (const e of experiments) if (e.verdict === "INCONCLUSIVE") owner.push(`experiment ${e.id}: INCONCLUSIVE${e.missing.length ? ` (${e.missing.join("; ")})` : ""}`);
if (logText == null) owner.unshift(`no verdict log at ${repo.verdicts}: every owner score is incomplete`);
const taste = tasteInEffect();
const out = { id, date: today(), mode: U.mode ?? "readiness",
  taste: taste.map((t) => ({ file: t.file, source: t.source })),
  score: { material: byStage.material, sketch: byStage.sketch, acceptance, predictions, blind, cold_reads: cold, cro },
  calibration,
  experiments,
  shown,
  verdict_log: { path: repo.verdicts, found: logText != null, ...fromLog.all, material: fromLog.material },
  gate_vs_verdicts: gateVsVerdicts,
  return_to_owner: owner,
  note: "Floor results gate experiments and never enter the score." };
const f = writeRun(id, "use", "score", out);
console.log(`${id} use score ${out.date} (${out.mode})`);
console.log(`  taste: ${taste.map((t) => `${t.file} ${t.source === "own" ? "yours" : "default"}`).join(", ")}`);
console.log(`  verdict log: ${logText == null ? `not found at ${repo.verdicts}` : `${log.length} entries: ${fromLog.all.accept} accept, ${fromLog.all.mixed_or_direction} mixed or direction, ${fromLog.all.reject} reject (built: ${fromLog.material.entries})  <- what the owner said, linked to the ledger or not`}`);
console.log(`  built (material): ${byStage.material.shown} shown, ${byStage.material.accepted} accepted, ${byStage.material.rejected} rejected${byStage.material.rate != null ? ` (${byStage.material.rate}%)` : ""}  <- the main score`);
console.log(`  sketches: ${byStage.sketch.shown} shown, ${byStage.sketch.accepted} accepted, ${byStage.sketch.rejected} rejected${byStage.sketch.rate != null ? ` (${byStage.sketch.rate}%)` : ""}`);
for (const b of blind) console.log(`  blind read ${b.screen}: ${b.status}, ours taken as shipped ${b.parity ?? "?"}%${b.parity_screen != null || b.parity_parts != null ? ` (screen ${b.parity_screen ?? "-"}%, parts ${b.parity_parts ?? "-"}%)` : " (screen and parts merged; older run)"}`);
console.log(`  owner, all stages: ${acceptance.shown} shown, ${acceptance.accepted} accepted, ${acceptance.rejected} rejected${acceptance.rate != null ? ` (${acceptance.rate}%)` : ""}`);
console.log(`  predictions: ${predictions.made} made, ${predictions.resolved} resolved${predictions.hit_rate != null ? `, hit rate ${predictions.hit_rate}%` : ""}${predictions.resolved_without_log_heading ? ` (${predictions.resolved_without_log_heading} resolved from a typed outcome, not a log heading)` : ""}${plog.exists ? "" : " (no private prediction log)"}${predictions.private_log_duplicates_skipped ? `, ${predictions.private_log_duplicates_skipped} private-log duplicates skipped` : ""}`);
console.log(`  predictions other than accept: ${nonAccept} of ${all.length}${predictions.non_accept_share != null ? ` (${predictions.non_accept_share}%)` : ""}. The skill asks for about one in four so the hit rate means something.`);
for (const c of cold) console.log(`  cold read ${c.screen} (${c.label}): ${c.match_rate ?? "?"}%${c.dimensions ? `  ${Object.entries(c.dimensions).map(([d, s]) => `${d} ${s}`).join(", ")}` : ""}`);
console.log(`  cro: ${cro ? `${cro.file}${jobs.length ? "" : " (no experiment names a job yet)"}` : "no stranger run yet"}`);
for (const e of experiments) console.log(`  ${e.id}: ${e.verdict}`);
console.log(`  calibration: ${calibration.blind_runs} blind runs, ${calibration.share_passing ?? "?"}% passing; ${calibration.accepted_screens.length} material-accepted screens, ${calibration.accepted_with_blind_run} with a blind run within ${calibration.window_days} days${calibration.accepted_screens.length ? ` (${calibration.accepted_screens.map((a) => `${a.screen} ${a.blind_status ?? "no run"}`).join(", ")})` : ""}`);
console.log(`  gate: ${calibration.gate}. ${calibration.meaning}`);
console.log(`  blind read vs verdicts: ${gateVsVerdicts.length ? `${gateVsVerdicts.filter((g) => g.agree).length} of ${gateVsVerdicts.length} agree (${gateVsVerdicts.map((g) => `${g.screen} ${g.blind} vs ${g.kind}`).join("; ")})` : "no verdict has a blind run on its screen within a day"}`);
if (owner.length) console.log(`Return to the owner:\n  - ${owner.join("\n  - ")}`);
console.log(`wrote ${f}`);
