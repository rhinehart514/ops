#!/usr/bin/env node
// mon unit cost: what one run of each workflow really costs, from provider billing attributed
// through the product's own counts. Where it can't be measured, it says so and marks the workflow
// `flat_or_unlimited: "forbidden"` until it can, so no unlimited or flat tier is ever pitched on
// a workflow whose cost nobody knows.
//
// mon.costs.providers, each with an id and a kind:
//   anthropic-admin     Anthropic Admin API cost report. key_env names an admin key (environment or
//                       $OPS_HOME/.env). Optional group_by and match (a regex on the row's labels).
//   openai-admin        OpenAI organization costs API. key_env names an admin key. Optional project_id.
//   gcp-billing-export  BigQuery billing export through the bq CLI: table, project_id, optional service.
//   receipt             a saved copy of a billing response at $OPS_HOME/presence/<id>/config/<file>,
//                       shaped { source, fetched, rows: [{ start, end, service, amount_usd }] }
//                       (for a host whose billing is only readable through a dashboard or connector).
// mon.costs.workflows: [{ id, label, providers: [{ provider, service? }], volume_metric, share_of_metric?, price_usd? }]
//   volume_metric and share_of_metric are ids in mon.metrics, counted for the same window.
//   With share_of_metric, the provider cost is split by volume / share_of (the workflow's share of all
//   traffic on that bill); without it, the provider rows must belong to this workflow alone.
//
// Keys are read by name and never printed. Usage: node unitcost.mjs <id> [--days=28]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { args, stop, readLedger, envValue, mask, writeRun, configFile, today, DAY } from "../../../lib/ops.mjs";
import { collect } from "./monlib.mjs";

const { id, flag } = args();
if (!id) stop("usage: unitcost.mjs <id> [--days=28]");
const L = readLedger(id);
const C = L.mon?.costs;
if (!C?.workflows?.length) stop("not configured: the ledger has no mon.costs.workflows; list the workflows and their billing providers first (see the mon skill)", 0);
const days = Number(flag("days", 28));
const until = Date.parse(today());
const since = until - days * DAY;
const iso = (t) => new Date(t).toISOString();
const noKey = (env) => ({ status: "missing", why: `not configured: no admin key in ${env ?? "(key_env not set)"} (environment or $OPS_HOME/.env)` });

async function providerCost(p, service) {
  try {
    if (p.kind === "anthropic-admin") {
      const key = envValue(p.key_env);
      if (!key) return noKey(p.key_env);
      let total = 0, page = null;
      for (let i = 0; i < 50; i++) {
        const q = new URLSearchParams({ starting_at: iso(since), ending_at: iso(until), bucket_width: "1d", ...(p.group_by ? { "group_by[]": p.group_by } : {}), ...(page ? { page } : {}) });
        const r = await fetch(`https://api.anthropic.com/v1/organizations/cost_report?${q}`, { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" }, signal: AbortSignal.timeout(30000) });
        if (!r.ok) return { status: "error", why: `anthropic ${r.status} ${mask(await r.text()).slice(0, 160)}` };
        const j = await r.json();
        for (const b of j.data ?? []) for (const row of b.results ?? []) {
          if (p.match && !Object.values(row).some((v) => typeof v === "string" && new RegExp(p.match, "i").test(v))) continue;
          const a = row.amount;
          total += typeof a === "object" && a ? Number(a.value ?? 0) * (a.currency && /cent/i.test(a.currency) ? 0.01 : 1) : Number(a ?? 0) / 100; // bare strings are cents
        }
        if (!j.has_more) break; page = j.next_page;
      }
      return { status: "ok", usd: total };
    }
    if (p.kind === "openai-admin") {
      const key = envValue(p.key_env);
      if (!key) return noKey(p.key_env);
      let total = 0, page = null;
      for (let i = 0; i < 50; i++) {
        const q = new URLSearchParams({ start_time: String(Math.floor(since / 1000)), end_time: String(Math.floor(until / 1000)), bucket_width: "1d", limit: "180", ...(p.project_id ? { "project_ids[]": p.project_id } : {}), ...(page ? { page } : {}) });
        const r = await fetch(`https://api.openai.com/v1/organization/costs?${q}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30000) });
        if (!r.ok) return { status: "error", why: `openai ${r.status} ${mask(await r.text()).slice(0, 160)}` };
        const j = await r.json();
        for (const b of j.data ?? []) for (const row of b.results ?? []) total += Number(row.amount?.value ?? 0);
        if (!j.has_more) break; page = j.next_page;
      }
      return { status: "ok", usd: total };
    }
    if (p.kind === "gcp-billing-export") {
      if (!p.table) return { status: "missing", why: "not configured: no BigQuery billing export table (Cloud Billing, Billing export, BigQuery)" };
      const svc = service ?? p.service;
      const sql = `SELECT SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) FROM \`${p.table}\` WHERE usage_start_time >= TIMESTAMP('${iso(since)}') AND usage_start_time < TIMESTAMP('${iso(until)}')${p.project_id ? ` AND project.id = '${p.project_id}'` : ""}${svc ? ` AND service.description = '${svc.replace(/'/g, "")}'` : ""}`;
      try {
        const out = execFileSync("bq", ["query", "--nouse_legacy_sql", "--format=csv", "--quiet", sql], { encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "pipe"] }).trim().split("\n");
        return { status: "ok", usd: Number(out.at(-1)) || 0 };
      } catch (e) { return { status: "error", why: e.code === "ENOENT" ? "bq CLI not installed (it comes with gcloud)" : mask(String(e.stderr || e.message)).slice(0, 200) }; }
    }
    if (p.kind === "receipt") {
      const f = p.file ? configFile(id, p.file) : null;
      if (!f) return { status: "missing", why: `no saved billing receipt at $OPS_HOME/presence/${id}/config/${p.file ?? "<file>"}` };
      const R = JSON.parse(readFileSync(f, "utf8"));
      const svc = service ?? p.service;
      const rows = (R.rows ?? []).filter((r) => (!svc || new RegExp(svc, "i").test(r.service ?? "")) && Date.parse(r.start) >= since - DAY && Date.parse(r.end ?? r.start) <= until + DAY);
      return { status: rows.length ? "ok" : "empty", usd: rows.reduce((s, r) => s + Number(r.amount_usd ?? 0), 0), receipt: `${p.file} (${R.source}, fetched ${R.fetched})`, rows: rows.length };
    }
    return { status: "missing", why: `unknown provider kind ${p.kind}` };
  } catch (e) { return { status: "error", why: `network error or bad response: ${mask(String(e.cause?.code ?? e.message)).slice(0, 160)}` }; }
}

