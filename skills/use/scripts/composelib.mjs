// Shared helpers for context.mjs, compose.mjs, move.mjs and taste.mjs: every ledger with a
// use block, resolving a URL to a product and screen, reading the verdict log (from the ref,
// else from disk read-only, as eval-use does), the log parsed with the shot and "reacted to"
// lines, and the browser bits: PNG shots, loading our own page with the ops-check marker,
// and rendering local PNGs in a blank page (overlays, side-by-sides).
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { PRESENCE, DAY, home, marked, domainOf } from "../../../lib/ops.mjs";
import { repoOf, repoRead, verdicts, pendingVerdictsText, withPending } from "./uselib.mjs";
import { DEVICES } from "../../../lib/browser.mjs";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isLocal = (u) => { try { return /^(localhost|127\.|\[::1\])/.test(new URL(u).hostname); } catch { return false; } };
export const ageDays = (d, now = Date.now()) => { const t = Date.parse(d); return Number.isFinite(t) ? Math.floor((now - t) / DAY) : null; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (d) => { const m = String(d ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}` : String(d ?? "?"); };

// ---------- ledgers ----------
// Every $OPS_HOME/presence/<id>.json (backups like .json.bak-* are skipped), parsed; a bad one is skipped.
export function allLedgers() {
  if (!existsSync(PRESENCE)) return [];
  const out = [];
  for (const f of readdirSync(PRESENCE).filter((x) => x.endsWith(".json")).sort()) {
    try { const L = JSON.parse(readFileSync(join(PRESENCE, f), "utf8")); out.push({ id: L.id ?? f.replace(/\.json$/, ""), L }); } catch {}
  }
  return out;
}
export const useLedgers = () => allLedgers().filter(({ L }) => L.use && Object.keys(L.use).length);

// Hosts a ledger answers to: use.serve.origin and its bare domain, www stripped.
export function hostsOf(L) {
  const hs = new Set();
  const o = L.use?.serve?.origin; if (o) { try { hs.add(new URL(o).host.replace(/^www\./, "").toLowerCase()); } catch {} }
  const d = domainOf(String(L.domain ?? "")); if (d && d !== "none") hs.add(d);
  return hs;
}

// A core screen path like "/b/<handle>/<project>?bring=a,b" against a URL path and query.
// <x>, [x] and :x segments are wildcards. Returns null (no match) or a score: exact segments
// count 2, wildcards 1; query keys the screen names and the URL has add 1 each, and a
// screen that names query keys the URL lacks loses 1 (used only to break ties).
export function matchScreen(screenPath, pathname, search = "") {
  const sp = new URL(screenPath ?? "/", "http://x");
  const a = sp.pathname.split("/").filter(Boolean), b = decodeURI(pathname).split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  let score = 0;
  for (let i = 0; i < a.length; i++) {
    const wild = /^(<[^>]+>|\[[^\]]+\]|:.+)$/.test(decodeURIComponent(a[i]));
    if (wild) score += 1; else if (a[i].toLowerCase() === b[i].toLowerCase()) score += 2; else return null;
  }
  const have = new URLSearchParams(search), want = [...sp.searchParams.keys()];
  for (const k of want) score += have.has(k) ? 1 : -1;
  return score;
}

// URL -> { id, L, screen, candidates, how }. Product by host; screen by path, best score.
export function resolveUrl(url) {
  let u; try { u = new URL(url); } catch { return { id: null, why: `not a URL: ${url}` }; }
  const host = u.host.replace(/^www\./, "").toLowerCase();
  const hits = allLedgers().filter(({ L }) => hostsOf(L).has(host));
  if (!hits.length) return { id: null, why: `no ledger in ${PRESENCE} has ${host} as use.serve.origin or domain` };
  const withUse = hits.filter(({ L }) => L.use && Object.keys(L.use).length);
  const pick = (withUse[0] ?? hits[0]);
  const others = hits.filter((h) => h !== pick).map((h) => h.id);
  const scored = (pick.L.use?.core_screens ?? []).map((s) => ({ s, score: matchScreen(s.path, u.pathname, u.search) })).filter((x) => x.score != null).sort((x, y) => y.score - x.score);
  const tie = scored.length > 1 && scored[0].score === scored[1].score;
  return { id: pick.id, L: pick.L, also_matched: others, screen: scored[0]?.s ?? null, ambiguous: tie ? scored.filter((x) => x.score === scored[0].score).map((x) => x.s.id) : null,
    candidates: scored.map((x) => ({ id: x.s.id, path: x.s.path, score: x.score })) };
}

// ---------- the verdict log ----------
// From the configured ref, else (a shared checkout's uncommitted log) from disk, read-only.
export function readLog(id, U) {
  const r = readLogOnly(id, U);
  const pend = pendingVerdictsText(id);
  if (!pend) return r;
  return { ...r, text: withPending(id, r.text), source: `${r.source} + pending verdicts (presence/${id}/use-verdicts-pending.md)` };
}
function readLogOnly(id, U) {
  const repo = repoOf(id, U);
  if (!repo.path) return { repo, text: null, source: "no repo path" };
  const atRef = repoRead(repo, repo.verdicts);
  if (atRef != null) return { repo, text: atRef, source: repo.ref ? `git show ${repo.ref}` : "disk" };
  if (repo.ref) { const disk = repoRead({ ...repo, ref: null }, repo.verdicts); if (disk != null) return { repo, text: disk, source: `disk (not on ${repo.ref})` }; }
  return { repo, text: null, source: `not found at ${repo.verdicts}` };
}
// A file from the repo at its ref, falling back to disk read-only, with where it came from.
export function repoFile(repo, path) {
  const atRef = repoRead(repo, path);
  if (atRef != null) return { text: atRef, source: repo.ref ? `git show ${repo.ref}` : "disk" };
  if (repo.ref) { const d = repoRead({ ...repo, ref: null }, path); if (d != null) return { text: d, source: `disk (not on ${repo.ref})` }; }
  return { text: null, source: "absent" };
}

// verdicts() plus what each entry carries under its heading: the shot (a markdown image on
// the line after the heading), every quote line, and the "What he reacted to" line.
// Stage: uselib reads "material" only as its own " · material" part; a label like
// "direction (material)" is material too, so this also checks the last part for the word.
export function parseLog(text, repo) {
  if (!text) return [];
  const base = verdicts(text);
  const blocks = text.split(/\n(?=## )/).filter((s) => s.startsWith("## "));
  const logDir = repo?.path ? join(home(repo.path), dirname(repo.verdicts ?? "")) : null;
  return base.map((v, i) => {
    const lines = blocks[i].split("\n").slice(1);
    const imgs = [];
    for (const l of lines) { const m = l.trim().match(/^!\[[^\]]*\]\(([^)\s]+)/); if (m) imgs.push(m[1]); else if (l.trim()) break; }
    const quotes = lines.filter((l) => l.startsWith("> ")).map((l) => l.slice(2).trim());
    const rl = lines.find((l) => /^(what (he|she|they) reacted to|reacted to)\s*:/i.test(l.trim()));
    const after = v.heading.split(" · ").slice(1).join(" · ");
    const stage = v.stage === "material" || /\bmaterial\b/i.test(v.heading.split(" · ").at(-1)) ? "material" : "sketch";
    const subject = v.heading.split(" · ").slice(1, -1).join(" · ") || after;
    const shot = imgs[0] ?? null;
    const shotAbs = shot && logDir && !/^https?:/.test(shot) ? join(logDir, shot) : shot;
    return { ...v, stage, subject, quotes, quote_full: quotes.join(" "), reacted_to: rl ? rl.replace(/^[^:]+:\s*/, "").trim() : null,
      shot, shot_path: shotAbs, shot_exists: shotAbs && !/^https?:/.test(shotAbs) ? existsSync(shotAbs) : null, shots: imgs };
  });
}

// Which entries are about a screen: its id (hyphens as spaces too), its path, or a word of its
// path (3+ letters, not a parameter), case-insensitive, looked for in the heading after the date.
export function screenTerms(s) {
  const p = new URL(s.path ?? "/", "http://x").pathname;
  const words = p.split("/").filter((w) => w && !/^(<|\[|:)/.test(w) && w.length >= 3);
  const terms = [{ t: s.id, how: "id" }, { t: s.id.replace(/-/g, " "), how: "id" }];
  if (p !== "/") terms.push({ t: p.replace(/\/<[^>]+>|\/\[[^\]]+\]|\/:[^/]+/g, "").replace(/\/$/, "") || p, how: "path" });
  for (const w of words) terms.push({ t: w, how: "path word" });
  return terms.filter((x, i, a) => x.t && a.findIndex((y) => y.t.toLowerCase() === x.t.toLowerCase()) === i);
}
export function aboutScreen(entry, s) {
  const hay = entry.heading.split(" · ").slice(1).join(" · ").toLowerCase();
  for (const { t, how } of screenTerms(s)) {
    const esc = t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`).test(hay)) return { how, term: t };
  }
  return null;
}

