#!/usr/bin/env node
// Render a proposed move on the real live page, in the product's own fonts, colours and data:
// load the page, shoot "before", inject the CSS (a style tag) and/or run the JS in the page,
// settle, shoot "after", then lay before and after side by side, labeled, per device. Consent
// banners are hidden for both shots with uselib's PREPARE (never clicked); forms are never
// submitted (the browser cancels every submit). Our own public origin gets the ops-check marker.
//
// Usage: node move.mjs (<id> --screen=<id> | --url=<url> --id=<id>) --label=<name> (--css=<file> | --js=<file> | both)
//                      [--devices=desktop,phone] [--settle=2500] [--after=1200]
// The JS file is the body of an async function run in the page; whatever it returns is kept in the run file.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { args, stop, today, home, marker, runId, ledgerPath, PRESENCE } from "../../../lib/ops.mjs";
import { openBrowser, DEVICES } from "../../../lib/browser.mjs";
import { useBlock, PREPARE, requireValues } from "./uselib.mjs";
import { resolveUrl, hostsOf, isLocal, shotPng, pageUrl, renderHtml, fileUrl, esc, sleep } from "./composelib.mjs";

const { id: argId, flag } = args();
requireValues(flag, ["url", "screen", "id", "css", "js", "label", "devices", "settle", "after"]);
const usage = "usage: move.mjs (<id> --screen=<id> | --url=<url> --id=<id>) --label=<name> (--css=<file> | --js=<file> | both) [--devices=desktop,phone] [--settle=2500]";
const label = flag("label");
if (!label || label === true) stop(usage);
const slug = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
if (!slug) stop("--label needs letters or digits");
const read = (f) => { if (!f || f === true) return null; const p = resolve(home(String(f))); if (!existsSync(p)) stop(`no file at ${p}`); return { path: p, text: readFileSync(p, "utf8") }; };
const css = read(flag("css")), js = read(flag("js"));
if (!css && !js) stop(`nothing to render: pass --css=<file>, --js=<file> or both\n${usage}`);
const SETTLE = Number(flag("settle", 2500)), AFTER = Number(flag("after", 1200));
const devices = String(flag("devices", "desktop,phone")).split(",").map((s) => s.trim()).filter((d) => DEVICES[d]);

// ---------- the page ----------
let id = argId, target;
if (flag("url")) {
  const url = String(flag("url")), r = resolveUrl(url);
  id = flag("id") && flag("id") !== true ? String(flag("id")) : r.id;
  if (!id) stop(`can't tell which product ${url} belongs to; pass --id=<id>`);
  if (!existsSync(ledgerPath(id))) stop(`no ledger at ${ledgerPath(id)}. Start one with: node ledger.mjs ${id} --create --domain=<domain|none>`);
  const L = JSON.parse(readFileSync(ledgerPath(id), "utf8"));
  target = { screen: r.id === id && r.screen ? r.screen.id : "adhoc", url, ours: isLocal(url) || hostsOf(L).has(new URL(url).host.replace(/^www\./, "").toLowerCase()) };
} else {
  if (!id || !flag("screen") || flag("screen") === true) stop(usage);
  const U = useBlock(id), s = (U.core_screens ?? []).find((x) => x.id === flag("screen"));
  if (!s) stop(`no core screen ${flag("screen")}; core screens: ${(U.core_screens ?? []).map((x) => x.id).join(", ")}`);
  if (!U.serve?.origin) stop("not configured: set use.serve.origin or pass --url", 0);
  if (/<[^>]+>|\[[^\]]+\]/.test(s.path ?? "")) stop(`${s.id}'s path ${s.path} has a parameter; pass --url=<a real address> --id=${id}`);
  target = { screen: s.id, url: new URL(s.path ?? "/", U.serve.origin).toString(), ours: true };
}

// use-move-<date>-<label>.json, then -2, -3 on the same day.
const dirOf = join(PRESENCE, id); mkdirSync(dirOf, { recursive: true });
let stem = `use-move-${today()}-${slug}`;
for (let n = 2; existsSync(join(dirOf, `${stem}.json`)); n++) stem = `use-move-${today()}-${slug}-${n}`;
const file = join(dirOf, `${stem}.json`), dir = join(dirOf, stem);
mkdirSync(dir, { recursive: true });

