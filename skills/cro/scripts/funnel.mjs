#!/usr/bin/env node
// Funnel: counts each step of a product's core jobs from the sources it really
// has, for this window and the one before, and judges registered experiments.
// Steps come from the ledger's `conversion.funnels`; each names a source configured
// once in the ledger's `sources` (see lib/sources.mjs for every kind, plus `vercel`
// in ./vercel.mjs for Vercel CDN request records). Counts only:
// no paths with user input, no IPs, no emails, no ids of people.
//
// Usage: node funnel.mjs <id> [--days=7] [--since=YYYY-MM-DD] [--only=funnel,funnel]
import { args, stop, readLedger, writeRun, today, iso, DAY } from "../../../lib/ops.mjs";
import { context, measure, kindOf, dedupeMissing } from "../../../lib/sources.mjs";
import { countVercel } from "./vercel.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: funnel.mjs <id> [--days=7] [--since=YYYY-MM-DD] [--only=a,b]");
const L = readLedger(id);
const C = L.conversion;
if (!C?.funnels?.length) stop("not configured: the ledger has no conversion.funnels; add them first (see the cro skill)", 0);
const only = list("only");
const now = Date.now();
const days = Number(flag("days", "7"));
const since = flag("since", "");
if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) stop(`not measurable: --since must be YYYY-MM-DD, got ${since}`, 0);
const cur = since ? { from: Date.parse(`${since}T00:00:00Z`), to: now } : { from: now - days * DAY, to: now };
const span = cur.to - cur.from;
const prior = { from: cur.from - span, to: cur.from };

// Min sample before any verdict: the step's entrants and its conversions, in every window compared.
const MIN_ENTRANTS = C.min_sample?.entrants ?? 100;
const MIN_CONVERSIONS = C.min_sample?.conversions ?? 10;
const ctx = context(L, C);

// Two-proportion z on a step's conversion. Below the min sample the answer is "inconclusive", whatever the numbers say.
function compare(a, b) {
  if (!a || !b || a.n == null || b.n == null || a.k == null || b.k == null) return { verdict: "no data" };
  if (a.n < MIN_ENTRANTS || b.n < MIN_ENTRANTS || a.k < MIN_CONVERSIONS || b.k < MIN_CONVERSIONS)
    return { verdict: "inconclusive", why: `below min sample (${MIN_ENTRANTS} entrants and ${MIN_CONVERSIONS} conversions per window): before ${a.k}/${a.n}, after ${b.k}/${b.n}` };
  const p1 = a.k / a.n, p2 = b.k / b.n, p = (a.k + b.k) / (a.n + b.n);
  const se = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n));
  const z = se ? (p2 - p1) / se : 0;
  return { verdict: Math.abs(z) < 1.96 ? "inconclusive" : z > 0 ? "improved" : "harmed", z: +z.toFixed(2), before: +p1.toFixed(4), after: +p2.toFixed(4), why: Math.abs(z) < 1.96 ? "change is inside the noise (|z| < 1.96)" : undefined };
}

async function runFunnel(f, w) {
  const steps = [];
  for (const s of f.steps ?? []) {
    if (kindOf(ctx.S, s.source) === "missing") { steps.push({ id: s.id, label: s.label, source: "missing", count: null, why: s.why ?? "not tracked" }); continue; }
    // Our own runs are dropped by time window only on funnels marked exclude_self: on
    // crawler-heavy pages a window drops other people's traffic too. Marked URLs are always dropped.
    const m = kindOf(ctx.S, s.source) === "vercel"
      ? countVercel(ctx, s, w, { excludeSelf: !!f.exclude_self, alsoRead: [cur, prior].filter((o) => o.from !== w.from) })
      : await measure(ctx, { ...s, id: s.id }, w, { excludeSelf: !!f.exclude_self });
    steps.push({ id: s.id, label: s.label, source: s.source, ...(m ?? { count: null }) });
  }
  return steps;
}
// A transition's rate needs two adjacent measured steps; mixed sources read as a ratio, not a rate.
function transitions(steps) {
  const out = [];
  for (let i = 0; i + 1 < steps.length; i++) {
    const a = steps[i], b = steps[i + 1];
    out.push({ id: `${a.id}->${b.id}`, n: a.count, k: b.count, rate: a.count && b.count != null ? +(b.count / a.count).toFixed(4) : null,
      note: a.source !== b.source && a.count != null && b.count != null ? `mixed sources (${a.source} -> ${b.source}); read as a ratio, not a conversion rate` : undefined });
  }
  return out;
}

const result = { id, date: today(), window: { current: [iso(cur.from), iso(cur.to)], prior: [iso(prior.from), iso(prior.to)] },
  min_sample: { entrants: MIN_ENTRANTS, conversions: MIN_CONVERSIONS }, funnels: {}, experiments: [], missing: [] };
