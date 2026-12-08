#!/usr/bin/env node
// Counts: how many people a product's normal output brought in, from the sources
// the product really has. Nothing here is typed in by an agent. Each metric in the
// ledger's plg.metrics names a source configured in the ledger's `sources` (the
// adapters are in lib/sources.mjs). A metric with no source is "not measurable",
// and no bet on it can be approved. Writes counts only: no names, emails, IPs,
// tokens or ids of people.
//
// Usage: node counts.mjs <id> [--days=28] [--only=a,b]        counts for the window and the one before
//        node counts.mjs <id> --verdict [--today=YYYY-MM-DD]  judges every approved or live bet
//        node counts.mjs <id> --ga4-events [--days=28]        lists GA4 event names with counts
import { args, stop, readLedger, writeRun, iso, DAY } from "../../../lib/ops.mjs";
import { context, measure as measureRaw, measurable as isMeasurable, ga4Report, dedupeMissing } from "../../../lib/sources.mjs";

const { id, flag, list } = args();
const has = (n) => flag(n, false) === true;
if (!id) stop("usage: counts.mjs <id> [--days=28] [--only=a,b] | --verdict [--today=YYYY-MM-DD] | --ga4-events");
const L = readLedger(id);
const P = L.plg;
if (!P) stop("not configured: the ledger has no plg block; create it first (see the plg skill)", 0);
// The minimum-sample rule is cro's: no verdict below it, whatever the numbers say.
const MIN = { entrants: L.conversion?.min_sample?.entrants ?? 100, conversions: L.conversion?.min_sample?.conversions ?? 10 };
const today = flag("today", "") ? Date.parse(`${flag("today", "")}T23:59:59Z`) : Date.now();
const ctx = context(L, P);
// Our own recipient checks and stranger runs are always dropped from request counts.
const measure = (m, w) => measureRaw(ctx, m, w, { excludeSelf: true });
const measurable = (m) => isMeasurable(ctx.S, m);
const date = iso(today).slice(0, 10);
function save(kind, out) {
  out.missing = dedupeMissing(ctx.missing);
  return writeRun(id, "plg", kind, out);
}

// ---------- --ga4-events ----------
if (has("ga4-events")) {
  const days = Number(flag("days", "28"));
  try {
    const j = await ga4Report(ctx.S.ga4, { dateRanges: [{ startDate: iso(today - days * DAY).slice(0, 10), endDate: date }], dimensions: [{ name: "eventName" }], metrics: [{ name: "eventCount" }], limit: 200 });
    console.log(`GA4 events, last ${days} days (consented visitors only):`);
    for (const r of j.rows ?? []) console.log(`  ${r.dimensionValues[0].value.padEnd(32)} ${r.metricValues[0].value}`);
  } catch (e) { console.log(`not measurable: ${String(e.message).slice(0, 200)}`); }
  process.exit(0);
}

