#!/usr/bin/env node
// Step 5 (material): is the built screen made as well as the best peer doing the same job?
// Three modes, all read-only against public pages or a throwaway build.
//
//   spec   Measure what a page is made of: layout (fixed bars and rails, regions, where the primary
//          action sits, page length) and material (type ladder, spacing rhythm, radii, shadows, borders,
//          colour count, boxes and box nesting, hairlines, image share, words on the first screen)
//          for ours and each peer, and print where ours is off, in numbers.
//   crops  Shoot close-ups of the parts people actually look at (primary button, input, a row,
//          a heading block, an image, the nav) at 2x, for ours and each peer, same size.
//   blind  A reader with no context, put in the person's shoes (--job), gets one crop from ours and
//          one from a peer, unlabeled, order swapped every run. Three reads per part:
//          finish  which is the shipped product from a top team, and what gave the draft away;
//          value   what each part does for the person doing that job right now ("nothing" counts);
//          flavor  could the part be dropped into any other product unchanged (generic), or not.
//          On the whole screen, also as the person: easy (does my first move help), simple (how many
//          things compete for my first look), coherent (what contradicts itself or the job).
//          Parity = how often ours is taken for the shipped one. Pass needs parity, no part that
//          does nothing for the person, and no more than half our parts generic (never the screen).
//
// Runs in the family's cold browser (lib/browser.mjs). spec works on either engine; crops need
// system Chrome (2x region shots over DevTools) and, on the Playwright fallback, shoot only the
// whole first screen. blind uses the installed `claude` CLI. Nothing here contacts anyone.
//
// Usage:
//   node material.mjs <id> spec  --ours=<url> --peers=<url>[,<url>] [--device=desktop|phone]
//   node material.mjs <id> crops --ours=<url> --peers=<url>[,<url>] [--parts=screen,button,input,row,heading,image,nav,card] [--select=name:css,...]   (screen = the whole first screen)
//   node material.mjs <id> blind --screen=<id> --job="<who>, trying to <job>" --pairs=<ours.png>:<peer.png>[,...] [--runs=3] [--model=sonnet]
//   node material.mjs <id> blind --screen=<id> --job="<who>, trying to <job>" --crops=<use-crops-run.json> [--runs=3] [--focus=layout]   (screen pairs are judged on layout)
import { mkdtempSync, copyFileSync, rmSync, realpathSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, resolve, basename } from "node:path";
import { execFileSync } from "node:child_process";
import { args, stop, runPath, today, home, marked, ledgerPath } from "../../../lib/ops.mjs";
import { openBrowser, DEVICES } from "../../../lib/browser.mjs";
import { run, PREPARE, hiDpi, shootClip, useBlock, repoOf, verdicts, verdictLogText, blindCalibration, ledgerScreen, overall, requireValues } from "./uselib.mjs";

const { id, flag, positional } = args();
requireValues(flag, ["screen", "peers", "ours", "model", "runs", "device", "job", "bar", "crops", "pairs", "parts", "select", "settle", "ledger-screen"]);
const mode = positional[1];
if (!id || !["spec", "crops", "blind"].includes(mode)) stop("usage: material.mjs <id> spec|crops|blind … (see the header of this file)");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = (v) => String(v && v !== true ? v : "").split(",").map((s) => s.trim()).filter(Boolean);
const SETTLE = Number(flag("settle", 2500));
const local = (u) => /^(localhost|127\.|\[::1\])/.test(new URL(u).hostname);
const writeJson = (f, o) => { writeFileSync(f, JSON.stringify(o, null, 2) + "\n"); return f; };

// Load a page in a fresh cold browser, hide banners and dev overlays, hand the browser to fn.
// Our own public origin gets the family's ops-check marker so funnels can drop the load; peers don't.
// `arrival` runs before anything is hidden: the page as a first visit sees it, consent banner and all.
async function withPage(url, device, fn, { ours = false, arrival = null } = {}) {
  if (!DEVICES[device]) stop(`unknown device ${device} (desktop or phone)`);
  const b = await openBrowser({ device });
  try {
    const nav = await b.goto(ours && !local(url) ? marked(url) : url, { settleMs: SETTLE });
    if (!nav.ok) throw new Error(`did not load: ${nav.error ?? "no response"}`);
    if (arrival) await arrival(b);
    await b.eval(PREPARE);
    return await fn(b);
  } finally { b.stop(); }
}

