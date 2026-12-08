#!/usr/bin/env node
// mon verdict: judges every shipped bet from the real source, never from a typed number.
//
// A bet's pass_bar is { metric, exposure_metric?, min_count } where metric and exposure_metric
// are ids in mon.metrics. The script counts the bet's window before and after `shipped`, and an
// unchanged control metric (bet.control) over the same dates, then says:
//   inconclusive  below the minimum sample in either window (100 exposures and 10 conversions per
//                 window, or the bet's own stricter min_count), or the change doesn't clear the
//                 noise, or there is no control to rule out a season or launch
//   kept          the rate (or the count, with no exposure metric) rose, z >= 1.96, and beat an
//                 unchanged control over the same dates
//   harmed        it fell the same way
// A pass bar set below 10 conversions is flagged: it can only ever read inconclusive.
// After kill_date, a bet that isn't `kept` is marked `kill`.
//
// Usage: node verdict.mjs <id> [--write]   (--write copies verdicts into mon.bets; nothing else)
import { args, stop, readLedger, writeBlock, writeRun, today, DAY } from "../../../lib/ops.mjs";
import { collect } from "./monlib.mjs";

const MIN_EXPOSURES = 100, MIN_CONVERSIONS = 10;
const { id, flag } = args();
if (!id) stop("usage: verdict.mjs <id> [--write]");
const L = readLedger(id);
if (!L.mon) stop("not configured: the ledger has no mon block; create it first (see the mon skill)", 0);
const bets = L.mon.bets ?? [];
const now = Date.parse(today());

function z(c1, n1, c2, n2) {
  const p = (c1 + c2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  return se ? (c2 / n2 - c1 / n1) / se : 0;
}

const results = [];
for (const b of bets) {
  const r = { id: b.id, type: b.type, status: b.status, kill_date: b.kill_date ?? null, flags: [] };
  const bar = b.pass_bar ?? {};
  if ((bar.min_count ?? 0) < MIN_CONVERSIONS) r.flags.push(`pass bar min_count ${bar.min_count ?? 0} is under ${MIN_CONVERSIONS}: it can only read inconclusive; raise it or pick a signal with more volume`);
  if (!b.kill_date) r.flags.push("no kill_date");
  else { const d = (Date.parse(b.kill_date) - Date.parse(b.shipped ?? b.proposed ?? today())) / DAY; if (d < 14 || d > 30) r.flags.push(`kill_date is ${Math.round(d)} days out; it should be 14 to 30`); }
  if (!b.shipped) { r.verdict = "not-shipped"; results.push(r); continue; }
  const shipped = Date.parse(b.shipped);
  const win = (b.window_days ?? 14) * DAY;
  const ids = new Set([bar.metric, bar.exposure_metric, b.control?.metric, b.control?.exposure_metric].filter(Boolean));
  const before = await collect(L, { id, since: shipped - win, until: shipped, only: ids });
  const afterEnd = Math.min(now, shipped + DAY + win);
  const after = await collect(L, { id, since: shipped + DAY, until: afterEnd, only: ids });
  const v = (set, k) => (k ? set[k] : null);
  const c1 = v(before, bar.metric), c2 = v(after, bar.metric), n1 = v(before, bar.exposure_metric), n2 = v(after, bar.exposure_metric);
  r.window = { before: [new Date(shipped - win).toISOString().slice(0, 10), b.shipped], after: [new Date(shipped + DAY).toISOString().slice(0, 10), new Date(afterEnd).toISOString().slice(0, 10)] };
  r.counts = { before: { conversions: c1?.value ?? null, exposures: n1?.value ?? null }, after: { conversions: c2?.value ?? null, exposures: n2?.value ?? null } };
  const bad = [c1, c2, n1, n2].filter(Boolean).find((x) => x.status !== "ok");
  if (bar.exposure_metric && (!n1 || !n2) && !bad) { r.verdict = "inconclusive"; r.why = `exposure metric ${bar.exposure_metric} isn't in mon.metrics`; }
  else if (!c1 || !c2 || bad) { r.verdict = "inconclusive"; r.why = bad ? `source ${bad.source} ${bad.status}: ${bad.note ?? ""}` : "metric not counted"; }
  else {
    const minC = Math.max(MIN_CONVERSIONS, bar.min_count ?? 0);
    const small = c1.value < minC || c2.value < minC || (bar.exposure_metric && (n1.value < MIN_EXPOSURES || n2.value < MIN_EXPOSURES));
    if (small) { r.verdict = "inconclusive"; r.why = `below the minimum sample (${minC} conversions${bar.exposure_metric ? `, ${MIN_EXPOSURES} exposures` : ""} per window)`; }
    else {
      const score = bar.exposure_metric ? z(c1.value, n1.value, c2.value, n2.value) : (c2.value - c1.value) / Math.sqrt(c1.value + c2.value); // Poisson for counts
      const lift = bar.exposure_metric ? c2.value / n2.value - c1.value / n1.value : (c2.value - c1.value) / c1.value;
      let controlLift = null;
      if (b.control?.metric) {
        const k1 = before[b.control.metric], k2 = after[b.control.metric], e1 = before[b.control.exposure_metric], e2 = after[b.control.exposure_metric];
        if (k1?.status === "ok" && k2?.status === "ok") controlLift = b.control.exposure_metric && e1?.value && e2?.value ? k2.value / e2.value - k1.value / e1.value : k1.value ? (k2.value - k1.value) / k1.value : null;
      }
      r.z = Math.round(score * 100) / 100; r.lift = Math.round(lift * 10000) / 10000; r.control_lift = controlLift != null ? Math.round(controlLift * 10000) / 10000 : null;
      const beat = controlLift == null ? null : lift - controlLift;
      // Money changes need a control to be kept: without one a launch or a season reads as a win.
      if (score >= 1.96 && beat == null) { r.verdict = "inconclusive"; r.why = "rose, but there is no unchanged control to rule out a season or launch"; }
      else if (score >= 1.96 && beat > 0) r.verdict = "kept";
      else if (score <= -1.96 && (beat == null || beat < 0)) r.verdict = "harmed";
      else r.verdict = "inconclusive";
      if (controlLift == null) r.flags.push("no control metric: seasonality and launches aren't controlled");
    }
  }
  if (b.kill_date && now > Date.parse(b.kill_date) && r.verdict !== "kept") { r.action = "kill"; r.flags.push("past kill_date without a kept verdict"); }
  results.push(r);
}

const out = { id, date: today(), min_sample: { exposures: MIN_EXPOSURES, conversions: MIN_CONVERSIONS }, bets: results };
const file = writeRun(id, "mon", "verdict", out);
if (flag("write", false)) {
  try { writeBlock(id, "mon", (m) => { for (const r of results) { const b = (m.bets ?? []).find((x) => x.id === r.id); if (b && r.verdict !== "not-shipped") { b.verdict = r.verdict; b.verdict_file = file.split("/").pop(); if (r.action) b.action = r.action; } } return m; }); }
  catch (e) { stop(String(e.message ?? e)); }
}
console.log(`${id} mon verdicts ${out.date}`);
for (const r of results) console.log(`  ${String(r.id ?? "?").padEnd(10)} ${String(r.verdict).padEnd(13)} ${r.why ?? ""}${r.z != null ? ` z=${r.z} lift=${r.lift}` : ""}${r.flags.length ? `  [${r.flags.join("; ")}]` : ""}`);
if (!results.length) console.log("  no bets in mon.bets");
console.log(`wrote ${file}`);