const INJECT_CSS = (text) => `() => { const s = document.createElement("style"); s.id = "use-move-css"; s.textContent = ${JSON.stringify(text)}; document.head.appendChild(s); return true; }`;
const RUN_JS = (text) => `async () => { try { const v = await (async () => {\n${text}\n})(); return { ok: true, value: v === undefined ? null : JSON.parse(JSON.stringify(v)) }; } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 300) }; } }`;
const STATE = `() => ({ height: document.documentElement.scrollHeight, blocked_submits: window.__opsBlocked || 0, url: location.href })`;

const rid = runId("use-move");
const mark = target.ours && !isLocal(target.url);
if (mark) await marker(new URL(target.url).origin, rid, "start");
const results = [];
for (const device of devices) {
  const d = DEVICES[device];
  let b;
  try { b = await openBrowser({ device, blockSubmits: true }); } catch (e) { stop(`no browser: ${String(e.message ?? e).slice(0, 200)}`); }
  try {
    const nav = await b.goto(pageUrl(target.url, target.ours), { settleMs: SETTLE });
    if (!nav.ok) { results.push({ device, load_error: nav.error ?? "did not load" }); process.stderr.write(`${device}: did not load\n`); continue; }
    await b.eval(PREPARE); await b.eval(`() => { window.scrollTo(0, 0); return true; }`); await sleep(300);
    const before = await shotPng(b, join(dir, `before-${device}.png`));
    const s0 = await b.eval(STATE);
    const r = { device, status: nav.status ?? null, css: !!css, js: null };
    if (css) await b.eval(INJECT_CSS(css.text));
    if (js) r.js = (await b.eval(RUN_JS(js.text))) ?? { ok: false, error: "no result from the page" };
    await sleep(AFTER);
    await b.eval(PREPARE); await b.eval(`() => { window.scrollTo(0, 0); return true; }`); await sleep(300);
    const after = await shotPng(b, join(dir, `after-${device}.png`));
    const s1 = await b.eval(STATE);
    r.page_height = { before: s0?.height ?? null, after: s1?.height ?? null };
    r.blocked_submits = s1?.blocked_submits ?? 0;
    if (s1?.url && s0?.url && s1.url !== s0.url) r.navigated_to = s1.url;
    // Side by side: both first screens at their CSS size, labeled.
    let side = null;
    if (before && after && before.endsWith(".png") && after.endsWith(".png")) {
      const pad = 24, head = 40, W = d.width * 2 + pad * 3, H = d.height + head + pad;
      const cell = (img, text) => `<figure><figcaption>${esc(text)}</figcaption><img src="${fileUrl(img)}" width="${d.width}" height="${d.height}"></figure>`;
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#e5e5ea}body{display:flex;gap:${pad}px;padding:0 ${pad}px ${pad}px}figure{margin:0}figcaption{height:${head}px;line-height:${head}px;font:600 15px/40px ui-monospace,Menlo,monospace;color:#1c1c1e}img{display:block;box-shadow:0 0 0 1px rgba(0,0,0,.15)}</style></head><body>${cell(before, `before · ${device}`)}${cell(after, `after · ${label} · ${device}`)}</body></html>`;
      side = await renderHtml(b, html, join(dir, `side-by-side-${device}.png`), { width: W, height: H, scale: d.mobile ? 2 : 1 });
    }
    r.shots = { before, after, side_by_side: side };
    results.push(r);
    console.log(`${device}: before ${before}\n${" ".repeat(device.length)}  after  ${after}\n${" ".repeat(device.length)}  side   ${side ?? "not built (needs system Chrome)"}${r.js && !r.js.ok ? `\n  JS failed in the page: ${r.js.error}` : ""}${r.navigated_to ? `\n  the page navigated to ${r.navigated_to}` : ""}`);
  } finally { b.stop(); }
}
if (mark) await marker(new URL(target.url).origin, rid, "end");
writeFileSync(file, JSON.stringify({ id, date: today(), label: String(label), screen: target.screen, url: target.url, run: rid, marked: mark,
  css: css ? { file: css.path, text: css.text } : null, js: js ? { file: js.path, text: js.text } : null,
  consent: "Consent banners were hidden in both shots with uselib's PREPARE (fixed or sticky elements mentioning cookies, consent or privacy choices, set to display:none). Nothing was clicked; every form submit was cancelled.",
  note: "A rendering of a proposed move on the live page, not a change to the product. Before and after are the first screen.", results }, null, 2) + "\n");
console.log(`wrote ${file}\nshots in ${dir}`);