const providers = Object.fromEntries((C.providers ?? []).map((p) => [p.id, p]));
const metricIds = new Set(C.workflows.flatMap((w) => [w.volume_metric, w.share_of_metric]).filter(Boolean));
const volumes = metricIds.size ? await collect(L, { id, since, until, only: metricIds }) : {};
const workflows = [];
for (const w of C.workflows) {
  const parts = [];
  for (const ref of w.providers ?? []) {
    const p = providers[ref.provider];
    parts.push({ provider: ref.provider, service: ref.service ?? null, ...(p ? await providerCost(p, ref.service) : { status: "missing", why: `provider ${ref.provider} not in mon.costs.providers` }) });
  }
  const vol = volumes[w.volume_metric] ?? { value: null, status: "missing", note: w.volume_metric ? `metric ${w.volume_metric} not counted` : "no volume_metric" };
  const share = w.share_of_metric ? volumes[w.share_of_metric] : null;
  const costKnown = parts.length > 0 && parts.every((x) => x.status === "ok");
  const volKnown = vol.status === "ok" && vol.value > 0 && (!share || (share.status === "ok" && share.value > 0));
  const fraction = share ? vol.value / share.value : 1;
  const attributed = costKnown ? parts.reduce((s, x) => s + x.usd, 0) * (share ? fraction : 1) : null;
  const unit = costKnown && volKnown ? attributed / vol.value : null;
  const basis = unit != null ? "measured" : "unmeasured";
  workflows.push({ id: w.id, label: w.label ?? null, basis, cost_usd: attributed != null ? Math.round(attributed * 100) / 100 : null, volume: vol.value ?? null, volume_status: vol.status,
    share: share ? { of: w.share_of_metric, value: share.value, fraction: Math.round(fraction * 10000) / 10000 } : null,
    unit_cost_usd: unit != null ? Math.round(unit * 10000) / 10000 : null,
    price_usd: w.price_usd ?? null, margin_per_unit_usd: unit != null && w.price_usd != null ? Math.round((w.price_usd - unit) * 10000) / 10000 : null,
    flat_or_unlimited: basis === "measured" ? "allowed-with-cap" : "forbidden",
    why: basis === "measured" ? null : [...parts.filter((x) => x.status !== "ok").map((x) => `${x.provider}: ${x.why ?? x.status}`), ...(!parts.length ? ["no billing provider attributed"] : []), ...(!volKnown ? [`volume: ${vol.note ?? vol.status}`] : [])].join("; "),
    parts });
}
const out = { id, date: today(), window: { since: iso(since).slice(0, 10), until: iso(until).slice(0, 10) }, workflows,
  rule: "A workflow with basis 'unmeasured' gets no unlimited or flat tier until its cost is measured." };
const file = writeRun(id, "mon", "cost", out);
console.log(`${id} mon unit cost ${out.window.since}..${out.window.until}`);
for (const w of workflows) console.log(`  ${String(w.id ?? "?").padEnd(24)} ${String(w.basis).padEnd(10)} ${w.unit_cost_usd != null ? `$${w.unit_cost_usd}/unit over ${w.volume}` : w.why}`);
console.log(`wrote ${file}`);