for (const f of C.funnels.filter((f) => !only || only.has(f.id))) {
  const now_ = await runFunnel(f, cur), before = await runFunnel(f, prior);
  const tNow = f.counters ? [] : transitions(now_), tBefore = f.counters ? [] : transitions(before);
  result.funnels[f.id] = {
    label: f.label,
    steps: now_.map((s, i) => ({ ...s, prior: before[i]?.count ?? null })),
    transitions: tNow.map((t, i) => ({ ...t, prior_rate: tBefore[i]?.rate ?? null, vs_prior: compare({ n: tBefore[i]?.n, k: tBefore[i]?.k }, { n: t.n, k: t.k }) })),
  };
}

// Experiments: the changed transition, before against after its ship date, against the funnel's unchanged transitions.
for (const x of C.experiments ?? []) {
  const f = C.funnels.find((ff) => ff.id === x.funnel);
  if (!f || (x.verdict && !["pending", "inconclusive"].includes(x.verdict))) continue;
  const W = (x.window_days ?? 14) * DAY, settle = (x.settle_days ?? 1) * DAY, shipped = Date.parse(`${x.shipped}T00:00:00Z`);
  if (Number.isNaN(shipped)) { result.experiments.push({ id: x.id, verdict: "pending", why: "no shipped date (YYYY-MM-DD) yet" }); continue; }
  const pre = { from: shipped - W, to: shipped }, post = { from: shipped + settle, to: shipped + settle + W };
  if (post.to > now) { result.experiments.push({ id: x.id, verdict: "pending", decides: iso(post.to).slice(0, 10) }); continue; }
  const tPre = transitions(await runFunnel(f, pre)), tPost = transitions(await runFunnel(f, post));
  const i = tPre.findIndex((t) => t.id === x.transition);
  if (i < 0) { result.experiments.push({ id: x.id, verdict: "no data", why: `no transition ${x.transition}` }); continue; }
  const changed = compare(tPre[i], tPost[i]);
  const ctrl = tPre.map((t, j) => ({ pre: t, post: tPost[j] })).filter((_, j) => j !== i && tPre[j].n && tPost[j].n && !tPre[j].note);
  const pool = (side) => ctrl.reduce((a, c) => ({ n: a.n + c[side].n, k: a.k + c[side].k }), { n: 0, k: 0 });
  const cPre = pool("pre"), cPost = pool("post");
  const lift = changed.before && changed.after ? Math.log(changed.after / changed.before) : null;
  const ctrlLift = cPre.n && cPost.n && cPre.k && cPost.k ? Math.log((cPost.k / cPost.n) / (cPre.k / cPre.n)) : null;
  const did = lift != null && ctrlLift != null ? +(lift - ctrlLift).toFixed(3) : null;
  // A significant move only counts when it beats what the unchanged steps did over the same dates.
  let verdict = changed.verdict;
  if ((verdict === "improved" && did != null && did <= 0) || (verdict === "harmed" && did != null && did >= 0)) verdict = "inconclusive";
  result.experiments.push({ id: x.id, transition: x.transition, verdict, changed, control: { pre: cPre, post: cPost, lift: ctrlLift && +ctrlLift.toFixed(3) }, diff_in_diff: did,
    control_note: ctrl.length ? undefined : "no unchanged transition with data; judged against its own history only, so seasonality is not controlled" });
}

result.missing = dedupeMissing(ctx.missing);
const file = writeRun(id, "", "funnel", result);
const fmt = (v) => (v == null ? "—" : String(v));
console.log(`${id} funnel ${result.date}  current ${result.window.current[0].slice(0, 10)}..${result.window.current[1].slice(0, 10)}  vs prior ${result.window.prior[0].slice(0, 10)}..`);
for (const [fid, f] of Object.entries(result.funnels)) {
  console.log(`\n  ${fid}: ${f.label ?? ""}`);
  for (const s of f.steps) console.log(`    ${String(s.id ?? "?").padEnd(22)} ${fmt(s.count).padStart(7)}  (prior ${fmt(s.prior)})${s.users != null ? `  ${s.users} users` : ""}${s.errors ? `  ${s.errors} error responses` : ""}${s.self_excluded ? `  (${s.self_excluded} of ours dropped)` : ""}${s.truncated ? "  TRUNCATED" : ""}${s.retention_short ? "  (source keeps less than the window)" : ""}  [${s.source}${s.why ? `: ${s.why}` : ""}${s.status ? `: ${s.status}` : ""}]`);
  for (const t of f.transitions) if (t.rate != null) console.log(`    ${String(t.id ?? "?").padEnd(40)} ${(t.rate * 100).toFixed(1)}% (prior ${t.prior_rate == null ? "—" : (t.prior_rate * 100).toFixed(1) + "%"})  ${t.vs_prior.verdict}${t.note ? `  (${t.note})` : ""}`);
}
for (const x of result.experiments) console.log(`  experiment ${x.id}: ${x.verdict}${x.decides ? ` (decides ${x.decides})` : ""}`);
if (result.missing.length) { console.log("\n  not measured:"); for (const m of result.missing) console.log(`    ${m.source}${m.metric ? ` (${m.metric})` : ""}: ${m.why}. Fix: ${m.fix}`); }
console.log(`wrote ${file}`);