// ---------- spec: what the page is made of ----------
const SPEC = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05; };
  const all = [...document.querySelectorAll("body *")].filter(vis);
  const first = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  const bump = (m, k, n = 1) => { if (k == null || k === "") return; m[k] = (m[k] || 0) + n; };
  const top = (m, n = 8) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n);
  const px = (v) => Math.round(parseFloat(v) * 10) / 10;
  // Normalise any CSS colour (oklch, lab, color(), rgb) through a 1px canvas.
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  const rgb = (c) => {
    if (!c || c === "transparent") return null;
    if (cache.has(c)) return cache.get(c);
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a8] = cx.getImageData(0, 0, 1, 1).data; const a = a8 / 255;
    const v = a < 0.05 ? null : { r, g, b, a: Math.round(a * 100) / 100 };
    cache.set(c, v); return v;
  };
  const sat = (c) => { const x = rgb(c); if (!x) return 0; const mx = Math.max(x.r, x.g, x.b), mn = Math.min(x.r, x.g, x.b); return mx === 0 ? 0 : (mx - mn) / mx; };
  const hex = (c) => { const x = rgb(c); return x ? "#" + [x.r, x.g, x.b].map((v) => v.toString(16).padStart(2, "0")).join("") + (x.a < 1 ? `/${Math.round(x.a * 100)}` : "") : null; };

  const type = {}, families = {}, sizes = {}, weights = {}, textColors = {}, bgColors = {}, radii = {}, shadows = {}, gaps = {}, pads = {};
  const accents = {}; let boxes = 0, maxNest = 0, hairlines = 0, firstWords = 0, imgArea = 0, controlH = {}, icons = {};
  const isBox = (el, cs) => {
    const bordered = ["Top", "Right", "Bottom", "Left"].filter((s) => parseFloat(cs[`border${s}Width`]) > 0 && rgb(cs[`border${s}Color`])).length >= 3;
    const filled = rgb(cs.backgroundColor) && hex(cs.backgroundColor) !== hex(getComputedStyle(el.parentElement || document.body).backgroundColor);
    const shadowed = cs.boxShadow && cs.boxShadow !== "none";
    const r = el.getBoundingClientRect();
    return (bordered || shadowed || (filled && parseFloat(cs.borderRadius) > 0)) && r.width > 120 && r.height > 48;
  };
  for (const el of all) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
    if (own.length) {
      const chars = own.length;
      const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
      bump(families, fam, chars); bump(sizes, px(cs.fontSize), chars); bump(weights, cs.fontWeight, chars); bump(textColors, hex(cs.color), chars);
      const lh = cs.lineHeight === "normal" ? "normal" : Math.round((parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)) * 100) / 100;
      const ls = cs.letterSpacing === "normal" ? "0" : `${Math.round((parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize)) * 1000) / 1000}em`;
      bump(type, `${fam} ${px(cs.fontSize)}/${lh} w${cs.fontWeight} ls${ls}${cs.textTransform === "uppercase" ? " UPPER" : ""}`, chars);
      if (first(el)) firstWords += own.split(" ").length;
      if (sat(cs.color) > 0.35) bump(accents, hex(cs.color), chars);
    }
    if (rgb(cs.backgroundColor)) { bump(bgColors, hex(cs.backgroundColor), Math.round((r.width * r.height) / 1000)); if (sat(cs.backgroundColor) > 0.35) bump(accents, hex(cs.backgroundColor), 1); }
    if (parseFloat(cs.borderRadius) > 0 && r.width > 16) bump(radii, cs.borderRadius.split(" ")[0]);
    if (cs.boxShadow && cs.boxShadow !== "none") bump(shadows, cs.boxShadow.slice(0, 90));
    if (cs.display.includes("flex") || cs.display.includes("grid")) { if (cs.rowGap !== "normal" && parseFloat(cs.rowGap) > 0) bump(gaps, px(cs.rowGap)); if (cs.columnGap !== "normal" && parseFloat(cs.columnGap) > 0) bump(gaps, px(cs.columnGap)); }
    for (const s of ["paddingTop", "paddingLeft"]) if (parseFloat(cs[s]) > 0) bump(pads, px(cs[s]));
    if (isBox(el, cs)) {
      boxes++;
      let d = 1, p = el.parentElement; while (p && p !== document.body) { if (isBox(p, getComputedStyle(p))) d++; p = p.parentElement; }
      maxNest = Math.max(maxNest, d);
    }
    // A hairline: a 1px rule that spans most of its container, or an <hr>.
    const thinTop = parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderTopWidth) <= 1 && parseFloat(cs.borderLeftWidth) === 0;
    const thinBot = parseFloat(cs.borderBottomWidth) > 0 && parseFloat(cs.borderBottomWidth) <= 1 && parseFloat(cs.borderLeftWidth) === 0;
    if (el.tagName === "HR" || ((thinTop || thinBot) && r.width > 200)) hairlines++;
    if ((el.tagName === "IMG" || el.tagName === "VIDEO" || el.tagName === "CANVAS" || (cs.backgroundImage && cs.backgroundImage.startsWith("url("))) && first(el)) {
      const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)), h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      imgArea += w * h;
    }
    if (el.matches("button,a[role=button],[role=button],input:not([type=checkbox]):not([type=radio]),select") && r.height < 120) bump(controlH, Math.round(r.height));
    if (el.tagName === "svg" && r.width <= 48) bump(icons, Math.round(r.width));
  }
  // Composition on the first screen: the text measure, how many columns the blocks fall into,
  // and how big the biggest type is (the headline's ambition).
  let tl = Infinity, tr = 0, bigType = 0;
  for (const el of all) {
    if (!first(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2);
    if (!own) continue;
    const r = el.getBoundingClientRect(); tl = Math.min(tl, r.left); tr = Math.max(tr, r.right);
    bigType = Math.max(bigType, parseFloat(getComputedStyle(el).fontSize));
  }
  const blocks = all.filter((el) => { const r = el.getBoundingClientRect(); return first(el) && r.width > innerWidth * 0.15 && r.width < innerWidth * 0.7 && r.height > 80; });
  const outer = blocks.filter((el) => !blocks.some((o) => o !== el && o.contains(el)));
  // Columns: distinct left edges only among blocks that cross the same horizontal line (a band), the
  // most in any band on the first screen. Stacked blocks with different insets don't count as columns,
  // and a full-height rail beside two stacked blocks counts as two columns, not three.
  const boxesOf = outer.map((el) => el.getBoundingClientRect());
  let columns = 0;
  for (let y = 0; y < innerHeight; y += 12) columns = Math.max(columns, new Set(boxesOf.filter((r) => r.top <= y && r.bottom > y).map((r) => Math.round(r.left / 24))).size);
  // Layout: the fixed or sticky regions (bars, rails, panels), where the primary action sits,
  // the top-level regions of the first screen as x% and width%, and how long the page runs.
  const fixed = all.filter((el) => { const p = getComputedStyle(el).position; if (p !== "fixed" && p !== "sticky") return false; const r = el.getBoundingClientRect(); return r.width * r.height > innerWidth * 40; })
    .filter((el, i, a) => !a.some((o) => o !== el && o.contains(el)))
    .map((el) => { const r = el.getBoundingClientRect(); const side = r.width > innerWidth * 0.8 ? (r.top < innerHeight / 2 ? "top bar" : "bottom bar") : r.left < innerWidth * 0.3 ? "left rail" : "right panel"; return side; });
  // Any link or button can be the primary action (many sites style a plain <a>). Prefer ones outside the chrome.
  const cands = all.filter((el) => el.matches("a[href],button,[role=button]") && first(el) && !el.closest("[role=dialog],[class*=cookie i],[class*=consent i]"));
  const outside = cands.filter((el) => !el.closest("nav,header,aside,[role=navigation],[role=banner]"));
  const pickSolid = (list) => list
    .map((el) => ({ el, r: el.getBoundingClientRect(), bg: rgb(getComputedStyle(el).backgroundColor) }))
    // A primary action stands out from the page: its fill differs clearly from the page's, and it has a short, one-line label.
    .filter((x) => { if (!x.bg) return false; const pg = rgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255 };
      const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; const t = (x.el.innerText || "").trim();
      return Math.abs(lum(x.bg) - lum(pg)) > 60 && t.length > 1 && t.length < 32 && !t.includes("\n") && x.r.height >= 28 && x.r.height <= 72; })
    .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0];
  void pickSolid; void outside; // the old single pick, kept for reference; primary_action now aliases the list below
  // Every filled or saturated control on the first screen, biggest first, each with where it sits
  // (main, nav, header, footer, aside, dialog). Which one is the primary action is a judgement for the
  // reader: a footer email button can be the biggest fill on a short page.
  const pgBg = rgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255 };
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const whereOf = (el) => el.closest("[role=dialog],[aria-modal=true]") ? "dialog" : el.closest("footer,[role=contentinfo]") ? "footer" : el.closest("nav,[role=navigation]") ? "nav"
    : el.closest("header,[role=banner]") ? "header" : el.closest("aside,[role=complementary]") ? "aside" : "main";
  const prominent = cands.map((el) => ({ el, r: el.getBoundingClientRect(), cs: getComputedStyle(el) }))
    .filter((x) => x.r.height >= 20 && x.r.height <= 120 && x.r.width >= 24)
    .map((x) => { const bg = rgb(x.cs.backgroundColor); const filled = !!bg && bg.a > 0.5 && Math.abs(lum(bg) - lum(pgBg)) > 60; const saturated = sat(x.cs.backgroundColor) > 0.35 && !!bg && bg.a > 0.5; return { ...x, bg, filled, saturated }; })
    .filter((x) => x.filled || x.saturated)
    .filter((x, i, a) => !a.some((o, j) => j !== i && o.el.contains(x.el) && o.el !== x.el))
    .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)
    .slice(0, 12)
    .map((x) => ({ label: (x.el.innerText || x.el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40), where: whereOf(x.el), fill: hex(x.cs.backgroundColor), filled: x.filled, saturated: x.saturated,
      area_px: Math.round(x.r.width * x.r.height), x_pct: Math.round(((x.r.left + x.r.width / 2) / innerWidth) * 100), y_pct: Math.round(((x.r.top + x.r.height / 2) / innerHeight) * 100) }));
  // primary_action (deprecated): the biggest filled control in the main region, else the biggest anywhere.
  // A footer's sign-up button can be the biggest on the page; old readers of this key mean the main one.
  const pick = prominent.find((c) => c.where === "main") ?? prominent[0];
  const primary = pick ? { label: pick.label, x_pct: pick.x_pct, y_pct: pick.y_pct, where: pick.where, deprecated: "biggest filled control in main (else anywhere); read prominent_filled_controls and its `where`" } : null;
  const regionEls = all.filter((el) => { const r = el.getBoundingClientRect(); return first(el) && r.width > innerWidth * 0.12 && r.height > innerHeight * 0.25; })
    .filter((el, i, a) => { const r = el.getBoundingClientRect(); return !a.some((o) => o !== el && o.contains(el) && o.getBoundingClientRect().width < innerWidth * 0.98); });
  const regionBoxes = regionEls.map((el) => { const r = el.getBoundingClientRect(); return { x_pct: Math.round((r.left / innerWidth) * 100), y_pct: Math.round((r.top / innerHeight) * 100), w_pct: Math.round((r.width / innerWidth) * 100), h_pct: Math.round((r.height / innerHeight) * 100) }; })
    .filter((v, i, a) => a.findIndex((o) => o.x_pct === v.x_pct && o.y_pct === v.y_pct && o.w_pct === v.w_pct && o.h_pct === v.h_pct) === i).slice(0, 12);
  // regions_first_screen (deprecated): x%+width% strings only. Read regions_first_screen_boxes (x, y, width, height).
  const regions = regionBoxes.map((b) => `${b.x_pct}%+${b.w_pct}%`).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8);
  const count = (m) => Object.keys(m).length;
  return {
    fixed_regions: fixed, primary_action: primary, prominent_filled_controls: prominent, regions_first_screen: regions, regions_first_screen_boxes: regionBoxes,
    page_screens: Math.round((document.documentElement.scrollHeight / innerHeight) * 10) / 10,
    text_span_first_screen: tr > 0 ? Math.round(tr - tl) : null, columns_first_screen: columns, largest_type_px: Math.round(bigType),
    url: location.href, title: document.title,
    type_ladder: top(type, 10), families: top(families, 4), font_sizes: count(sizes), font_sizes_top: top(sizes, 8), weights: top(weights, 5),
    text_colors: count(textColors), text_colors_top: top(textColors, 6), surfaces: count(bgColors), surfaces_top: top(bgColors, 6),
    accents: top(accents, 5), radii: top(radii, 6), radius_values: count(radii), shadows: top(shadows, 4), shadow_values: count(shadows),
    gap_values: count(gaps), gaps_top: top(gaps, 8), padding_values: count(pads), paddings_top: top(pads, 8),
    boxes, box_nesting: maxNest, hairlines, words_first_screen: firstWords,
    image_share_first_screen: Math.round((Math.min(imgArea, innerWidth * innerHeight) / (innerWidth * innerHeight)) * 100),
    control_heights: top(controlH, 5), icon_sizes: top(icons, 4),
  };
};

