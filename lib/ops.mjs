// Shared helpers for every skill's scripts: the OPS_HOME layout, arguments, the
// ledger, dated run files, a write of one block that leaves every other byte of
// the ledger alone, keys read by name and never printed, and polite fetches.
// Node 20+, no install.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

export const OPS_HOME = process.env.OPS_HOME ?? join(homedir(), ".ops");
export const PRESENCE = join(OPS_HOME, "presence");
export const REPORTS = join(OPS_HOME, "reports");
export const ENV_FILE = join(OPS_HOME, ".env");
export const DAY = 86_400_000;
export const today = () => new Date().toISOString().slice(0, 10);
export const iso = (t) => new Date(t).toISOString();
export const home = (p) => (p ? String(p).replace(/^~(?=\/|$)/, homedir()) : p);

// `node x.mjs <id> --flag=value --switch`. A bare --switch reads as true.
export function args(argv = process.argv.slice(2)) {
  const id = argv.find((x) => !x.startsWith("--"));
  const flag = (n, d) => {
    const f = argv.find((x) => x === `--${n}` || x.startsWith(`--${n}=`));
    if (!f) return d;
    return f.includes("=") ? f.slice(n.length + 3) : true;
  };
  const list = (n) => { const v = flag(n, ""); return v && v !== true ? new Set(String(v).split(",").map((s) => s.trim()).filter(Boolean)) : null; };
  return { id, flag, list, positional: argv.filter((x) => !x.startsWith("--")) };
}

// A script that can't run says why in one line and exits 0 or 1, never with a stack trace.
export function stop(message, code = 1) {
  (code ? console.error : console.log)(message);
  process.exit(code);
}

