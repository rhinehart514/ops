#!/usr/bin/env node
// Receipts for step 2 (use it). Loads each core screen in the family's cold browser
// (lib/browser.mjs: a throwaway headless profile, Global Privacy Control on, never the
// owner's signed-in windows) at 1440x900 and on a phone. Saves the first screen and the
// full page, walks the keyboard with Tab, and records errors, horizontal overflow and
// layout shift. It judges nothing: the person who used the product writes the judgment.
//
// Usage: node look.mjs <id> [--origin=<url>] [--only=a,b] [--devices=desktop,phone] [--tabs=25] [--settle=2500]
//        node look.mjs <id> --url=<url> [--devices=desktop,phone] [--tabs=25] [--settle=2500]
//          one ad hoc page that isn't in use.core_screens; <id> names the run folder and must have a ledger.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { args, stop, runPath, today, marked, marker, runId, ledgerPath } from "../../../lib/ops.mjs";
import { openBrowser, DEVICES } from "../../../lib/browser.mjs";
import { useBlock, requireValues } from "./uselib.mjs";

const { id, flag, list } = args();
requireValues(flag, ["url", "origin", "devices", "settle", "tabs"]);
if (!id) stop("usage: look.mjs <id> [--origin=<url>] [--only=a,b] [--devices=desktop,phone] | look.mjs <id> --url=<url>");
const adhoc = flag("url") && flag("url") !== true ? String(flag("url")) : null;
if (adhoc && !existsSync(ledgerPath(id))) stop(`no ledger for ${id} at ${ledgerPath(id)}; look --url still needs one for the run folder. Start it with: node ledger.mjs ${id} --create --domain=<domain|none>`);
let adhocUrl = null;
if (adhoc) { try { adhocUrl = new URL(adhoc); } catch { stop(`not a URL: ${adhoc}`); } }
const U = useBlock(id);
const origin = adhocUrl ? adhocUrl.origin : flag("origin", U.serve?.origin);
if (!origin) stop("not configured: set use.serve.origin or pass --origin", 0);
const only = list("only");
// An ad hoc page is one screen named from its path ("adhoc-events-this-week"), with no focus_names.
const adhocId = adhocUrl ? `adhoc-${adhocUrl.pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40) || "root"}` : null;
const screens = adhocUrl ? [{ id: adhocId, path: adhocUrl.pathname + adhocUrl.search }] : (U.core_screens ?? []).filter((s) => !only || only.has(s.id));
if (!screens.length) stop("not configured: no use.core_screens in the ledger", 0);
const devices = String(flag("devices", "desktop,phone")).split(",").map((s) => s.trim()).filter((d) => DEVICES[d]);
const TABS = Number(flag("tabs", 25)), SETTLE = Number(flag("settle", 2500));
const local = (u) => /^(localhost|127\.|\[::1\])/.test(new URL(u).hostname);

const file = runPath(id, "use", "look");
const shots = file.replace(/\.json$/, "").replace("use-look-", "use-shots-");
mkdirSync(shots, { recursive: true });
const rid = runId("use-look");
if (!local(origin)) await marker(new URL(origin).origin, rid, "start");