// ---------- --verdict ----------
// A bet is judged only by this function. Order matters: each rule can stop the verdict.
async function judgeBet(b) {
  const bar = b.pass_bar ?? {};
  const m = (P.metrics ?? []).find((x) => x.id === bar.metric);
  const ex = (P.metrics ?? []).find((x) => x.id === bar.exposure_metric);
  const kill = b.kill_date ? Date.parse(`${b.kill_date}T23:59:59Z`) : null;
  const base = { id: b.id, type: b.type, status: b.status, metric: bar.metric, min_count: bar.min_count, kill_date: b.kill_date };
  if (!measurable(m)) return { ...base, verdict: "NOT_MEASURABLE", why: `metric ${bar.metric ?? "(none)"} has no real source; instrumenting it is a readiness item and the bet can't be approved until it's done` };
  if (bar.exposure_metric && !measurable(ex)) return { ...base, verdict: "NOT_MEASURABLE", why: `exposure metric ${bar.exposure_metric} has no real source` };
  if (!b.shipped) return { ...base, verdict: "NOT_LIVE", why: "not shipped" };
  const shipped = Date.parse(`${b.shipped}T00:00:00Z`), settle = (b.settle_days ?? 1) * DAY;
  const post = { from: shipped + settle, to: Math.min(today, kill ?? today) };
  const span = Math.max(DAY, post.to - post.from);
  const pre = { from: shipped - span, to: shipped };
  const o = await measure(m, post), bl = await measure(m, pre);
  const e = ex ? await measure(ex, post) : null;
  const counts = { observed: o?.count ?? null, baseline: bl?.count ?? null, exposure: e?.count ?? null, window: [iso(post.from), iso(post.to)], baseline_window: [iso(pre.from), iso(pre.to)] };
  if (o?.count == null || bl?.count == null || (ex && e?.count == null)) return { ...base, ...counts, verdict: "NO_DATA", why: "a source failed or is out of retention this run; see missing" };
  if (P.mode === "readiness") return { ...base, ...counts, verdict: "NEEDS_DATA", why: "readiness mode: counts are recorded, not judged" };
  // A metric that counts a marker the bet itself adds (new_with_bet) is zero before the ship date by
  // construction: its bar is absolute and its sample guard is the exposure metric. Any other metric must
  // have been counting for a full window before the ship date.
  const since = m.counting_since ? Date.parse(`${m.counting_since}T00:00:00Z`) : null;
  if (m.new_with_bet && !ex) return { ...base, ...counts, verdict: "NOT_MEASURABLE", why: `${bar.metric} is new with the bet, so it needs an exposure_metric for its sample guard` };
  if (!m.new_with_bet && (!since || since > pre.from)) return { ...base, ...counts, verdict: "NEEDS_DATA", why: `no baseline window: ${bar.metric} must be counted for the ${Math.round(span / DAY)} days before the ship date (counting_since ${m.counting_since ?? "unset"})` };
  const effective = Math.max(bar.min_count ?? MIN.conversions, MIN.conversions);
  if (kill && today < kill) return { ...base, ...counts, verdict: "PENDING", decides: b.kill_date, why: `running; bar ${effective}` };
  // Minimum sample, cro's rule: the exposure metric reaches MIN.entrants in the bet's window, and an
  // existing metric already had MIN.conversions in its baseline window (it is alive enough to kill on).
  const thin = [];
  if (ex && e.count < MIN.entrants) thin.push(`${e.count} exposed, under ${MIN.entrants}`);
  if (!m.new_with_bet && bl.count < MIN.conversions) thin.push(`baseline ${bl.count}, under ${MIN.conversions}`);
  // A thin sample can still show a clear win; it can never justify a kill.
  const tooThin = (r) => ({ ...r, verdict: "INCONCLUSIVE", why: `below the minimum sample (${thin.join("; ")}); never killed on a small sample. Extend the kill date once, or the owner decides` });
  if (m.new_with_bet) {
    if (o.count >= effective) return { ...base, ...counts, bar: effective, verdict: "KEEP", why: `${o.count} >= bar ${effective} with ${e.count} exposed` };
    if (thin.length) return tooThin({ ...base, ...counts, bar: effective });
    return { ...base, ...counts, bar: effective, verdict: "KILL", why: `${o.count} < bar ${effective} with ${e.count} exposed by the kill date` };
  }
  // Expected count: the baseline, moved by what an unchanged control metric did over the same dates.
  const cm = (P.metrics ?? []).find((x) => x.id === bar.control_metric);
  let expected = bl.count, control = null;
  if (measurable(cm)) {
    const cPre = await measure(cm, pre), cPost = await measure(cm, post);
    if (cPre?.count && cPost?.count != null) { control = { metric: cm.id, before: cPre.count, after: cPost.count }; expected = bl.count * (cPost.count / cPre.count); }
  }
  // Poisson rate test on equal windows: z = (observed - expected) / sqrt(observed + expected).
  const z = (o.count - expected) / Math.sqrt(Math.max(1, o.count + expected));
  const res = { ...base, ...counts, expected: +expected.toFixed(1), control, z: +z.toFixed(2), bar: effective, ...(control ? {} : { control_note: "no control metric; seasonality is not controlled" }) };
  if (o.count >= effective && z >= 1.96) return { ...res, verdict: "KEEP", why: `${o.count} >= bar ${effective} and above the expected ${expected.toFixed(1)} (z ${z.toFixed(2)})` };
  if (thin.length) return tooThin(res);
  if (o.count < effective) return { ...res, verdict: "KILL", why: `${o.count} < bar ${effective} by the kill date with enough sample` };
  if (z <= -1.96) return { ...res, verdict: "KILL", why: `fell below the expected ${expected.toFixed(1)} (z ${z.toFixed(2)})` };
  return { ...res, verdict: "INCONCLUSIVE", why: `met the bar but inside the noise around the expected ${expected.toFixed(1)} (|z| < 1.96)` };
}