// Where ours differs from the peers, in plain words with numbers: differences, never which way is better.
function compare(ours, peers) {
  const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const notes = [];
  const say = (key, what) => {
    const p = med(peers.map((x) => x[key])), o = ours[key];
    if (p == null || o == null) return;
    if ((o > p * 1.35 && o - p >= 2) || (o < p * 0.65 && p - o >= 2)) notes.push(`${what}: ours ${o}, peers ${p}`);
  };
  say("font_sizes", "Distinct font sizes");
  say("text_colors", "Distinct text colours");
  say("surfaces", "Distinct surface colours");
  say("radius_values", "Distinct corner radii");
  say("shadow_values", "Distinct shadows");
  say("gap_values", "Distinct gaps");
  say("padding_values", "Distinct paddings");
  say("boxes", "Boxed containers (border, shadow or filled card)");
  say("box_nesting", "Deepest box inside a box");
  say("hairlines", "Hairline rules");
  say("words_first_screen", "Words on the first screen");
  say("image_share_first_screen", "Share of the first screen that's imagery, %");
  say("largest_type_px", "Biggest type on the first screen, px");
  say("columns_first_screen", "Columns side by side on the first screen");
  say("page_screens", "Page length, in screens");
  const fx = (x) => (x.fixed_regions ?? []).length;
  const pfx = Math.max(...peers.map(fx));
  if (fx(ours) !== pfx) notes.push(`Fixed or sticky regions: ours ${fx(ours)}${fx(ours) ? ` (${ours.fixed_regions.join(", ")})` : ""}, peers at most ${pfx}`);
  const pc = (x) => (x.prominent_filled_controls ?? []).filter((c) => c.where === "main");
  const desc = (x) => pc(x).slice(0, 2).map((c) => `"${c.label}"`).join(", ");
  if (!!pc(ours).length !== peers.some((p) => pc(p).length)) notes.push(`Filled controls in the main area of the first screen: ours ${pc(ours).length ? desc(ours) : "none"}; peers ${peers.map((p) => (pc(p).length ? desc(p) : "none")).join(" / ")}`);
  const ac = (x) => x.accents?.length ?? 0;
  if (ac(ours) !== Math.max(...peers.map(ac))) notes.push(`Saturated colours in use: ours ${ac(ours)}${ac(ours) ? ` (${ours.accents.map((a) => a[0]).join(", ")})` : ""}, peers at most ${Math.max(...peers.map(ac))}`);
  const up = (x) => (x.type_ladder ?? []).some(([k]) => / UPPER/.test(k));
  if (up(ours) !== peers.some(up)) notes.push(up(ours) ? "Ours sets text in uppercase; no peer does" : "A peer sets text in uppercase; ours doesn't");
  return notes;
}

