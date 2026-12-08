#!/usr/bin/env node
// Verdict: judges every ret bet from the real source, never from a typed number.
//   proposed  checks the bet can be judged at all: a receipt with a date, a pass bar on a
//             metric that has a source (not "missing"), a kill date 14 to 28 days out,
//             and isolated paths so a kill is one delete PR. Says "approvable" or why not.
//   live      measures the pass-bar metric from the ship date to today (or the kill date)
//             and the same span before it, plus the control metric over the same dates.
//             kept: met min_count, beat its own before, and beat the control's change.
//             killed: the kill date passed below min_count (delete its paths in one PR).
//             harmed: met min_count before, fell below its before.
//             pending / inconclusive otherwise.
// Writes $OPS_HOME/presence/<id>/ret-verdict-<date>.json. Never writes the ledger.
//
// Usage: node verdict.mjs <id> [--today=YYYY-MM-DD]
import { args, stop, readLedger, writeRun, today, iso, DAY, latestRun } from "../../../lib/ops.mjs";
import { context } from "../../../lib/sources.mjs";
import { measure, valueOf } from "./retlib.mjs";

const { id, flag } = args();
if (!id) stop("usage: verdict.mjs <id> [--today=YYYY-MM-DD]");
const L = readLedger(id);
const R = L.ret;
if (!R) stop("not configured: the ledger has no ret block; create it first (see the ret skill)", 0);
const now = flag("today", "") ? Date.parse(`${flag("today")}T23:59:59Z`) : Date.now();
const metric = (mid) => (R.metrics ?? []).find((m) => m.id === mid);
const TYPES = ["work-while-away", "compounding", "delta-trigger", "agent-wake", "mechanical"];
const out = { id, date: today(), bets: [] };
const ctx = context(L, R);
// A metric the latest counts run could not read can't judge a bet yet.
const last = latestRun(id, "ret", "counts");
const val = async (m, w, at) => { const r = await measure(ctx, id, m, w, at); if (r == null) throw new Error(ctx.missing.at(-1)?.why ?? `${m.id} could not be read`); return valueOf(r, m); };

for (const b of R.bets ?? []) {
  const row = { id: b.id, type: b.type, status: b.status };
  const problems = [];
  if (!TYPES.includes(b.type)) problems.push(`type must be one of ${TYPES.join(", ")}`);
  if (!b.receipt?.url && !b.receipt?.file) problems.push("receipt needs a url or run file");
  if (!b.receipt?.quote) problems.push("receipt needs a short quote or saved copy, not just a status code");
  if (!b.receipt?.date) problems.push("receipt needs the date seen");
  const m = metric(b.pass_bar?.metric);
  if (!m) problems.push(`pass_bar.metric "${b.pass_bar?.metric}" is not in ret.metrics`);
  else if (!m.source || m.source === "missing") problems.push(`pass_bar.metric "${m.id}" has no source yet; instrument it first`);
  else if (!last?.data?.metrics?.[m.id]) problems.push(`pass_bar.metric "${m.id}" has never been counted; run counts.mjs first`);
  else if (last.data.metrics[m.id].status === "unreachable") problems.push(`pass_bar.metric "${m.id}" was unreachable in ${last.file}: ${last.data.metrics[m.id].why}`);
  if (!(b.pass_bar?.min_count > 0)) problems.push("pass_bar.min_count must be a positive count");
  const start = Date.parse(`${b.shipped ?? b.proposed}T00:00:00Z`);
  const kill = Date.parse(`${b.kill_date}T00:00:00Z`);
  const span = (kill - start) / DAY;
  if (!(span >= 14 && span <= 28)) problems.push(`kill_date must be 14 to 28 days after ${b.shipped ? "shipping" : "proposing"} (is ${Number.isFinite(span) ? span : "?"})`);
  if (!b.paths?.length) problems.push("paths: list the files the bet adds, so a kill is one delete PR");
  if (b.control && !metric(b.control)) problems.push(`control "${b.control}" is not in ret.metrics`);

  if (["proposed", "approved"].includes(b.status) || !b.shipped) { out.bets.push({ ...row, verdict: problems.length ? "not approvable" : "approvable", problems }); continue; }
  if (["kept", "killed", "harmed"].includes(b.status)) { out.bets.push({ ...row, verdict: b.status, note: "already decided" }); continue; }
  if (!m || problems.some((p) => p.startsWith("pass_bar")) || (b.control && !metric(b.control))) { out.bets.push({ ...row, verdict: "no data", problems }); continue; }

  const to = Math.min(now, kill), len = to - start;
  const after = { from: start, to }, before = { from: start - len, to: start };
  try {
    const a = await val(m, after, to), z = await val(m, before, start);
    let ctrl = null;
    if (b.control) { const cm = metric(b.control); const ca = await val(cm, after, to), cz = await val(cm, before, start); ctrl = { metric: cm.id, before: cz, after: ca, change: cz ? +(ca / cz).toFixed(3) : null }; }
    const change = z ? +(a / z).toFixed(3) : null;
    let verdict;
    if (a >= b.pass_bar.min_count) {
      if (z != null && z >= b.pass_bar.min_count && a < z) verdict = "harmed";
      else if (z != null && a <= z) verdict = "inconclusive";
      else if (ctrl?.change != null && change != null && change <= ctrl.change) verdict = "inconclusive";
      else verdict = "kept";
    } else verdict = now >= kill ? "killed" : "pending";
    out.bets.push({ ...row, verdict, window: [iso(after.from), iso(after.to)], metric: m.id, after: a, before: z, change, min_count: b.pass_bar.min_count, control: ctrl,
      ...(ctrl == null ? { control_note: "no control metric; seasonality and launches are not controlled" } : {}),
      ...(verdict === "killed" ? { kill: { delete_paths: b.paths, note: "one PR that deletes these paths; nothing else" } } : {}),
      ...(verdict === "pending" ? { decides: b.kill_date } : {}) });
  } catch (e) {
    out.bets.push({ ...row, verdict: "no data", why: String(e.message ?? e).split("\n")[0].slice(0, 200) });
  }
}

const file = writeRun(id, "ret", "verdict", out);
if (!out.bets.length) console.log(`${id}: no ret bets yet`);
for (const b of out.bets) console.log(`  ${String(b.id ?? "?").padEnd(10)} ${String(b.type).padEnd(16)} ${b.verdict}${b.after != null ? `  ${b.after} vs ${b.before} before (bar ${b.min_count})` : ""}${b.problems?.length ? `  - ${b.problems.join("; ")}` : ""}${b.why ? `  - ${b.why}` : ""}`);
console.log(`wrote ${file}`);