// ---------- the ledger ----------
export const ledgerPath = (id) => join(PRESENCE, `${id}.json`);
export function readLedger(id) {
  const p = ledgerPath(id);
  if (!existsSync(p)) stop(`no ledger at ${p}. Set OPS_HOME or create the ledger first (see docs/ledger.md).`);
  return readJSON(p);
}
// Parse a JSON file or stop with one line naming it, never a stack trace.
export function readJSON(p) {
  try { return JSON.parse(readFileSync(p, "utf8")); }
  catch (e) { stop(`bad JSON in ${p}: ${String(e.message ?? e).slice(0, 120)}`); }
}
export function projects() {
  const p = join(OPS_HOME, "projects.json");
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")).projects ?? [] : [];
}
export const project = (id) => projects().find((p) => p.id === id) ?? null;
export function facts(id) {
  const p = join(OPS_HOME, "facts", `${id}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
}

// The ledger stores a bare domain. Every URL starts from this, never from the bare value.
export function originOf(L) {
  const d = String(L.domain ?? "").trim();
  if (!d) stop("ledger has no domain");
  return new URL(/^https?:\/\//.test(d) ? d : `https://${d}`).origin;
}
export const abs = (L, u) => new URL(u, originOf(L)).toString();

// A product's local checkout, from projects.json `path`. Read only, through git show on origin/main.
export function repoDir(id) {
  const p = home(project(id)?.path);
  return p && existsSync(join(p, ".git")) ? p : null;
}
export function gitShow(dir, path, { fetch = true, branch = "origin/main" } = {}) {
  try {
    if (fetch) execFileSync("git", ["-C", dir, "fetch", "-q", "origin"], { stdio: "ignore", timeout: 60_000 });
    const head = execFileSync("git", ["-C", dir, "rev-parse", "--short", branch], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const text = execFileSync("git", ["-C", dir, "show", `${branch}:${path}`], { encoding: "utf8", maxBuffer: 8 << 20, stdio: ["ignore", "pipe", "ignore"] });
    return { head, text };
  } catch { return null; }
}

// ---------- run files ----------
// $OPS_HOME/presence/<id>/<prefix>-<kind>-<date>.json, then -2, -3 on the same day.
export function runPath(id, prefix, kind, ext = "json") {
  const dir = join(PRESENCE, id);
  mkdirSync(dir, { recursive: true });
  const stem = prefix ? `${prefix}-${kind}` : kind;
  let p = join(dir, `${stem}-${today()}.${ext}`);
  for (let n = 2; existsSync(p); n++) p = join(dir, `${stem}-${today()}-${n}.${ext}`);
  return p;
}
export function writeRun(id, prefix, kind, data) {
  const p = runPath(id, prefix, kind);
  writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
  return p;
}
// Every run file of a kind, oldest first (a -2 sorts after the plain one of its day).
export function runFiles(id, prefix, kind) {
  const dir = join(PRESENCE, id);
  if (!existsSync(dir)) return [];
  const stem = (prefix ? `${prefix}-${kind}` : kind).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${stem}-(\\d{4}-\\d{2}-\\d{2})(?:-(\\d+))?\\.json$`);
  return readdirSync(dir).map((f) => ({ f, m: f.match(re) })).filter((x) => x.m)
    .sort((a, b) => a.m[1].localeCompare(b.m[1]) || Number(a.m[2] ?? 1) - Number(b.m[2] ?? 1))
    .map(({ f, m }) => ({ file: f, date: m[1], path: join(dir, f), read: () => JSON.parse(readFileSync(join(dir, f), "utf8")) }));
}
export function latestRun(id, prefix, kind) {
  const f = runFiles(id, prefix, kind).at(-1);
  return f ? { file: f.file, path: f.path, data: f.read() } : null;
}
// Latest file another skill wrote, e.g. (id, /^plg-counts-.*\.json$/).
export function latestSibling(id, re) {
  const dir = join(PRESENCE, id);
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).filter((x) => re.test(x)).sort().at(-1);
  if (!f) return null;
  try { return { file: f, data: JSON.parse(readFileSync(join(dir, f), "utf8")) }; } catch { return { file: f, data: null }; }
}
// Per-product files a skill reads but never writes: $OPS_HOME/presence/<id>/config/<name>.
export function configFile(id, name) {
  const p = join(PRESENCE, id, "config", name);
  return existsSync(p) ? p : null;
}

// ---------- writing one block ----------
// The [start, end) span of a top-level key's value in JSON text.
function topLevelSpan(text, key) {
  let depth = 0, inStr = false, strStart = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") { i++; continue; }
      if (c !== '"') continue;
      inStr = false;
      if (depth !== 1 || JSON.parse(text.slice(strStart, i + 1)) !== key) continue;
      let j = i + 1; while (/\s/.test(text[j])) j++;
      if (text[j] !== ":") continue;
      j++; while (/\s/.test(text[j])) j++;
      const vStart = j; let d = 0, s = false;
      for (; j < text.length; j++) {
        const ch = text[j];
        if (s) { if (ch === "\\") { j++; continue; } if (ch === '"') s = false; continue; }
        if (ch === '"') { s = true; continue; }
        if (ch === "{" || ch === "[") d++;
        else if (ch === "}" || ch === "]") { if (d === 0) break; d--; if (d === 0) { j++; break; } }
        else if (d === 0 && ch === ",") break;
      }
      return [vStart, j];
    }
    if (c === '"') { inStr = true; strStart = i; }
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") depth--;
  }
  return null;
}
const indent = (v) => JSON.stringify(v, null, 2).replace(/\n/g, "\n  ");
function replaceKey(text, key, value) {
  const span = topLevelSpan(text, key);
  if (span) return text.slice(0, span[0]) + indent(value) + text.slice(span[1]);
  const end = text.lastIndexOf("}");
  let k = end - 1; while (/\s/.test(text[k])) k--;
  return text.slice(0, k + 1) + `,\n  ${JSON.stringify(key)}: ${indent(value)}\n` + text.slice(end);
}
// Read, change only the allowed keys, check every other key came back deep-equal, and
// re-read right before writing so another session's edit in between isn't lost.
function writeKeys(id, allowed, changes) {
  const p = ledgerPath(id);
  const before = readFileSync(p, "utf8");
  const parsed = JSON.parse(before);
  let after = before;
  for (const [k, v] of Object.entries(changes(parsed))) {
    if (!allowed.includes(k)) throw new Error(`refusing to write: ${k} is not this skill's`);
    after = replaceKey(after, k, v);
  }
  const check = JSON.parse(after);
  for (const k of new Set([...Object.keys(parsed), ...Object.keys(check)])) {
    if (allowed.includes(k)) continue;
    if (!isDeepStrictEqual(parsed[k], check[k])) throw new Error(`refusing to write: key ${k} would change`);
  }
  if (readFileSync(p, "utf8") !== before) throw new Error("ledger changed while we worked; re-run");
  writeFileSync(p, after);
  return check;
}
// Replace one skill's block. `mutate` gets a copy of the block and returns the new one.
export function writeBlock(id, key, mutate) {
  return writeKeys(id, [key], (parsed) => {
    const b = structuredClone(parsed[key] ?? {});
    const next = mutate(b) ?? b;
    next.updated = today();
    return { [key]: next };
  })[key];
}
// Add or update one skill's openings. Another skill's entries are only ever appended to
// (an opening handed over with `for: true`), never changed. A dropped one is never re-added.
export function upsertOpportunities(id, skill, items) {
  return writeKeys(id, ["opportunities"], (parsed) => {
    const list = structuredClone(parsed.opportunities ?? []);
    for (const o of items) {
      if (o.skill !== skill && !o.for) throw new Error(`${skill} writes only "skill": "${skill}" openings, or hands one over with for: true`);
      const i = list.findIndex((x) => x.skill === o.skill && x.what === o.what);
      if (i < 0) list.push(o);
      else if (list[i].status === "dropped") continue;
      else if (list[i].skill === skill) list[i] = { ...list[i], ...o };
    }
    return { opportunities: list.map(({ for: _f, ...o }) => o) };
  }).opportunities;
}

// ---------- keys: read by name, never printed ----------
export function envValue(name) {
  if (!name) return null;
  if (process.env[name]) return process.env[name];
  if (!existsSync(ENV_FILE)) return null;
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, "") || null;
  }
  return null;
}
export const mask = (s) => String(s)
  .replace(/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{6,}/g, "$1_$2_•••")
  .replace(/(AIza|AQ\.|sk-ant-|sk-|ghp_|xox[bp]-)[A-Za-z0-9_\-.]{6,}/g, "$1•••")
  .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g, "$1•••@")
  .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/g, "$1•••");