// The measurements in one block, for a run with no peers (and as the first lines of any run).
function summary(s) {
  const c = (s.prominent_filled_controls ?? []).slice(0, 4).map((x) => `"${x.label}" (${x.where}, ${x.area_px}px²)`).join(", ") || "none";
  return [`type: ${s.font_sizes} sizes, ${s.text_colors} text colours, biggest ${s.largest_type_px}px; families ${s.families.map((f) => f[0]).join(", ")}`,
    `surfaces ${s.surfaces}, radii ${s.radius_values}, shadows ${s.shadow_values}, gaps ${s.gap_values}, paddings ${s.padding_values}`,
    `boxes ${s.boxes} (nest ${s.box_nesting}), hairlines ${s.hairlines}`,
    `first screen: ${s.words_first_screen} words, ${s.image_share_first_screen}% imagery, ${s.columns_first_screen} columns side by side; page ${s.page_screens} screens`,
    `fixed regions: ${s.fixed_regions.join(", ") || "none"}`,
    `regions (x,y,w,h %): ${(s.regions_first_screen_boxes ?? []).map((b) => `${b.x_pct},${b.y_pct},${b.w_pct},${b.h_pct}`).join("  ") || "none"}`,
    `filled controls, biggest first: ${c}`];
}

if (mode === "spec") {
  const ours = flag("ours"), peers = list(flag("peers")), device = String(flag("device", "desktop"));
  if (!ours || ours === true) stop("spec needs --ours=<url> [--peers=<url>[,<url>]]");
  const specs = [];
  for (const [who, url] of [["ours", ours], ...peers.map((u) => ["peer", u])]) {
    const s = await withPage(url, device, (b) => b.eval(SPEC.toString()).then((v) => v ?? { url, error: "could not read the page" }), { ours: who === "ours" }).catch((e) => ({ url, error: String(e.message).slice(0, 200) }));
    specs.push({ who, ...s });
    process.stderr.write(`${who.padEnd(5)} ${url}  ${s.error ?? `${s.font_sizes} sizes, ${s.text_colors} text colours, ${s.boxes} boxes (nest ${s.box_nesting}), ${s.hairlines} hairlines, ${s.words_first_screen} words up top, ${s.image_share_first_screen}% imagery`}\n`);
  }
  const o = specs[0], ps = specs.slice(1).filter((s) => !s.error);
  const notes = o.error || !ps.length ? [] : compare(o, ps);
  const compared = !o.error && ps.length > 0;
  const status = o.error ? "incomplete" : peers.length && !ps.length ? "incomplete" : compared ? "pass" : "n/a";
  const why = o.error ? `ours didn't load: ${o.error}` : !peers.length ? "no peers given: nothing compared" : !ps.length ? "no peer loaded: nothing compared" : null;
  const f = writeJson(runPath(id, "use", "spec"), { id, date: today(), device, status, compared, peers_given: peers.length, peers_loaded: ps.length, reason: why,
    note: "Measurements, not a score. Each note is a difference, not a verdict: a place to look, then decide with the crops beside each other. status says whether the measuring and comparing ran (pass), had nothing to compare (n/a) or couldn't run (incomplete).", notes, specs });
  if (!o.error) console.log(`Ours (${o.url}):\n  ${summary(o).join("\n  ")}`);
  if (why) console.log(why);
  else console.log(notes.length ? `Where ours differs from the peers (differences, not verdicts):\n  - ${notes.join("\n  - ")}` : "No measured difference from the peers. Material still has to pass the blind read.");
  console.log(`wrote ${f}`);
}

// ---------- crops: the parts people look at, close up ----------
// Each part: the first visible element matching, biggest-first where it matters.
const PICK = ([parts, custom]) => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 8 && r.height > 8 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  const tag = (el, name) => { el.setAttribute("data-use-crop", name); return name; };
  const q = (s) => [...document.querySelectorAll(s)].filter(vis);
  const solid = (el) => { const c = getComputedStyle(el).backgroundColor; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return false; const v = m[1].split(/[ ,/]+/).map(Number); return (v[3] ?? 1) > 0.5 && !(v[0] > 240 && v[1] > 240 && v[2] > 240); };
  const found = {};
  const pickers = {
    // The primary action: outside nav, header and sidebars when one exists, filled first, then biggest.
    button: () => { const c = q("button,a[role=button],[role=button],a[class*=button],a[class*=btn]").filter((e) => e.getBoundingClientRect().top < innerHeight * 1.5);
      const chrome = "nav,header,aside,[role=navigation],[role=banner],[role=complementary],[role=dialog],[aria-modal=true],[class*=cookie i],[id*=cookie i],[class*=consent i],[id*=consent i]";
      const body = c.filter((e) => !e.closest(chrome) && !/^(accept|decline|reject|got it|ok|allow|deny|close|dismiss)\b/i.test((e.innerText || "").trim()) && getComputedStyle(e.closest("*:not(body)") || e).position !== "fixed");
      return (body.length ? body : c).sort((a, b) => (solid(b) - solid(a)) || (area(b) - area(a)))[0]; },
    input: () => q("input[type=text],input[type=email],input[type=search],input:not([type]),textarea,[role=searchbox],[role=combobox]")[0],
    row: () => { const lists = q("ul,ol,table,[role=list],[role=grid],[role=table]").filter((l) => l.children.length >= 3); for (const l of lists) { const kid = [...l.querySelectorAll(":scope > li, :scope > *, tbody > tr")].filter(vis).find((k) => k.getBoundingClientRect().height > 28 && k.getBoundingClientRect().width > 240); if (kid) return kid; } return null; },
    heading: () => { const h = q("h1")[0] || q("h2")[0]; if (!h) return null; let p = h.parentElement; while (p && p.getBoundingClientRect().height < h.getBoundingClientRect().height * 2.2 && p !== document.body) p = p.parentElement; return p && p.getBoundingClientRect().height < innerHeight ? p : h; },
    image: () => q("img,video,canvas,picture").filter((e) => area(e) > 20000).sort((a, b) => area(b) - area(a))[0],
    nav: () => q("header,nav,[role=banner],[role=navigation]").filter((e) => e.getBoundingClientRect().top < 120).sort((a, b) => area(b) - area(a))[0],
    card: () => q("article,[class*=card],li").filter((e) => { const r = e.getBoundingClientRect(); return r.width > 200 && r.height > 120 && r.height < 600; })[0],
  };
  for (const p of parts) { const el = pickers[p]?.(); if (el) found[p] = tag(el, p); }
  for (const [name, sel] of custom) { const el = q(sel)[0]; if (el) found[name] = tag(el, name); }
  return found;
};