// ---------- browser ----------
// A PNG of the viewport (or a clip in document px). Chrome over DevTools; the Playwright
// fallback writes a JPEG next to it instead and says so.
export async function shotPng(b, file, { clip = null, full = false } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  if (b.engine !== "chrome") { const j = file.replace(/\.png$/, ".jpg"); return (await b.screenshot(j, { fullPage: full })) ? j : null; }
  let params = { format: "png", captureBeyondViewport: !!(clip || full) };
  if (clip) params.clip = { ...clip, scale: 1 };
  else if (full) { const m = await b.send("Page.getLayoutMetrics"); const c = m.result?.cssContentSize ?? m.result?.contentSize; if (c) params.clip = { x: 0, y: 0, width: Math.ceil(c.width), height: Math.min(Math.ceil(c.height), 8000), scale: 1 }; }
  const r = await b.send("Page.captureScreenshot", params);
  if (!r.result?.data) return null;
  writeFileSync(file, Buffer.from(r.result.data, "base64"));
  return file;
}

// Our own public origin gets the family's ops-check marker on the page URL; peers and local builds don't.
export function pageUrl(url, ours) { return ours && !isLocal(url) ? marked(url) : url; }

// Render a small HTML document (images by absolute file path) at a fixed size and save a PNG.
// The HTML is written beside the output and deleted after. Chrome engine only.
export async function renderHtml(b, html, out, { width, height, scale = 1 }) {
  if (b.engine !== "chrome") return null;
  const tmp = join(dirname(out), `.render-${basename(out, ".png")}-${process.pid}.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(tmp, html);
  try {
    await b.send("Emulation.setDeviceMetricsOverride", { width: Math.ceil(width), height: Math.ceil(height), deviceScaleFactor: scale, mobile: false });
    const nav = await b.goto(pathToFileURL(tmp).toString(), { settleMs: 400 });
    if (!nav.ok) return null;
    await b.eval(`() => Promise.all([...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; }))).then(() => true)`);
    return await shotPng(b, out, { clip: { x: 0, y: 0, width: Math.ceil(width), height: Math.ceil(height) } });
  } finally { rmSync(tmp, { force: true }); }
}
// PNG pixel size, read from its header.
export function pngSize(file) {
  const b = readFileSync(file);
  if (b.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
export const fileUrl = (p) => pathToFileURL(p).toString();
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Back to the device's own metrics after a hiDpi or render change.
export async function resetDevice(b, device) {
  if (b.engine !== "chrome") return;
  const d = DEVICES[device];
  await b.send("Emulation.setDeviceMetricsOverride", { width: d.width, height: d.height, deviceScaleFactor: d.scale, mobile: d.mobile });
}