// ---------- text we store ----------
export const quote = (s, n = 200) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
// Stored quotes never carry an address, phone, handle or one-time token. Phones are the
// 3-3-4 shape only, so ISO dates and counts aren't mistaken for one.
export const scrub = (s) => String(s ?? "")
  .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
  .replace(/(?<![\d-])(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\d-])/g, "[phone]")
  .replace(/(^|\s)@[A-Za-z0-9_]{2,}/g, "$1[handle]")
  .replace(/([?&](?:token|code|state|key|sig|signature)=)[^&\s"]+/gi, "$1…");
export const text = (html) => String(html ?? "").replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
export function domainOf(u) {
  try { return new URL(/^https?:/.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; }
}

// ---------- fetching ----------
export const UA = "ops-check/1.0 (+read-only product checks; Sec-GPC)";
export async function get(url, { timeout = 20000, headers = {}, method = "GET", body, redirect = "follow" } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { method, body, redirect, headers: { "user-agent": UA, "sec-gpc": "1", ...headers }, signal: AbortSignal.timeout(timeout) });
    const ms = Date.now() - t0;
    const b = method === "HEAD" ? "" : await r.text();
    return { ok: r.ok, status: r.status, url: r.url, ms, total_ms: Date.now() - t0, headers: Object.fromEntries(r.headers), body: b };
  } catch (e) {
    return { ok: false, status: 0, url, ms: Date.now() - t0, error: String(e.cause?.code || e.name || e.message) };
  }
}
export async function getJSON(url, opts) { const r = await get(url, opts); try { return { ...r, json: JSON.parse(r.body) }; } catch { return { ...r, json: null }; } }
export async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

// Our own checks mark themselves so every count can drop them: a marker request at the
// start and end of a run (`/robots.txt?ops-check=<run>-start|end`), and `ops-check=<date>`
// on every page a script loads. Counts drop both, plus the ledger's `self_windows`.
export const MARK = "ops-check";
export const runId = (prefix) => `${prefix}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}-${process.pid}`;
export const marker = (origin, run, phase) => fetch(`${origin}/robots.txt?${MARK}=${run}-${phase}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) }).catch(() => {});
export function marked(url) { const u = new URL(url); u.searchParams.set(MARK, today()); return u.toString(); }
