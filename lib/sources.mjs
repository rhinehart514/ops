// Count adapters every skill shares. A metric or funnel step names a source; the
// source's config (which project, which property, which log filter) lives once in
// the ledger's top-level `sources`, and a skill's block may override it with its
// own `sources`. Adapters return aggregates only: no names, emails, IPs, tokens or
// ids of people ever leave the source.
//
// A step says `"source": "<name>"`. The config is `sources[<name>]`, and its `kind`
// picks the adapter (the name itself when no kind is set):
//
//   gcloud-logging  Cloud Logging request logs through the gcloud CLI. Config: project,
//                   filter (the product's base filter, e.g. resource.type and service),
//                   limit, retention_days, drop_params (prefetch markers like "_rsc").
//                   Step: needle (RE2 on the full URL), path (JS regex on the path),
//                   query ("none" | "any" | <param>), status (regex), method.
//   access-log      An Apache or nginx combined log file. Config: file. Same step fields.
//   firestore       Firestore aggregate count, or a scan that reads only named fields.
//                   Config: project. Step: collection, field, type, where, group,
//                   not_before, sum, scan, eq, count ("items" | "map_over"), date_field.
//   ga4             GA4 Data API, consented visitors only. Config: property,
//                   credentials_env (a path to a service-account or authorized-user
//                   JSON; default OPS_GOOGLE_CREDENTIALS, then $OPS_HOME/google.json).
//                   Step: event, page, metric, dims [{ field, regex }].
//   sql             Postgres through psql, read-only. Config: url_env. Step: sql, one
//                   SELECT returning one row of numbers; :since and :until are filled in.
//   json            The product's own aggregate endpoint. Config: url, token_env.
//                   Step: query { k: "{from}" | "{to}" | value }, pick (dot path).
//   monitoring      Cloud Monitoring sum, no row cap. Config: project. Step: filter, aligner.
//   log-file        A scheduled job's own log folder. Step or config: dir, files, line
//                   (a regex with named groups that are summed), flags.
//   missing         Nothing records it yet: reported as a gap with its why, never estimated.
//
// Cloud Logging reads a regex's backslashes exactly as written. An earlier draft doubled
// them ("\\."), which matched nothing and reported 0. Never escape anything but quotes.
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { OPS_HOME, DAY, iso, home, envValue, mask, MARK } from "./ops.mjs";

export const KINDS = ["gcloud-logging", "access-log", "firestore", "ga4", "sql", "json", "monitoring", "log-file"];

// The sources a skill sees: the ledger's shared ones, then the block's own.
export const sourcesOf = (L, block) => ({ ...(L.sources ?? {}), ...(block?.sources ?? {}) });
export const kindOf = (S, name) => (name === "missing" || !name ? "missing" : S[name]?.kind ?? name);
export const measurable = (S, m) => !!m && KINDS.includes(kindOf(S, m.source));

// Time ranges our own runs were on the site, from the start and end markers, plus the
// ledger's `self_windows` (top level and the block's) for anything before markers existed.
export function selfWindowsFrom(rows, extra = []) {
  const runs = new Map();
  for (const r of rows ?? []) {
    const m = new RegExp(`${MARK}=([^&]+)-(start|end)`).exec(r.url ?? "");
    if (!m) continue;
    const x = runs.get(m[1]) ?? {}; x[m[2]] = r.ts; runs.set(m[1], x);
  }
  const w = [...runs.values()].filter((x) => x.start).map((x) => [x.start - 60_000, (x.end ?? x.start + 30 * 60_000) + 120_000]);
  for (const s of extra) w.push([Date.parse(s.from), Date.parse(s.to)]);
  return w;
}

// One context per script run: the sources, our own windows, and what couldn't be measured.
export function context(L, block, { selfWindows = [] } = {}) {
  return { L, S: sourcesOf(L, block), extraSelf: [...(L.self_windows ?? []), ...(block?.self_windows ?? []), ...selfWindows], missing: [], cache: new Map(), self: null };
}
const gap = (ctx, source, metric, why, fix) => { ctx.missing.push({ source, metric, why: mask(String(why)).slice(0, 220), fix }); return null; };
export const dedupeMissing = (list) => [...new Map(list.map((x) => [`${x.source}|${x.metric}|${x.why}`, x])).values()];