const FACTS = `() => new Promise((done) => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const inFirst = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  const controls = [...document.querySelectorAll("a[href],button,input,select,textarea,[role=button],[role=link],[tabindex]:not([tabindex='-1'])")].filter(vis);
  let shift = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) shift += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {}
  setTimeout(() => done({
    title: document.title, h1: [...document.querySelectorAll("h1")].map((h) => h.innerText.trim()).slice(0, 3),
    controls_first_screen: controls.filter(inFirst).length, controls_total: controls.length,
    words: ((document.body && document.body.innerText) || "").split(/\\s+/).filter(Boolean).length,
    overflow_x: document.documentElement.scrollWidth > innerWidth + 1, page_height: document.documentElement.scrollHeight,
    layout_shift: Math.round(shift * 1000) / 1000, errors: (window.__opsErrors || []).slice(0, 20).map((e) => e.kind + ": " + e.text),
  }), 150);
})`;
const FOCUS = `() => {
  const el = document.activeElement; if (!el || el === document.body) return null;
  const cs = getComputedStyle(el);
  const name = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || el.getAttribute("placeholder") || el.tagName).trim().replace(/\\s+/g, " ").slice(0, 60);
  const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
  const weak = !ring && (/underline/.test(cs.textDecorationLine) ? "underline" : null);
  const r = el.getBoundingClientRect();
  return { name, tag: el.tagName.toLowerCase(), visible_focus: !!ring, weak_focus: weak, on_screen: r.bottom > 0 && r.top < innerHeight };
}`;

const results = [];
for (const device of devices) {
  let b;
  try { b = await openBrowser({ device }); } catch (e) { stop(`no browser: ${String(e.message ?? e).slice(0, 200)}`); }
  for (const s of screens) {
    let url = new URL(s.path ?? "/", origin).toString();
    if (!local(url)) url = marked(url);
    const t0 = Date.now();
    const nav = await b.goto(url, { settleMs: SETTLE });
    if (!nav.ok) {
      results.push({ screen: s.id, device, url, status: null, load_error: nav.error ?? "did not load" });
      process.stderr.write(`${s.id.padEnd(18)} ${device.padEnd(7)} did not load: ${String(nav.error ?? "").slice(0, 120)}\n`);
      continue;
    }
    const base = join(shots, `${s.id}-${device}`);
    await b.screenshot(`${base}-first.jpg`);
    await b.screenshot(`${base}-full.jpg`, { fullPage: true });
    const facts = (await b.eval(FACTS)) ?? { error: "could not read the page" };
    // Keyboard pass: from the top of the page, Tab and record where focus goes and whether it shows.
    await b.eval(`() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0, 0); return true; }`);
    const trail = [];
    for (let i = 0; i < TABS; i++) { await b.press("Tab"); trail.push(await b.eval(FOCUS)); }
    const re = s.focus_names ? new RegExp(s.focus_names, "i") : null;
    const reach = re ? trail.findIndex((t) => t && re.test(t.name)) : -1;
    const r = {
      screen: s.id, device, url, status: nav.status ?? null, seconds: Math.round((Date.now() - t0) / 100) / 10,
      ...facts,
      keyboard: {
        stops: trail.filter(Boolean).length,
        without_visible_focus: trail.filter((t) => t && !t.visible_focus).map((t) => t.name).slice(0, 10),
        first_action: s.focus_names ?? null, reached_first_action_at_tab: reach >= 0 ? reach + 1 : null,
        trail: trail.map((t) => (t ? `${t.name}${t.visible_focus ? "" : t.weak_focus ? ` (focus shown only as ${t.weak_focus})` : " (no ring or shadow: check by eye)"}` : "(body)")),
      },
      shots: { first: `${base}-first.jpg`, full: `${base}-full.jpg` },
    };
    results.push(r);
    process.stderr.write(`${s.id.padEnd(18)} ${device.padEnd(7)} ${r.status ?? "-"}  ${facts.controls_first_screen ?? "?"} controls on first screen, ${facts.words ?? "?"} words, shift ${facts.layout_shift ?? "?"}, ${(facts.errors ?? []).length} errors, first action at tab ${reach >= 0 ? reach + 1 : "never"}\n`);
  }
  b.stop();
}
if (!local(origin)) await marker(new URL(origin).origin, rid, "end");
writeFileSync(file, JSON.stringify({ id, date: today(), origin, ...(adhocUrl ? { adhoc_url: adhocUrl.toString() } : {}), engine: "lib/browser.mjs", note: "Receipts only. The judgment is written by the person who used the product.", results }, null, 2) + "\n");
console.log(`wrote ${file}\nshots in ${shots}`);