if (mode === "crops") {
  const ours = flag("ours"), peers = list(flag("peers")), device = String(flag("device", "desktop"));
  const parts = list(flag("parts", "screen,button,input,row,heading,image,nav"));
  const custom = list(flag("select")).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; });
  if (!ours || !peers.length) stop("crops needs --ours=<url> --peers=<url>[,<url>]");
  const file = runPath(id, "use", "crops");
  const dir = file.replace(/\.json$/, ""); mkdirSync(dir, { recursive: true });
  const sites = [["ours", ours], ...peers.map((u, i) => [`peer${i + 1}`, u])];
  const shots = {};
  for (const [who, url] of sites) {
    shots[who] = { url, parts: {} };
    // Ours only: one arrival shot as a first visit sees it, consent banner visible. Never used in the pairs.
    const arrival = who === "ours" ? async (b) => { const out = join(dir, "arrival-ours-with-banner.jpg"); if (await b.screenshot(out) && existsSync(out)) { shots[who].arrival_with_banner = out; shots[who].arrival_note = "first screen as a first visit sees it, consent banner visible (the comparison shots hide it); not used in the blind pairs"; } } : null;
    await withPage(url, device, async (b) => {
      const sharp = await hiDpi(b, device, 2);
      const d = DEVICES[device];
      // "screen" is the whole first screen, for judging layout and composition, not a part.
      if (parts.includes("screen")) {
        await b.eval(`() => { window.scrollTo(0, 0); return true; }`); await sleep(300);
        const out = join(dir, `screen-${who}.${sharp ? "png" : "jpg"}`);
        const ok = sharp ? await shootClip(b, out, { x: 0, y: 0, width: d.width, height: d.height }) : await b.screenshot(out);
        if (ok && existsSync(out)) shots[who].parts.screen = out;
      }
      if (!sharp) { shots[who].note = "part crops need system Chrome (set OPS_CHROME); only the whole screen was shot"; return; }
      const found = (await b.eval(`() => (${PICK.toString()})(${JSON.stringify([parts.filter((p) => p !== "screen"), custom])})`)) ?? {};
      for (const name of Object.keys(found)) {
        // Scroll the part into view, then measure it in document pixels.
        const box = await b.eval(`() => { const el = document.querySelector('[data-use-crop="${name}"]'); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height, sx: scrollX, sy: scrollY }; }`);
        await sleep(300);
        if (!box) continue;
        // Pad the crop so the part's edges and its spacing to neighbours show.
        const pad = 24;
        const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
        const clip = { x, y, width: Math.min(d.width - (x - box.sx), box.width + pad * 2), height: Math.min(d.height - (y - box.sy), box.height + pad * 2) };
        const out = join(dir, `${name}-${who}.png`);
        if (await shootClip(b, out, clip)) shots[who].parts[name] = out;
      }
    }, { ours: who === "ours", arrival }).catch((e) => { shots[who].error = String(e.message).slice(0, 200); });
    process.stderr.write(`${who.padEnd(6)} ${url}  ${Object.keys(shots[who].parts).join(", ") || shots[who].error || "nothing found"}${shots[who].note ? ` (${shots[who].note})` : ""}\n`);
  }
  // Pairs for the blind read: each part ours has, against each peer that has it too.
  const pairs = [];
  for (const [name, o] of Object.entries(shots.ours?.parts ?? {})) for (const [who, s] of Object.entries(shots)) if (who !== "ours" && s.parts[name]) pairs.push({ part: name, ours: o, peer: s.parts[name], peer_url: s.url });
  writeJson(file, { id, date: today(), device, note: "Open every crop before a blind read: a picker can grab the wrong element. Replace a bad one with --select=name:css.", shots, pairs });
  console.log(`${pairs.length} pairs ready for the blind read\nwrote ${file}\ncrops in ${dir}${shots.ours?.arrival_with_banner ? `\narrival shot, banner visible: ${shots.ours.arrival_with_banner}` : ""}`);
}