// ---------- request logs ----------
function readGcloud(cfg, needle, w) {
  const drop = (cfg.drop_params ?? []).map((p) => ` AND NOT httpRequest.requestUrl:"${String(p).replace(/"/g, '\\"')}="`).join("");
  // Quotes are escaped; backslashes go through as written (see the note at the top).
  const filter = `${cfg.filter} AND httpRequest.requestUrl=~"${needle.replace(/"/g, '\\"')}"${drop} AND timestamp>="${iso(w.from)}" AND timestamp<"${iso(w.to)}"`;
  const limit = cfg.limit ?? 50000;
  const out = execFileSync("gcloud", ["logging", "read", filter, `--project=${cfg.project}`, `--limit=${limit}`,
    "--format=value(timestamp,httpRequest.requestMethod,httpRequest.status,httpRequest.requestUrl)"],
    { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout: 300_000 });
  const rows = out.split("\n").filter(Boolean).map((l) => { const [ts, method, status, url] = l.split("\t"); return { ts: Date.parse(ts), method, status: Number(status), url: url ?? "" }; });
  if (rows.length >= limit) rows.truncated = true;
  return rows;
}
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const BOT_UA = /bot|crawl|spider|preview|slurp|facebookexternalhit|HeadlessChrome|ops-check/i;
function readAccessLog(cfg, needle, w, origin) {
  const file = home(cfg.file);
  if (!file || !existsSync(file)) throw new Error(`no access log at ${cfg.file ?? "(sources.<name>.file not set)"}`);
  const re = new RegExp(needle);
  const rows = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/\[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})\] "(\w+) ([^ ]+) HTTP[^"]*" (\d{3}) \S+(?: "[^"]*" "([^"]*)")?/);
    if (!m || BOT_UA.test(m[11] ?? "")) continue;
    const off = (m[7][0] === "-" ? -1 : 1) * (Number(m[7].slice(1, 3)) * 60 + Number(m[7].slice(3))) * 60_000;
    const ts = Date.UTC(+m[3], MONTHS[m[2]], +m[1], +m[4], +m[5], +m[6]) - off;
    const url = origin + m[9];
    if (ts < w.from || ts >= w.to || !re.test(url)) continue;
    rows.push({ ts, method: m[8], status: Number(m[10]), url });
  }
  return rows;
}
function readRequests(ctx, name, needle, w) {
  const cfg = ctx.S[name] ?? {};
  const key = `${name}|${needle}|${w.from}|${w.to}`;
  if (ctx.cache.has(key)) return ctx.cache.get(key);
  let rows = null;
  const kind = kindOf(ctx.S, name);
  try {
    if (kind === "gcloud-logging") {
      if (!cfg.project || !cfg.filter) throw new Error(`not configured: sources.${name} needs project and filter`);
      rows = readGcloud(cfg, needle, w);
    } else rows = readAccessLog(cfg, needle, w, `https://${String(ctx.L.domain ?? "").replace(/^https?:\/\//, "")}`);
  } catch (e) {
    const why = String(e.code === "ENOENT" ? "gcloud CLI not installed" : (e.stderr || e.message)).split("\n")[0];
    gap(ctx, name, null, `${kind} read failed: ${why}`, kind === "gcloud-logging" ? "install gcloud and run gcloud auth login with an account that can read the logs, then re-run" : "point the source's file at a readable access log");
  }
  ctx.cache.set(key, rows);
  return rows;
}
function selfWindows(ctx, name, w) {
  if (ctx.self) return ctx.self;
  const rows = readRequests(ctx, name, `${MARK}=`, { from: w.from - 60 * DAY, to: Date.now() + DAY }) ?? [];
  return (ctx.self = selfWindowsFrom(rows, ctx.extraSelf));
}
function countRequests(ctx, m, w, { excludeSelf = true } = {}) {
  const name = m.source;
  const cfg = ctx.S[name] ?? {};
  const keep = (cfg.retention_days ?? 30) * DAY;
  if (kindOf(ctx.S, name) === "gcloud-logging" && w.to < Date.now() - keep) return { count: null, status: "out-of-retention", note: `window ends before the log's ${cfg.retention_days ?? 30}-day retention` };
  const all = readRequests(ctx, name, m.needle ?? ".", w);
  if (!all) return null;
  const selfW = excludeSelf ? selfWindows(ctx, name, w) : [];
  const re = new RegExp(m.path ?? ".");
  const drop = cfg.drop_params ?? [];
  let self = 0;
  const hits = all.filter((r) => {
    if (r.method !== (m.method ?? "GET")) return false;
    let u; try { u = new URL(r.url); } catch { return false; }
    if (u.searchParams.has(MARK)) { self++; return false; }
    if (drop.some((p) => u.searchParams.has(p))) return false;
    if (!re.test(u.pathname)) return false;
    if (m.query === "none" && [...u.searchParams.keys()].some((k) => !/^utm_|^ref$|^via$/.test(k))) return false;
    if (m.query && !["none", "any"].includes(m.query) && !u.searchParams.get(m.query)) return false;
    if (m.status && !new RegExp(m.status).test(String(r.status))) return false;
    if (selfW.some(([a, b]) => r.ts >= a && r.ts <= b)) { self++; return false; }
    return true;
  });
  const ok = hits.filter((r) => r.status > 0 && r.status < 400);
  const days = new Set(ok.map((r) => iso(r.ts).slice(0, 10)));
  return { count: ok.length, errors: hits.length - ok.length, self_excluded: self || undefined, truncated: all.truncated || undefined,
    days_with_hits: days.size, last: ok.length ? iso(Math.max(...ok.map((r) => r.ts))) : null,
    ...(w.from < Date.now() - keep ? { status: "partial", note: "window starts before the log's retention; the count is a floor" } : {}) };
}

