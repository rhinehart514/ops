#!/usr/bin/env node
// mon counts: real money and paying-intent counts for a window and the one before it, from the
// sources the product really has. Aggregates only: no customer names, emails, ids or amounts per
// customer ever reach a file. Each mon.metrics entry names a source (see monlib.mjs); `missing`
// is reported as a gap with its why, never estimated.
//
// Usage: node counts.mjs <id> [--days=28] [--since=YYYY-MM-DD] [--until=YYYY-MM-DD] [--only=a,b]
import { args, stop, readLedger, writeRun, today, DAY } from "../../../lib/ops.mjs";
import { collect } from "./monlib.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: counts.mjs <id> [--days=28] [--since=YYYY-MM-DD] [--until=YYYY-MM-DD] [--only=a,b]");
const L = readLedger(id);
if (!L.mon?.metrics?.length) stop("not configured: the ledger has no mon.metrics; create the mon block first (see the mon skill)", 0);
const days = Number(flag("days", 28));
const until = flag("until", null) ? Date.parse(flag("until")) : Date.parse(today());
const since = flag("since", null) ? Date.parse(flag("since")) : until - days * DAY;
const span = until - since;
const only = list("only");
const now = await collect(L, { id, since, until, only });
const prev = await collect(L, { id, since: since - span, until: since, only });
const d = (t) => new Date(t).toISOString().slice(0, 10);
const out = { id, date: today(), window: { since: d(since), until: d(until) }, previous: { since: d(since - span), until: d(since) }, metrics: now, previous_metrics: prev };
const file = writeRun(id, "mon", "counts", out);
console.log(`${id} mon counts ${out.window.since}..${out.window.until} (previous ${out.previous.since}..${out.previous.until})`);
for (const [k, v] of Object.entries(now)) console.log(`  ${k.padEnd(26)} ${String(v.value ?? "-").padStart(8)}  prev ${String(prev[k]?.value ?? "-").padStart(8)}  ${v.source}${v.status !== "ok" ? ` ${v.status}: ${v.note ?? ""}` : ""}`);
console.log(`wrote ${file}`);
