// What ret adds to the shared count adapters: cohorts and splits from two timestamps
// on a user record, agent callers per week from MCP usage log lines, and a cold render
// of a re-entry link. Aggregates only: no names, emails, ids or caller hashes leave here.
//
// A ret metric names a source (as every skill's does) and may add `compute`:
//   (none)           the shared adapter's count (lib/sources.mjs)
//   "active"         firestore: records whose `field` is in the last `days` (a point in time)
//   "cohorts"        firestore: signup week x "active again 28+ days after signup", from
//                    `created` and `last` on the user record in `collection`
//   "split"          firestore: share of retained vs not-retained users with each of
//                    `fields` set, or with a doc in each of `subcollections`
//   "agent-returns"  gcloud-logging: the product's MCP usage lines (one JSON object per
//                    call after `prefix`, with a hashed `caller`, `method` and `tool`).
//                    Callers per ISO week, and callers seen in 2 or more weeks. The owner's
//                    own caller hashes ($OPS_HOME/presence/<id>/config/self-callers.json)
//                    and `connect_tools` never count.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { DAY, iso, configFile, mask } from "../../../lib/ops.mjs";
import { measure as measureShared, firestoreScan, fsTime, kindOf } from "../../../lib/sources.mjs";
import { openBrowser, PAGE_STATE } from "../../../lib/browser.mjs";

const present = (v) => !!v && !("nullValue" in v) && v.stringValue !== "" && v.booleanValue !== false
  && !(v.arrayValue && !(v.arrayValue.values ?? []).length) && !(v.mapValue && !Object.keys(v.mapValue.fields ?? {}).length);
const weekOf = (t) => iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY).slice(0, 10);
// The top-level parent id of a subcollection doc (users/<uid>/saved/<x> -> <uid>). In memory only.
const parentOf = (name, top) => new RegExp(`/documents/${top}/([^/]+)/`).exec(name)?.[1] ?? null;

async function cohorts(cfg, m, now) {
  const rows = await firestoreScan(cfg, m.collection, [m.created, m.last]);
  const weeks = new Map();
  let active7 = 0, active28 = 0, total = 0, eligible = 0, back = 0;
  for (const r of rows) {
    const c = fsTime(r.f[m.created]), l = fsTime(r.f[m.last]);
    if (!Number.isFinite(c)) continue;
    total++;
    if (l >= now - 7 * DAY) active7++;
    if (l >= now - 28 * DAY) active28++;
    const wk = weekOf(c);
    const w = weeks.get(wk) ?? { week: wk, signed_up: 0, eligible: 0, back_after_28d: 0 };
    w.signed_up++;
    if (c <= now - 28 * DAY) { w.eligible++; eligible++; if (l - c >= 28 * DAY) { w.back_after_28d++; back++; } }
    weeks.set(wk, w);
  }
  return { count: back, total, active_7d: active7, active_28d: active28, eligible_28d: eligible, back_after_28d: back,
    by_signup_week: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)).slice(-12) };
}

async function split(cfg, m, now) {
  const rows = await firestoreScan(cfg, m.collection, [m.created, m.last, ...(m.fields ?? [])]);
  const subs = {};
  for (const s of m.subcollections ?? []) subs[s] = new Set((await firestoreScan(cfg, s, [], { group: true })).map((d) => parentOf(d.name, m.collection)).filter(Boolean));
  const groups = { retained: { n: 0 }, not_retained: { n: 0 } };
  for (const r of rows) {
    const c = fsTime(r.f[m.created]), l = fsTime(r.f[m.last]);
    if (!Number.isFinite(c) || c > now - 28 * DAY) continue;
    const g = l - c >= 28 * DAY ? groups.retained : groups.not_retained;
    g.n++;
    const docId = r.name.split("/").pop();
    for (const f of m.fields ?? []) g[f] = (g[f] ?? 0) + (present(r.f[f]) ? 1 : 0);
    for (const s of m.subcollections ?? []) g[`has:${s}`] = (g[`has:${s}`] ?? 0) + (subs[s].has(docId) ? 1 : 0);
  }
  return { count: groups.retained.n, ...groups };
}