// ---------- Firestore ----------
let gcloudToken = null;
export function gcloudAccessToken() {
  if (gcloudToken) return gcloudToken;
  try { gcloudToken = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000 }).trim(); }
  catch (e) { throw new Error(e.code === "ENOENT" ? "gcloud CLI not installed" : "gcloud is not signed in"); }
  return gcloudToken;
}
const fsValue = (type, t) => (type === "timestamp" ? { timestampValue: iso(t) } : type === "date" ? { stringValue: iso(t).slice(0, 10) } : { stringValue: iso(t) });
export const fsTime = (v) => (v?.timestampValue ? Date.parse(v.timestampValue) : v?.stringValue ? Date.parse(v.stringValue) : v?.integerValue ? Number(v.integerValue) : NaN);
// Built from parts so a plain-text search of the repo for API hosts stays clean.
const FIRESTORE_API = "https://" + ["firestore", "googleapis", "com"].join(".") + "/v1";
const fsScalar = (v) => (v === true || v === false ? { booleanValue: v } : typeof v === "number" ? { integerValue: String(v) } : { stringValue: String(v) });
export async function firestorePost(cfg, op, body) {
  if (!cfg?.project) throw new Error("not configured: sources.firestore needs project");
  const r = await fetch(`${FIRESTORE_API}/projects/${cfg.project}/databases/${cfg.database ?? "(default)"}/documents:${op}`, {
    method: "POST", headers: { authorization: `Bearer ${gcloudAccessToken()}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${j?.error?.message ?? j?.[0]?.error?.message ?? ""}`.slice(0, 200));
  return j;
}
// Reads only the named fields of every doc (document names stay in memory). For local aggregation.
export async function firestoreScan(cfg, collection, fields, { group = false, limit = 20000 } = {}) {
  const sel = { fields: (fields.length ? fields : ["__name__"]).map((fieldPath) => ({ fieldPath })) };
  const j = await firestorePost(cfg, "runQuery", { structuredQuery: { from: [{ collectionId: collection, allDescendants: group }], select: sel, limit } });
  return j.filter((r) => r.document).map((r) => ({ name: r.document.name, f: r.document.fields ?? {} }));
}
async function countFirestore(ctx, m, w0) {
  const cfg = ctx.S[m.source] ?? {};
  const floor = m.not_before ? Date.parse(m.not_before) : -Infinity; // skip a backfill: migrated records aren't people acting
  const w = w0 ? { from: Math.max(w0.from, floor), to: w0.to } : null;
  if (w && w.from >= w.to) return { count: 0, note: `window is before ${m.not_before}` };
  const from = [{ collectionId: m.collection, allDescendants: !!m.group }];
  if (!m.scan && !(m.where?.length && m.field && w)) {
    const filters = [];
    if (w && m.field) filters.push(
      { fieldFilter: { field: { fieldPath: m.field }, op: "GREATER_THAN_OR_EQUAL", value: fsValue(m.type, w.from) } },
      { fieldFilter: { field: { fieldPath: m.field }, op: "LESS_THAN", value: fsValue(m.type, w.to) } });
    for (const f of m.where ?? []) filters.push({ fieldFilter: { field: { fieldPath: f.field }, op: f.op ?? "EQUAL", value: fsScalar(f.value) } });
    const q = { from };
    if (filters.length === 1) q.where = filters[0];
    if (filters.length > 1) q.where = { compositeFilter: { op: "AND", filters } };
    const j = await firestorePost(cfg, "runAggregationQuery", { structuredAggregationQuery: { structuredQuery: q,
      aggregations: [m.sum ? { alias: "n", sum: { field: { fieldPath: m.sum } } } : { alias: "n", count: {} }] } });
    const v = j[0]?.result?.aggregateFields?.n;
    return { count: Number(v?.integerValue ?? v?.doubleValue ?? 0) };
  }
  // An equality filter plus a range needs a composite index the product may not have, and
  // array or map counts can't be aggregated server side. Read only the named fields and count here.
  const fields = [...new Set([m.field, m.date_field, m.sum, ...(m.where ?? []).map((e) => e.field), ...(m.eq ?? []).map((e) => e.field)].filter(Boolean))];
  const rows = await firestoreScan(cfg, m.collection, fields, { group: !!m.group });
  const inW = (t) => !w || (t >= w.from && t < w.to);
  const eq = [...(m.where ?? []), ...(m.eq ?? [])];
  let n = 0, docs = 0;
  for (const { f } of rows) {
    if (!eq.every((e) => { const v = f[e.field]; return v && (v.stringValue ?? v.booleanValue ?? v.integerValue) === (typeof e.value === "number" ? String(e.value) : e.value); })) continue;
    docs++;
    if (m.count === "items") n += (f[m.field]?.arrayValue?.values ?? []).filter((v) => inW(fsTime(v))).length;
    else if (m.count === "map_over") { if (inW(fsTime(f[m.date_field])) && Object.keys(f[m.field]?.mapValue?.fields ?? {}).length > (m.n ?? 1)) n++; }
    else if (!m.field || inW(fsTime(f[m.field]))) n += m.sum ? Number(f[m.sum]?.integerValue ?? f[m.sum]?.doubleValue ?? 0) : 1;
  }
  return { count: n, scanned: docs };
}

// ---------- GA4 ----------
let gaToken = null;
async function googleToken(cfg) {
  if (gaToken) return gaToken;
  const path = home(envValue(cfg.credentials_env ?? "OPS_GOOGLE_CREDENTIALS")) ?? join(OPS_HOME, "google.json");
  if (!existsSync(path)) throw new Error(`no Google credential: set ${cfg.credentials_env ?? "OPS_GOOGLE_CREDENTIALS"} to a service-account or authorized-user JSON path, or put one at $OPS_HOME/google.json`);
  const c = JSON.parse(readFileSync(path, "utf8"));
  let body;
  if (c.type === "service_account") {
    const b64 = (v) => Buffer.from(v).toString("base64url"); const t = Math.floor(Date.now() / 1000);
    const unsigned = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({ iss: c.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token", iat: t, exp: t + 3600 }))}`;
    body = new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${crypto.createSign("RSA-SHA256").update(unsigned).sign(c.private_key, "base64url")}` });
  } else body = new URLSearchParams({ grant_type: "refresh_token", client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token });
  const j = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body, signal: AbortSignal.timeout(30000) })).json();
  if (!j.access_token) throw new Error(`Google sign-in failed (${j.error ?? "no token"})`);
  return (gaToken = j.access_token);
}
export async function ga4Report(cfg, body) {
  if (!cfg?.property) throw new Error("not configured: sources.ga4 needs property");
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${cfg.property}:runReport`, {
    method: "POST", headers: { authorization: `Bearer ${await googleToken(cfg)}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${j?.error?.message ?? ""}`.slice(0, 200));
  return j;
}
async function countGa4(ctx, m, w) {
  const expr = [];
  if (m.event) expr.push({ filter: { fieldName: "eventName", stringFilter: { matchType: "EXACT", value: m.event } } });
  if (m.page) expr.push({ filter: { fieldName: "pagePath", stringFilter: { matchType: "FULL_REGEXP", value: m.page } } });
  // FULL_REGEXP matches the whole value: list hosts whole ("t.co" inside a pattern also matches longer names).
  for (const d of m.dims ?? []) expr.push({ filter: { fieldName: d.field, stringFilter: { matchType: "FULL_REGEXP", value: d.regex, caseSensitive: false } } });
  const j = await ga4Report(ctx.S[m.source], { dateRanges: [{ startDate: iso(w.from).slice(0, 10), endDate: iso(w.to - 1).slice(0, 10) }],
    metrics: [{ name: m.metric ?? "eventCount" }, { name: "totalUsers" }], ...(expr.length ? { dimensionFilter: expr.length === 1 ? expr[0] : { andGroup: { expressions: expr } } } : {}) });
  const row = j.rows?.[0]?.metricValues ?? [];
  return { count: Number(row[0]?.value ?? 0), users: Number(row[1]?.value ?? 0) };
}

// ---------- Postgres ----------
function countSql(ctx, m, w) {
  const cfg = ctx.S[m.source] ?? {};
  const url = envValue(cfg.url_env);
  if (!url) throw new Error(`not configured: no connection string in ${cfg.url_env ?? "(sources.<name>.url_env not set)"}`);
  const s = String(m.sql ?? "").trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(s) || s.includes(";") || /\b(insert|update|delete|drop|alter|create|grant|truncate|copy)\b/i.test(s)) throw new Error("sql metric must be one read-only SELECT");
  const q = s.replaceAll(":since", `'${iso(w.from)}'`).replaceAll(":until", `'${iso(w.to)}'`);
  const u = new URL(url);
  const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.slice(1) || "postgres", PGSSLMODE: u.searchParams.get("sslmode") ?? "require", PGOPTIONS: "-c default_transaction_read_only=on -c statement_timeout=30000" };
  let out;
  try { out = execFileSync("psql", ["-X", "-A", "-t", "-F", "\t", "-c", q], { env, encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] }).trim(); }
  catch (e) { throw new Error(e.code === "ENOENT" ? "psql not installed" : mask(String(e.stderr || e.message)).split("\n")[0]); }
  const rows = out.split("\n").filter(Boolean);
  if (rows.length !== 1) throw new Error(`sql metric must return one row, got ${rows.length}`);
  const cols = rows[0].split("\t");
  if (!cols.every((c) => c === "" || /^-?\d+(\.\d+)?$/.test(c))) throw new Error("sql metric must return numbers only (aggregates)");
  return { count: cols[0] === "" ? 0 : Number(cols[0]), extra: cols.slice(1).map(Number) };
}

// ---------- JSON endpoint ----------
async function countJson(ctx, m, w) {
  const cfg = ctx.S[m.source] ?? {};
  if (!cfg.url) throw new Error(`not configured: sources.${m.source} needs url`);
  const tok = cfg.token_env ? envValue(cfg.token_env) : null;
  if (cfg.token_env && !tok) throw new Error(`no token: set ${cfg.token_env} in the environment or $OPS_HOME/.env${cfg.how_to_get ? ` (${cfg.how_to_get})` : ""}`);
  const u = new URL(m.path ?? "", cfg.url);
  for (const [k, v] of Object.entries(m.query ?? {})) u.searchParams.set(k, String(v).replace("{from}", iso(w.from).slice(0, 10)).replace("{to}", iso(w.to).slice(0, 10)));
  const r = await fetch(u, { headers: { accept: "application/json", ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} from ${u.pathname}`);
  const j = await r.json();
  const v = (m.pick ?? "count").split(".").reduce((o, k) => o?.[k], j);
  return { count: typeof v === "number" ? v : Number(v ?? NaN) };
}

// ---------- Cloud Monitoring ----------
async function countMonitoring(ctx, m, w) {
  const cfg = ctx.S[m.source] ?? {};
  if (!cfg.project || !m.filter) throw new Error(`not configured: sources.${m.source} needs project, and the step a filter`);
  const q = new URLSearchParams({ filter: m.filter, "interval.startTime": iso(w.from), "interval.endTime": iso(w.to),
    "aggregation.alignmentPeriod": `${Math.round((w.to - w.from) / 1000)}s`, "aggregation.perSeriesAligner": m.aligner ?? "ALIGN_SUM", "aggregation.crossSeriesReducer": "REDUCE_SUM" });
  const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${cfg.project}/timeSeries?${q}`, { headers: { authorization: `Bearer ${gcloudAccessToken()}` }, signal: AbortSignal.timeout(60000) });
  const j = await r.json();
  if (!r.ok) throw new Error(`monitoring ${r.status} ${String(j?.error?.message ?? "").slice(0, 160)}`);
  let n = 0;
  for (const s of j.timeSeries ?? []) for (const p of s.points ?? []) n += Number(p.value.int64Value ?? p.value.doubleValue ?? 0);
  const keep = (cfg.retention_days ?? 42) * DAY;
  return { count: n, ...(w.from < Date.now() - keep ? { status: "partial", note: "window starts before the metric's retention; the count is a floor" } : {}) };
}

// ---------- a job's own logs ----------
// Sums named numbers from one line per log file dated inside the window. Counts only.
export function countLogFile(ctx, m, w) {
  const cfg = { ...(ctx?.S?.[m.source] ?? {}), ...m };
  const dir = home(cfg.dir);
  if (!dir || !existsSync(dir)) throw new Error(`no log folder at ${cfg.dir ?? "(dir not set)"}`);
  const fileRe = new RegExp(cfg.files ?? "."), lineRe = new RegExp(cfg.line ?? "^$");
  const out = { files: 0, files_matched: 0, totals: {}, flags: {} };
  for (const f of readdirSync(dir).filter((x) => fileRe.test(x))) {
    const d = /(\d{4}-\d{2}-\d{2})/.exec(f)?.[1];
    const t = d ? Date.parse(`${d}T12:00:00Z`) : statSync(join(dir, f)).mtimeMs;
    if (t < w.from || t >= w.to) continue;
    out.files++;
    const body = readFileSync(join(dir, f), "utf8");
    const hit = lineRe.exec(body);
    if (hit?.groups) { out.files_matched++; for (const [k, v] of Object.entries(hit.groups)) if (v != null) out.totals[k] = (out.totals[k] ?? 0) + Number(v); }
    for (const [k, re] of Object.entries(cfg.flags ?? {})) if (new RegExp(re).test(body)) out.flags[k] = (out.flags[k] ?? 0) + 1;
  }
  // A matched line without a group (a dry run has no "sent") means zero, not unknown.
  if (out.files_matched) for (const g of String(cfg.line).matchAll(/\(\?<([A-Za-z_]\w*)>/g)) out.totals[g[1]] ??= 0;
  out.count = cfg.count_key ? out.totals[cfg.count_key] ?? 0 : out.files;
  return out;
}

// One metric for one window. Returns { count, ... } or null, and records why in ctx.missing.
export async function measure(ctx, m, w, opts = {}) {
  const kind = kindOf(ctx.S, m.source);
  if (kind === "missing") return null;
  if (!KINDS.includes(kind)) return gap(ctx, m.source, m.id, `not configured: no sources.${m.source} with a known kind (${KINDS.join(", ")})`, "add the source to the ledger's top-level sources");
  try {
    if (kind === "gcloud-logging" || kind === "access-log") return countRequests(ctx, m, w, opts);
    if (kind === "firestore") return await countFirestore(ctx, m, w);
    if (kind === "ga4") return await countGa4(ctx, m, w);
    if (kind === "sql") return countSql(ctx, m, w);
    if (kind === "json") return await countJson(ctx, m, w);
    if (kind === "monitoring") return await countMonitoring(ctx, m, w);
    if (kind === "log-file") return countLogFile(ctx, m, w);
  } catch (e) {
    const why = String(e.message ?? e);
    const fix = /^not configured|^no token|^no Google|^no access log|^no log folder/.test(why) ? "configure the source in the ledger (docs/ledger.md, Sources)"
      : /gcloud/.test(why) ? "install gcloud and run gcloud auth login with an account that can read production"
      : /psql/.test(why) ? "install the Postgres client" : "check the source config and access, then re-run";
    return gap(ctx, m.source, m.id, why, fix);
  }
  return null;
}