if (has("verdict")) {
  const bets = (P.bets ?? []).filter((b) => ["approved", "live", "pending"].includes(b.status) || b.shipped);
  const out = { id, date, mode: P.mode, min_sample: MIN, bets: [] };
  for (const b of bets) out.bets.push(await judgeBet(b));
  // Proposed bets get the measurability check only, so the pitch says what blocks approval.
  for (const b of (P.bets ?? []).filter((x) => !bets.includes(x))) {
    const m = (P.metrics ?? []).find((x) => x.id === b.pass_bar?.metric);
    out.bets.push({ id: b.id, type: b.type, status: b.status, metric: b.pass_bar?.metric, verdict: measurable(m) ? "NEEDS_DATA" : "NOT_MEASURABLE",
      why: measurable(m) ? "proposed; not approved or shipped" : `metric ${b.pass_bar?.metric} has no real source yet` });
  }
  const file = save("verdict", out);
  console.log(`${id} plg verdicts ${date}  (mode ${P.mode ?? "?"}; min sample ${MIN.entrants} exposed / ${MIN.conversions} events)`);
  for (const v of out.bets) console.log(`  ${String(v.verdict).padEnd(15)} ${String(v.id ?? "?").padEnd(30)} ${v.why ?? ""}`);
  if (!out.bets.length) console.log("  no bets in plg.bets");
  for (const x of out.missing) console.log(`  not measured: ${x.source}${x.metric ? ` (${x.metric})` : ""}: ${x.why}. Fix: ${x.fix}`);
  console.log(`wrote ${file}`);
  process.exit(0);
}

// ---------- counts ----------
const days = Number(flag("days", "28"));
const only = list("only");
const cur = { from: today - days * DAY, to: today }, prior = { from: today - 2 * days * DAY, to: today - days * DAY };
const out = { id, date, days, window: [iso(cur.from), iso(cur.to)], prior_window: [iso(prior.from), iso(prior.to)], metrics: {} };
for (const m of (P.metrics ?? []).filter((x) => !only || only.has(x.id))) {
  if (!measurable(m)) { out.metrics[m.id] = { label: m.label, loop: m.loop, source: m.source ?? "missing", count: null, why: m.why ?? "not tracked" }; continue; }
  const a = await measure(m, cur), b = await measure(m, prior);
  out.metrics[m.id] = { label: m.label, loop: m.loop, source: m.source, ...(a ?? {}), count: a?.count ?? null, prior: b?.count ?? null, note: m.note };
}
const file = save("counts", out);
console.log(`${id} plg counts ${date}  last ${days} days vs the ${days} before`);
for (const [k, v] of Object.entries(out.metrics)) console.log(`  ${k.padEnd(28)} ${String(v.count ?? "—").padStart(6)}  (prior ${v.prior ?? "—"})  [${v.source}${v.why ? `: ${v.why}` : ""}${v.status ? `: ${v.status}` : ""}]${v.self_excluded ? `  ${v.self_excluded} of ours dropped` : ""}${v.truncated ? "  TRUNCATED" : ""}`);
if (out.missing.length) { console.log("  not measured:"); for (const x of out.missing) console.log(`    ${x.source}${x.metric ? ` (${x.metric})` : ""}: ${x.why}. Fix: ${x.fix}`); }
console.log(`wrote ${file}`);