function agentReturns(id, cfg, m, w) {
  if (!cfg.project) throw new Error(`not configured: sources.${m.source} needs project`);
  const prefix = m.prefix ?? cfg.usage_prefix ?? "[mcp-usage]";
  const filter = [cfg.usage_filter ?? cfg.filter, `textPayload:"${prefix.replace(/"/g, '\\"')}"`, `timestamp>="${iso(w.from)}"`, `timestamp<"${iso(w.to)}"`].filter(Boolean).join(" AND ");
  let out;
  try {
    out = execFileSync("gcloud", ["logging", "read", filter, `--project=${cfg.project}`, `--limit=${cfg.limit ?? 50000}`, "--format=json(timestamp,textPayload)"],
      { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout: 300_000 });
  } catch (e) { throw new Error(e.code === "ENOENT" ? "gcloud CLI not installed" : mask(String(e.stderr || e.message).split("\n")[0])); }
  const rows = [];
  for (const r of JSON.parse(out || "[]")) {
    const i = (r.textPayload ?? "").indexOf("{"); if (i < 0) continue;
    try { rows.push({ ts: Date.parse(r.timestamp), ...JSON.parse(r.textPayload.slice(i)) }); } catch {}
  }
  const ignore = new Set(m.connect_tools ?? []);
  const selfFile = configFile(id, "self-callers.json");
  const self = new Set(selfFile ? [].concat(JSON.parse(readFileSync(selfFile, "utf8"))).map((x) => (typeof x === "string" ? x : x.caller)) : []);
  const real = rows.filter((r) => r.method === "tools/call" && r.tool && !ignore.has(r.tool) && !r.firstParty && !self.has(r.caller));
  const byWeek = new Map();
  for (const r of real) { const k = weekOf(r.ts); const s = byWeek.get(k) ?? new Set(); s.add(r.caller); byWeek.set(k, s); }
  const weeks = [...byWeek.keys()].sort();
  const series = weeks.map((k, i) => {
    const earlier = new Set(weeks.slice(0, i).flatMap((x) => [...byWeek.get(x)]));
    const cur = byWeek.get(k);
    return { week: k, callers: cur.size, returning: [...cur].filter((c) => earlier.has(c)).length };
  });
  const perCaller = new Map();
  for (const [, s] of byWeek) for (const c of s) perCaller.set(c, (perCaller.get(c) ?? 0) + 1);
  const multi = [...perCaller.values()].filter((n) => n >= 2).length;
  const wake = Object.fromEntries((m.wake_tools ?? []).map((t) => [t, real.filter((r) => r.tool === t).length]));
  const clients = {};
  for (const r of real) if (r.client) clients[r.client] = (clients[r.client] ?? 0) + 1;
  return { count: multi, lines: rows.length, self_callers_excluded: self.size, tool_calls: real.length, callers: perCaller.size,
    callers_in_2plus_weeks: multi, by_week: series, wake_tool_calls: wake, calls_by_client: clients };
}

// One ret metric for one window. Returns a result with `count`, or null with the gap in ctx.missing.
export async function measure(ctx, id, m, w, now = Date.now()) {
  if (!m.compute) return measureShared(ctx, m, w, { excludeSelf: true });
  const cfg = ctx.S[m.source] ?? {};
  const kind = kindOf(ctx.S, m.source);
  const need = m.compute === "agent-returns" ? "gcloud-logging" : "firestore";
  try {
    if (kind !== need) throw new Error(`not configured: compute "${m.compute}" needs a ${need} source, and sources.${m.source} is ${kind}`);
    if (m.compute === "active") return await measureShared(ctx, { ...m, compute: undefined }, { from: now - (m.days ?? 7) * DAY, to: now + DAY });
    if (m.compute === "cohorts") return await cohorts(cfg, m, now);
    if (m.compute === "split") return await split(cfg, m, now);
    if (m.compute === "agent-returns") return agentReturns(id, cfg, m, w);
    throw new Error(`unknown compute "${m.compute}" (active, cohorts, split, agent-returns)`);
  } catch (e) {
    const why = mask(String(e.message ?? e)).slice(0, 220);
    ctx.missing.push({ source: m.source, metric: m.id, why, fix: /^not configured/.test(why) ? "configure the source in the ledger (docs/ledger.md, Sources)" : /gcloud/.test(why) ? "install gcloud and run gcloud auth login with an account that can read production" : "check the source config and access, then re-run" });
    return null;
  }
}
// The number a pass bar reads from a measurement (`value` is a dot path, default count).
export function valueOf(result, m) {
  if (result == null) return null;
  if (m.value) return m.value.split(".").reduce((o, k) => o?.[k], result) ?? null;
  return result.count ?? null;
}

// ---------- a cold render of one re-entry link ----------
// A browser of its own (lib/browser.mjs). A signed-in render needs a storage state the
// owner made for a test account; never the owner's own session.
export async function coldRender(url, { storageState = null, waitS = 3 } = {}) {
  let b;
  try {
    b = await openBrowser({ storageState });
    const nav = await b.goto(url, { settleMs: Math.min(30, waitS) * 1000 });
    if (!nav.ok) return { ok: false, error: nav.error };
    const s = (await b.eval(PAGE_STATE)) ?? {};
    return { ok: true, engine: b.engine, status: nav.status ?? s.status, finalUrl: s.url ?? null, title: s.title ?? null, text: s.body_text ?? "", errors: s.errors ?? [] };
  } catch (e) {
    return { ok: false, error: String(e.message ?? e).slice(0, 200) };
  } finally { b?.stop(); }
}
const LOGIN_URL = /\/(sign-?in|log-?in|auth|account)(\/|\?|\.|$)/i;
const LOGIN_TEXT = /\b(sign in|log in|continue with (email|github|google)|send (me )?a (sign-in )?link|password)\b/i;
export const looksLikeLoginWall = (finalUrl, text) => LOGIN_URL.test(finalUrl ?? "") || (LOGIN_TEXT.test(text ?? "") && String(text).length < 4000);
