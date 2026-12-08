#!/usr/bin/env node
// Counts: are existing users and their agents coming back, from the source that
// knows who came back (the product's database, its request and MCP logs, its own
// job logs), queried in place. Aggregates only: no names, emails, ids or hashes
// leave the source. A metric with no source is "not measurable", never estimated.
//
// Each ret.metrics entry names a source from the ledger's `sources` (the shared
// adapters in lib/sources.mjs) and may add `compute` (active, cohorts, split,
// agent-returns; see retlib.mjs). `missing` means nothing records it yet.
//
// Usage: node counts.mjs <id> [--days=28] [--only=a,b]
import { args, stop, readLedger, writeRun, today, iso, DAY } from "../../../lib/ops.mjs";
import { context, dedupeMissing } from "../../../lib/sources.mjs";
import { measure, valueOf } from "./retlib.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: counts.mjs <id> [--days=28] [--only=a,b]");
const L = readLedger(id);
const R = L.ret;
if (!R?.metrics?.length) stop("not configured: the ledger has no ret.metrics; create the ret block first (see the ret skill)", 0);
const only = list("only");
const days = Number(flag("days", "28"));
const now = Date.now();
const cur = { from: now - days * DAY, to: now }, prior = { from: now - 2 * days * DAY, to: now - days * DAY };
const MIN = { users: R.min_sample?.users ?? 100, returns: R.min_sample?.returns ?? 10 };
const ctx = context(L, R);

const res = { id, date: today(), window: { current: [iso(cur.from), iso(cur.to)], prior: [iso(prior.from), iso(prior.to)] }, metrics: {}, not_measurable: [] };
for (const m of R.metrics.filter((x) => !only || only.has(x.id))) {
  const row = { label: m.label, shift: m.shift, source: m.source, compute: m.compute };
  if (m.source === "missing" || !m.source) {
    res.not_measurable.push({ id: m.id, why: m.why ?? "no source records it", fix: m.fix ?? "instrument it (checklist item instrument-returns)" });
    res.metrics[m.id] = { ...row, value: null, status: "not measurable" };
    continue;
  }
  const gaps = ctx.missing.length;
  const a = await measure(ctx, id, m, cur, now);
  if (a == null) {
    const g = ctx.missing.slice(gaps)[0];
    res.metrics[m.id] = { ...row, value: null, status: "unreachable", why: g?.why ?? "no result" };
    res.not_measurable.push({ id: m.id, why: g?.why ?? "no result", fix: m.fix ?? g?.fix ?? "check the source config" });
    continue;
  }
  // Point-in-time and history-wide metrics (active, cohorts, split) have no prior window.
  const windowed = !m.compute || m.compute === "agent-returns";
  const b = windowed ? await measure(ctx, id, m, prior, now - days * DAY) : null;
  res.metrics[m.id] = { ...row, value: valueOf(a, m), prior: b ? valueOf(b, m) : null, detail: a, ...(b ? { prior_detail: b } : {}) };
}

// Readiness until the headline metric has enough users and returns to judge anything.
const head = R.headline ? res.metrics[R.headline] : null;
const users = head?.detail?.eligible_28d ?? head?.detail?.total ?? null, returns = head?.detail?.back_after_28d ?? head?.value ?? null;
res.mode = users != null && returns != null && users >= MIN.users && returns >= MIN.returns ? "loop" : "readiness";
res.mode_why = head ? `${R.headline}: ${users ?? "?"} users eligible, ${returns ?? "?"} came back (loop needs ${MIN.users} and ${MIN.returns})` : "no headline metric set (ret.headline)";
res.missing = dedupeMissing(ctx.missing);

const file = writeRun(id, "ret", "counts", res);
const fmt = (v) => (v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));
console.log(`${id} ret counts ${res.date}, last ${days} days vs the ${days} before. mode: ${res.mode} (${res.mode_why})`);
for (const [k, v] of Object.entries(res.metrics)) console.log(`  ${k.padEnd(28)} ${fmt(v.value).padStart(6)}  prior ${fmt(v.prior)}  [${v.source}${v.compute ? `/${v.compute}` : ""}${v.status ? `: ${v.status}` : ""}]`);
if (res.not_measurable.length) { console.log("  not measurable:"); for (const m of res.not_measurable) console.log(`    ${m.id}: ${m.why}. Fix: ${m.fix}`); }
console.log(`wrote ${file}`);