// ---------- blind: which is the shipped product? ----------
if (mode === "blind") {
  const screen = flag("screen");
  const runs = Number(flag("runs", 3)), model = String(flag("model", "sonnet"));
  let pairs = list(flag("pairs")).map((x) => { const [o, p] = x.split(":"); return { part: basename(o).replace(extname(o), "").replace(/-ours$/, ""), ours: resolve(home(o)), peer: resolve(home(p)) }; });
  if (flag("crops")) { const c = resolve(home(flag("crops"))); if (!existsSync(c)) stop(`no file at ${c}`); pairs = JSON.parse(readFileSync(c, "utf8")).pairs ?? []; }
  const job = flag("job");
  if (!job || job === true) stop('blind needs --job="<who>, trying to <job>" (for example --job="someone opening this on Thursday to find something worth doing in their city this week"): every part is judged by what it does for that person.');
  if (!screen || !pairs.length) stop("blind needs --screen=<id> and --pairs=ours.png:peer.png[,…] or --crops=<use-crops-run.json>");
  for (const p of pairs) for (const f of [p.ours, p.peer]) if (!existsSync(f)) stop(`no file at ${f}`);
  try { execFileSync("claude", ["--version"], { stdio: "ignore", timeout: 20000 }); } catch { stop("not configured: the claude CLI isn't installed or signed in; the blind read uses it", 0); }
  const SYSTEM = "You are a senior product designer judging craft, reading as the person the product is for. You know nothing about either product beyond the images. Look only at the image files in the current folder. Be concrete and brief.";
  const fence = (t) => { try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return null; } };
  // The ledger screen this run belongs to (--ledger-screen, else the --screen id or its prefix), for lead_capability,
  // and the gate's calibration from earlier blind runs and the owner's material accepts. Both need the ledger.
  const U = existsSync(ledgerPath(id)) ? useBlock(id) : null;
  const ls = U ? (flag("ledger-screen") ? (U.core_screens ?? []).find((x) => x.id === flag("ledger-screen")) ?? null : ledgerScreen(U, screen)) : null;
  const lead = ls?.lead_capability ?? null;
  const calibration = U ? blindCalibration(id, U, verdicts(verdictLogText(repoOf(id, U), id))) : { gate: "unknown", meaning: "no ledger: the gate's calibration can't be read" };
  // One reader call in a fresh folder holding only `files`; a read outside the folder fails the call.
  async function isolated(files, prompt, system, m = model, tools = true) {
    const cwd = mkdtempSync(join(tmpdir(), "use-blind-c-"));
    for (const [src, name] of files) copyFileSync(src, join(cwd, name));
    const r = await run("claude", ["-p", prompt, "--model", m, "--tools", tools ? "Read" : "", ...(tools ? ["--allowedTools", "Read"] : []), "--strict-mcp-config", "--setting-sources", "",
      "--disable-slash-commands", "--no-session-persistence", "--system-prompt", system, "--output-format", "stream-json", "--verbose"], { cwd, timeout: 240000 });
    const reads = []; let answer = "";
    for (const line of r.out.split("\n")) {
      let e; try { e = JSON.parse(line); } catch { continue; }
      if (e.type === "assistant") for (const c of e.message.content) if (c.type === "tool_use") reads.push(String(c.input?.file_path ?? ""));
      if (e.type === "result") answer = e.result ?? "";
    }
    const real = realpathSync(cwd);
    const broken = reads.some((x) => x.includes("/") && !x.startsWith(cwd) && !x.startsWith(real));
    rmSync(cwd, { recursive: true, force: true });
    return { broken, ans: broken ? null : fence(answer), raw: answer.slice(0, 300) };
  }
  const COMP_SYSTEM = "You are a person seeing two products' screens for the first time. You know nothing about either beyond the images. Look only at the image files in the current folder. Answer plainly and briefly.";
  // Composition, read apart from finish: no shipped-or-draft framing, just what the person sees and in what order.
  async function composition(a, b, swap) {
    const fa = `a${extname(a)}`, fb = `b${extname(b)}`;
    const prompt = `Two whole first screens from two different products are in this folder: ${fa} and ${fb}. Open both. Read each on its own as this person: ${job}.
For each screen: what did you notice first, second and third; what do you think its main capability is (the main thing it lets you do); what other ways to do the same job do you see on it; and how do its regions relate (what leads, what supports it, what stands apart).
Answer with only JSON: {"a": {"noticed": ["<first>", "<second>", "<third>"], "main_capability": "<one sentence>", "other_ways": ["<way>", "..."], "regions": "<one or two sentences>"}, "b": {…same keys}}`;
    const r = await isolated([[a, fa], [b, fb]], prompt, COMP_SYSTEM);
    const ours = r.ans ? r.ans[swap ? "b" : "a"] ?? null : null, peer = r.ans ? r.ans[swap ? "a" : "b"] ?? null : null;
    let match = "incomplete", why = lead ? null : "incomplete: no lead_capability written";
    if (lead && ours?.main_capability) {
      const j = await isolated([], `A builder meant a screen's main capability to be: "${lead}". A first-time reader, shown only a screenshot, said its main capability is: "${ours.main_capability}". Judge meaning, not wording. "yes" when they are the same capability, "partial" when the reader names part of it or names it second to something else, "no" otherwise. Reply with only JSON: {"match": "yes" | "partial" | "no", "why": "<one sentence>"}`,
        "You are a strict, literal grader. Reply with JSON only.", "haiku", false);
      match = ["yes", "partial", "no"].includes(j.ans?.match) ? j.ans.match : "incomplete"; why = j.ans?.why ?? "judge gave no JSON";
    } else if (lead) why = r.broken ? "reader read outside its folder" : "no composition answer";
    return { isolation_broken: r.broken, ours, peer, lead_match: match, lead_why: why, raw: r.ans ? undefined : r.raw };
  }
  const results = [];
  let k = 0;
  for (const pair of pairs) for (let i = 0; i < runs; i++, k++) {
    const cwd = mkdtempSync(join(tmpdir(), "use-blind-"));
    const swap = k % 2 === 1;
    const [a, b] = swap ? [pair.peer, pair.ours] : [pair.ours, pair.peer];
    copyFileSync(a, join(cwd, `a${extname(a)}`)); copyFileSync(b, join(cwd, `b${extname(b)}`));
    const layout = flag("focus") === "layout" || pair.part === "screen";
    const what = layout ? "Two screenshots of whole first screens" : "Two close-up crops of interface parts";
    const judge = layout
      ? "Judge only the layout and composition: what's biggest and whether it should be, how the screen splits into regions, what's fixed and what scrolls, where the eye lands first, where the primary action sits, how space groups things, how much is on screen, and what's left out. Ignore component detail, brand and content. Then name what gives the draft's layout away, as specific changes someone could make (for example \"three regions compete and none leads\", \"the primary action is below the fold\", \"the sidebar takes a quarter of the screen for six links\", \"everything is the same weight\")."
      : "Judge only how it is made: type, spacing, alignment, proportion, edges, colour, imagery, detail. Ignore which brand or content you prefer. Then name what gives the draft away, as specific visual details someone could fix (for example \"label sits 2px low against the icon\", \"three different greys\", \"the card's shadow is heavy for its size\").";
    const prompt = `${what} are in this folder: a${extname(a)} and b${extname(b)}. They do a similar job in two different products. One comes from a shipped product made by one of the best design teams working today. The other is a draft. Open both. Which is the shipped one? ${judge}
Then read each image as this person: ${job}. For each, say in one line what it does for you right now, in your words, or "nothing" if it doesn't help you do that (decoration, repetition and chrome count as nothing). And say whether it is generic: could it be dropped into any other product unchanged, with nothing about it that comes from this product, its subject or its place? Name what gives it flavour, or what's missing.
${layout ? `Then, still as this person, look at each whole screen for five seconds. Easy: what would you do first, and does that move get you closer to what you came for? Simple: how many things compete for your first look? Coherent: name anything that contradicts itself or the job: a thing called two names, a control for a different task, a count that says there's nothing, two parts saying the same thing, styles that don't belong together.
` : ""}Answer with only JSON: {"shipped": "a" | "b", "confidence": "low" | "medium" | "high", "tells": ["<detail>", "..."], "shipped_does": "<one sentence: what the shipped one does that the draft doesn't>", "a": {"does_for_me": "<line or nothing>", "generic": true | false, "flavour": "<what makes it this product's, or what's missing>"${layout ? `, "first_move": "<what I'd do first>", "first_move_helps": true | false, "competing": <number>, "contradictions": ["<thing>", "..."]` : ""}}, "b": {…same keys}}`;
    const r = await run("claude", ["-p", prompt, "--model", model, "--tools", "Read", "--allowedTools", "Read", "--strict-mcp-config", "--setting-sources", "",
      "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM, "--output-format", "stream-json", "--verbose"], { cwd, timeout: 240000 });
    const reads = []; let answer = "";
    for (const line of r.out.split("\n")) {
      let e; try { e = JSON.parse(line); } catch { continue; }
      if (e.type === "assistant") for (const c of e.message.content) if (c.type === "tool_use") reads.push(String(c.input?.file_path ?? ""));
      if (e.type === "result") answer = e.result ?? "";
    }
    const real = realpathSync(cwd);
    const broken = reads.some((p) => p.includes("/") && !p.startsWith(cwd) && !p.startsWith(real));
    rmSync(cwd, { recursive: true, force: true });
    const ans = broken ? null : fence(answer);
    const shippedIsOurs = ans?.shipped ? ((ans.shipped === "a") !== swap) : null;
    const comp = layout ? await composition(a, b, swap) : null;
    results.push({ part: pair.part, peer_url: pair.peer_url ?? null, run: i + 1, swapped: swap, isolation_broken: broken, ours_taken_as_shipped: shippedIsOurs,
      confidence: ans?.confidence ?? null, tells_against_ours: shippedIsOurs === false ? ans.tells ?? [] : [], tells_against_peer: shippedIsOurs === true ? ans.tells ?? [] : [],
      shipped_does: ans?.shipped_does ?? null, raw: ans ? undefined : answer.slice(0, 300),
      ours_read: ans ? ans[swap ? "b" : "a"] ?? null : null, peer_read: ans ? ans[swap ? "a" : "b"] ?? null : null, layout, composition: comp });
    process.stderr.write(`${pair.part.padEnd(10)} run ${i + 1}: ${shippedIsOurs == null ? "no answer" : shippedIsOurs ? "ours taken as shipped" : "peer taken as shipped"}${ans?.confidence ? ` (${ans.confidence})` : ""}${comp ? `; composition: main capability "${comp.ours?.main_capability ?? "-"}" vs lead ${comp.lead_match}` : ""}\n`);
  }
  const scored = results.filter((r) => r.ours_taken_as_shipped != null);
  const byPart = {};
  for (const r of scored) { const b = (byPart[r.part] ??= { runs: 0, ours: 0 }); b.runs++; if (r.ours_taken_as_shipped) b.ours++; }
  const pct = (xs) => (xs.length ? Math.round((xs.filter((r) => r.ours_taken_as_shipped).length / xs.length) * 100) : null);
  // parity (deprecated): screen and parts merged. Read parity_screen and parity_parts.
  const parity = pct(scored);
  const parityScreen = pct(scored.filter((r) => r.layout)), parityParts = pct(scored.filter((r) => !r.layout));
  const bar = Number(flag("bar", 40));
  // A part that lost every run it was scored in, from one run up.
  const zero = Object.entries(byPart).filter(([, b]) => b.runs >= 1 && b.ours === 0).map(([p]) => p);
  // Value and flavour, per part, from the reader-as-the-person answers about ours.
  const nothing = (t) => !t || /^\s*nothing\b/i.test(String(t));
  const reads = {};
  for (const r of results) if (r.ours_read) { const b = (reads[r.part] ??= { runs: 0, nothing: 0, generic: 0, does: [], flavour: [], peer_does: [] }); b.runs++; if (nothing(r.ours_read.does_for_me)) b.nothing++; else b.does.push(r.ours_read.does_for_me); if (r.ours_read.generic === true) b.generic++; if (r.ours_read.flavour) b.flavour.push(r.ours_read.flavour); if (r.peer_read?.does_for_me) b.peer_does.push(r.peer_read.does_for_me); }
  const valueGaps = Object.entries(reads).filter(([, b]) => b.nothing * 2 >= b.runs).map(([p]) => p);
  const generic = Object.entries(reads).filter(([, b]) => b.generic * 2 > b.runs).map(([p]) => p);
  const screenParts = [...new Set(results.filter((r) => r.layout).map((r) => r.part))];
  const flavourOk = generic.length * 2 <= Object.keys(reads).length && !generic.some((p) => screenParts.includes(p));
  // The person's standpoint on the whole screen: easy (the first move helps), simple (few things compete), coherent (nothing contradicts).
  const person = results.filter((r) => r.ours_read && "first_move_helps" in r.ours_read).map((r) => ({ first_move: r.ours_read.first_move, helps: r.ours_read.first_move_helps === true, competing: Number(r.ours_read.competing) || null, contradictions: r.ours_read.contradictions ?? [], peer_competing: Number(r.peer_read?.competing) || null, peer_first_move: r.peer_read?.first_move ?? null }));
  // Without a whole-screen person read, "easy" was never measured: incomplete, not true.
  const easyStatus = !person.length ? "incomplete" : person.filter((x) => x.helps).length * 2 > person.length ? "pass" : "fail";
  const easy = easyStatus === "incomplete" ? null : easyStatus === "pass"; // easy (deprecated boolean; null = not measured). Read easy_status.
  const contradictions = [...new Set(person.flatMap((x) => x.contradictions))];
  // Composition, apart from finish: what the reader noticed in order, the main capability it saw, against lead_capability.
  const comps = results.filter((r) => r.composition).map((r) => ({ part: r.part, run: r.run, ...r.composition }));
  const lm = { yes: 0, partial: 0, no: 0, incomplete: 0 }; for (const c of comps) lm[c.lead_match in lm ? c.lead_match : "incomplete"]++;
  const lmScored = lm.yes + lm.partial + lm.no;
  const compStatus = !comps.length ? "incomplete" : !lead ? "incomplete" : !lmScored ? "incomplete" : lm.yes * 2 > lmScored ? "pass" : lm.no * 2 > lmScored ? "fail" : "incomplete";
  const compReason = !comps.length ? "incomplete: no whole-screen pair, so no composition read" : !lead ? "incomplete: no lead_capability written" : !lmScored ? "incomplete: no composition answer judged" : compStatus === "incomplete" ? "incomplete: mixed reads of the main capability" : null;
  const compositionOut = { status: compStatus, reason: compReason, lead_capability: lead, ledger_screen: ls?.id ?? null, lead_match: lm, reads: comps };
  // Each check on its own, then one status: fail if any fail, incomplete if any is incomplete, else pass.
  const st = (ok, have = true) => (!have ? "incomplete" : ok ? "pass" : "fail");
  const checks = {
    parity_screen: parityScreen == null ? "n/a" : st(parityScreen >= bar),
    parity_parts: parityParts == null ? "n/a" : st(parityParts >= bar),
    no_part_lost_every_run: st(zero.length === 0, scored.length > 0),
    value: st(valueGaps.length === 0, Object.keys(reads).length > 0),
    flavour: st(flavourOk, Object.keys(reads).length > 0),
    easy: easyStatus,
    composition: compStatus,
    answers: scored.length === results.length ? "pass" : "incomplete",
  };
  if (!scored.length) { checks.parity_screen = checks.parity_screen === "n/a" ? "incomplete" : checks.parity_screen; }
  const status = overall(Object.values(checks));
  const confidence = calibration.gate === "calibrated" ? "medium" : "low";
  const pass = status === "pass"; // pass (deprecated boolean): true only when status is pass. Read status and confidence.
  const tells = results.flatMap((r) => r.tells_against_ours.map((t) => `${r.part}: ${t}`));
  const f = writeJson(runPath(id, "use", "blind"), { id, date: today(), screen, ledger_screen: ls?.id ?? null, job, model, runs, bar,
    status, confidence, checks, calibration: { gate: calibration.gate, meaning: calibration.meaning, blind_runs: calibration.blind_runs, share_passing: calibration.share_passing },
    parity, parity_screen: parityScreen, parity_parts: parityParts, pass, zero_parts: zero, value_gaps: valueGaps, generic_parts: generic, person, easy, easy_status: easyStatus, contradictions,
    composition: compositionOut, by_part: byPart, reads, tells, results,
    note: "Parity is how often a reader with no context took ours for the shipped product, reported for the whole screen and for parts separately (parity merges them and is kept for older readers). Value: what each part does for the person doing the job (a part that does nothing in half the runs is a gap). Flavour: a part is generic when a reader could drop it into any other product unchanged. Person (whole screen): the first move they'd make and whether it helps, how many things compete, and what contradicts itself or the job; with no whole-screen read, easy is incomplete. Composition (whole screen, read apart from finish): what the reader noticed first, second and third, the main capability it saw (matched against the ledger screen's lead_capability), the other ways it saw, how the regions relate. status: fail if any check fails, incomplete if any is incomplete (missing input or answers), else pass. confidence is low while the gate is uncalibrated or unknown. Contradictions are always on the fix list. The tells are the fix list; it never scores taste." });
  console.log(`${screen} blind read: ${status.toUpperCase()} (confidence ${confidence}). Ours taken as shipped: screen ${parityScreen ?? "-"}%, parts ${parityParts ?? "-"}% of ${scored.length} runs (bar ${bar}%; merged ${parity ?? "?"}%)`);
  console.log(`  checks: ${Object.entries(checks).map(([c, v]) => `${c} ${v}`).join(", ")}`);
  for (const [p, b] of Object.entries(byPart)) { const v = reads[p]; console.log(`  ${p.padEnd(10)} finish ${b.ours}/${b.runs}${v ? `   value ${v.runs - v.nothing}/${v.runs}   flavour ${v.runs - v.generic}/${v.runs}` : ""}`); }
  for (const [p, v] of Object.entries(reads)) { console.log(`  ${p}: for the person ${v.does[0] ? `"${v.does[0]}"` : "nothing"}${v.peer_does[0] ? `; the peer's: "${v.peer_does[0]}"` : ""}`); if (v.flavour[0]) console.log(`  ${" ".repeat(p.length)}  flavour: ${v.flavour[0]}`); }
  if (person.length) { const avg = (k) => { const v = person.map((x) => x[k]).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "?"; };
    console.log(`As the person, whole screen: first move helps ${person.filter((x) => x.helps).length}/${person.length} ("${person[0].first_move}"), things competing ${avg("competing")} vs the peer's ${avg("peer_competing")}`);
    if (contradictions.length) console.log(`Doesn't add up:\n  - ${contradictions.slice(0, 8).join("\n  - ")}`); }
  else console.log("As the person, whole screen: no whole-screen read, so easy is incomplete");
  if (comps.length) { const c0 = comps.find((c) => c.ours) ?? comps[0];
    console.log(`Composition (apart from finish): noticed ${(c0.ours?.noticed ?? []).map((x) => `"${x}"`).join(" -> ") || "-"}; main capability "${c0.ours?.main_capability ?? "-"}"; other ways: ${(c0.ours?.other_ways ?? []).join("; ") || "none seen"}`);
    console.log(`  vs lead_capability: ${lead ? `yes ${lm.yes}, partial ${lm.partial}, no ${lm.no}, incomplete ${lm.incomplete} -> ${compStatus}` : "incomplete: no lead_capability written"}${ls ? ` (ledger screen ${ls.id})` : " (no ledger screen matches; pass --ledger-screen)"}`); }
  else console.log(`Composition: ${compReason}`);
  if (valueGaps.length) console.log(`Does nothing for the person: ${valueGaps.join(", ")}`);
  if (!flavourOk) console.log(`Generic (could be any product's): ${generic.join(", ")}`);
  if (tells.length) console.log(`What gave ours away:\n  - ${tells.slice(0, 15).join("\n  - ")}`);
  if (confidence === "low") console.log(`Gate uncalibrated: show this to the owner with the result, don't treat it as a block. (gate ${calibration.gate}: ${calibration.blind_runs ?? "?"} earlier blind runs, ${calibration.share_passing ?? "?"}% passing)`);
  const owe = Object.entries(checks).filter(([, v]) => v === "incomplete").map(([c]) => c);
  if (owe.length || confidence === "low") console.log(`Return to the owner: ${[...owe.map((c) => `${c} incomplete${c === "composition" && compReason ? ` (${compReason.replace(/^incomplete: /, "")})` : ""}`), confidence === "low" ? "low confidence (gate not calibrated)" : null].filter(Boolean).join("; ")}`);
  console.log(`wrote ${f}`);
}
