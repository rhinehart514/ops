#!/usr/bin/env node
// The composition read, as measurements plus an annotated picture. It never judges.
// Per device it finds the shell (fixed or sticky bars and side rails), the canvas the content
// sits in, the top-level sections inside it (bounds, order, area on the first screen), the
// footer and whether it starts inside the first screen, every filled or saturated control
// ranked by area (prominent_filled_controls: which one is primary is intent, not measurement),
// the largest text and the largest element on the first screen, the content width as a share
// of the canvas, the distinct left and right edges sections and their children use (clustered
// within 4px), and the vertical gaps between sections. Then it draws all of it over the page
// and shoots the first screen. Consent banners are hidden for the measurement (uselib PREPARE,
// never clicked); the arrival shot keeps them.
//
// Usage: node compose.mjs <id> [--screen=<id>] [--devices=desktop,phone] [--settle=2500]
//        node compose.mjs --url=<url> [--id=<id>] [--devices=desktop,phone] [--settle=2500]
//        node compose.mjs <id> --shot=<png> --regions=<json> [--first=<px>]
//          regions: [{"name","x","y","w","h","kind":"section|control|shell|footer"}] in the image's pixels;
//          --first is the first screen's height in those pixels (default: the image height).
import { mkdirSync, existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { args, stop, runPath, today, home, marker, runId, readJSON, ledgerPath } from "../../../lib/ops.mjs";
import { openBrowser, DEVICES } from "../../../lib/browser.mjs";
import { useBlock, PREPARE, requireValues } from "./uselib.mjs";
import { resolveUrl, hostsOf, isLocal, shotPng, pageUrl, pngSize, fileUrl } from "./composelib.mjs";

const { id: argId, flag } = args();
requireValues(flag, ["url", "shot", "screen", "id", "regions", "devices", "settle"]);
const SETTLE = Number(flag("settle", 2500));
const devices = String(flag("devices", "desktop,phone")).split(",").map((s) => s.trim()).filter((d) => DEVICES[d]);
const shotMode = !!flag("shot");

// ---------- measurement in the page ----------
const MEASURE = `() => {
  window.scrollTo(0, 0);
  const W = innerWidth, H = innerHeight;
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05; };
  const inFirst = (b) => Math.max(0, Math.min(b.x + b.w, W) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, H) - Math.max(b.y, 0));
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\\s+/g, " ").trim();
  const name = (el) => { const id = el.id ? "#" + el.id : ""; const c = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : ""; return (el.tagName.toLowerCase() + id + c).slice(0, 80); };
  const label = (el) => { const h = el.querySelector("h1,h2,h3,h4,[role=heading]"); return ((h ? h.innerText : el.innerText) || el.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 60); };
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgb = (c) => { if (!c || c === "transparent") return null; cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return d[3] / 255 < 0.5 ? null : { r: d[0], g: d[1], b: d[2] }; };
  const hex = (x) => x ? "#" + [x.r, x.g, x.b].map((v) => v.toString(16).padStart(2, "0")).join("") : null;
  const lum = (x) => 0.2126 * x.r + 0.7152 * x.g + 0.0722 * x.b;
  const sat = (x) => { const mx = Math.max(x.r, x.g, x.b), mn = Math.min(x.r, x.g, x.b); return mx ? (mx - mn) / mx : 0; };
  const behind = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c) return c; } return { r: 255, g: 255, b: 255 }; };
  const all = [...document.querySelectorAll("body *")].filter(vis);
  const outermost = (xs) => xs.filter((el) => !xs.some((o) => o !== el && o.contains(el)));

  // Shell: fixed or sticky bars, and side rails (fixed, sticky, or a nav/aside running most of the screen at an edge).
  const pos = (el) => getComputedStyle(el).position;
  const shellC = all.filter((el) => {
    const r = el.getBoundingClientRect(), p = pos(el), pinned = p === "fixed" || p === "sticky";
    if (r.width * r.height > W * H * 0.6) return false;
    const bar = pinned && r.width > W * 0.8 && r.height < H * 0.3 && r.height >= 24;
    const rail = (pinned || el.matches("nav,aside,[role=navigation],[role=complementary]")) && r.height >= H * 0.6 && r.width < W * 0.35 && r.width >= 40 && (r.left <= 2 || r.right >= W - 2);
    const other = pinned && r.width * r.height > W * 40;
    return bar || rail || other;
  });
  const shellEls = outermost(shellC);
  const shell = shellEls.map((el) => { const b = box(el), r = el.getBoundingClientRect(); const kind = r.width > W * 0.8 ? (r.top < H / 2 ? "top bar" : "bottom bar") : r.height >= H * 0.6 ? (r.left < W / 2 ? "left rail" : "right rail") : "pinned panel"; return { kind, ...b, position: pos(el), el: name(el) }; });
  const inShell = (el) => shellEls.some((s) => s === el || s.contains(el));

  // Canvas: <main> when there is one, else the largest block that holds no shell.
  const mains = all.filter((el) => el.matches("main,[role=main]") && !inShell(el)).sort((a, b) => box(b).w * box(b).h - box(a).w * box(a).h);
  let canvasEl = mains[0] || all.filter((el) => !inShell(el) && !shellEls.some((s) => el.contains(s)) && el.getBoundingClientRect().width >= W * 0.4)
    .sort((a, b) => box(b).w * box(b).h - box(a).w * box(a).h)[0] || document.body;
  const canvasHow = mains[0] ? "main element" : "largest block holding no shell";

  // Sections: unwrap single-child wrappers, then the canvas's visible children in flow.
  const kids = (el) => [...el.children].filter((k) => vis(k) && !inShell(k) && !["absolute", "fixed"].includes(pos(k)) && k.getBoundingClientRect().height >= 16 && k.getBoundingClientRect().width >= 40 && !/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(k.tagName));
  let node = canvasEl, depth = 0;
  while (depth++ < 14) { const k = kids(node); if (k.length === 1) node = k[0]; else break; }
  const secEls = kids(node).sort((a, b) => box(a).y - box(b).y || box(a).x - box(b).x);
  const sections = secEls.map((el, i) => { const b = box(el); return { order: i + 1, ...b, el: name(el), label: label(el),
    children: [...el.children].filter((k) => vis(k) && k.getBoundingClientRect().width >= 16).map(box) }; });

  // Footer.
  const foots = all.filter((el) => el.matches("footer,[role=contentinfo]")).sort((a, b) => box(b).w * box(b).h - box(a).w * box(a).h);
  const footer = foots[0] ? { ...box(foots[0]), el: name(foots[0]) } : null;

  // Filled or saturated controls, ranked by area.
  const ctrl = all.filter((el) => el.matches("a[href],button,[role=button],input[type=submit],input[type=button],summary,[role=tab],[role=menuitem]"))
    .map((el) => { const cs = getComputedStyle(el), bg = rgb(cs.backgroundColor), b = box(el); if (!bg || b.h > 120 || b.h < 12) return null;
      const under = behind(el), contrast = Math.abs(lum(bg) - lum(under)), s = sat(bg);
      if (contrast < 25 && s < 0.35) return null;
      return { ...b, label: ((el.innerText || el.getAttribute("aria-label") || el.value || "").trim().replace(/\\s+/g, " ")).slice(0, 40), fill: hex(bg), contrast_with_behind: Math.round(contrast), saturation: Math.round(s * 100) / 100,
        in_first_screen: inFirst(b) > 0, in_shell: inShell(el), el: name(el) }; })
    .filter(Boolean).filter((c, i, a) => a.findIndex((d) => d.x === c.x && d.y === c.y && d.w === c.w && d.h === c.h) === i)
    .sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 15);

  // Largest text on the first screen (by font size, then area).
  const texts = all.filter((el) => own(el).length > 1).map((el) => ({ el, b: box(el), fs: parseFloat(getComputedStyle(el).fontSize) })).filter((x) => inFirst(x.b) > 0);
  texts.sort((a, b) => b.fs - a.fs || b.b.w * b.b.h - a.b.w * a.b.h);
  const lt = texts[0] ? { tag: texts[0].el.tagName.toLowerCase(), text: own(texts[0].el).slice(0, 60), font_px: Math.round(texts[0].fs), ...texts[0].b } : null;

  // Largest element on the first screen: inside the sections, media, text blocks or boxes, by area on the first screen.
  const isBoxy = (el) => { const cs = getComputedStyle(el); const bg = rgb(cs.backgroundColor); const filled = bg && hex(bg) !== hex(behind(el));
    const bordered = ["Top", "Right", "Bottom", "Left"].filter((s) => parseFloat(cs["border" + s + "Width"]) > 0).length >= 3; return filled || bordered || (cs.boxShadow && cs.boxShadow !== "none"); };
  const cands = all.filter((el) => secEls.some((s) => s !== el && s.contains(el)) && !secEls.some((s) => el.contains(s)) && !inShell(el)
    && (el.matches("img,video,canvas,picture,iframe") || (el.tagName === "svg" && el.getBoundingClientRect().width > 48) || own(el).length > 1 || isBoxy(el)));
  let le = null, best = 0;
  for (const el of cands) { const b = box(el), a = inFirst(b); if (a > best) { best = a; le = { tag: el.tagName.toLowerCase(), text: (own(el) || el.getAttribute("alt") || el.getAttribute("aria-label") || label(el)).slice(0, 60), first_screen_px2: Math.round(a), ...b, el: name(el) }; } }

  // Content extent: leaf content (own text, media, controls) inside the sections.
  let cl = Infinity, cr = -Infinity;
  for (const el of all) { if (!secEls.some((s) => s.contains(el))) continue;
    if (own(el).length > 1 || el.matches("img,video,canvas,svg,input,select,textarea,button,iframe")) { const b = box(el); if (b.w < 2) continue; cl = Math.min(cl, b.x); cr = Math.max(cr, b.x + b.w); } }
  return { viewport: { w: W, h: H }, page_height: document.documentElement.scrollHeight, shell, canvas: { ...box(canvasEl), el: name(canvasEl), how: canvasHow },
    section_parent: name(node), sections, footer, controls: ctrl, largest_text: lt, largest_element: le, content: cl < cr ? { x: Math.round(cl), w: Math.round(cr - cl) } : null, url: location.href, title: document.title };
}`;

// Consent banners PREPARE will hide (same test), counted before it runs.
const CONSENT = `() => [...document.querySelectorAll("body *")].filter((el) => { const cs = getComputedStyle(el), t = el.innerText || ""; return (cs.position === "fixed" || cs.position === "sticky") && cs.display !== "none" && /cookie|consent|privacy choices/i.test(t) && t.length < 600; }).filter((el, i, a) => !a.some((o) => o !== el && o.contains(el))).length`;

// ---------- the same numbers from boxes, live or supplied ----------
function cluster(values) {
  const v = values.map((x) => Math.round(x)).sort((a, b) => a - b), groups = [];
  for (const x of v) { const g = groups.at(-1); if (g && x - g[0] <= 4) g.push(x); else groups.push([x]); }
  return groups.map((g) => ({ x: g[Math.floor(g.length / 2)], count: g.length })).sort((a, b) => b.count - a.count || a.x - b.x);
}
function derive(raw) {
  const { w: W, h: H } = raw.viewport, first = W * H;
  const inFirst = (b) => Math.max(0, Math.min(b.x + b.w, W) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, H) - Math.max(b.y, 0));
  const sections = raw.sections.map((s) => ({ ...s, first_screen_px2: Math.round(inFirst(s)), first_screen_share: Math.round((inFirst(s) / first) * 1000) / 10 }));
  const edgesFrom = sections.flatMap((s) => [s, ...(s.children ?? [])]);
  const lefts = cluster(edgesFrom.map((b) => b.x)), rights = cluster(edgesFrom.map((b) => b.x + b.w));
  const gaps = [];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    const beside = b.y < a.y + a.h && (b.x >= a.x + a.w || b.x + b.w <= a.x);
    gaps.push({ between: [a.order, b.order], px: beside ? null : b.y - (a.y + a.h), beside });
  }
  const footer = raw.footer ? { ...raw.footer, starts_in_first_screen: raw.footer.y < H } : null;
  const content = raw.content && raw.canvas.w ? { ...raw.content, canvas_w: raw.canvas.w, share: Math.round((raw.content.w / raw.canvas.w) * 100) } : null;
  const controls = raw.controls.map((c, i) => ({ rank: i + 1, ...c, area: c.w * c.h }));
  return { ...raw, sections, prominent_filled_controls: controls, controls: undefined, footer, content, edges: { left: lefts, right: rights, from: "sections and their direct children, clustered within 4px" }, gaps };
}
function factsOf(d) {
  const F = [], fmt = (xs) => xs.map((e) => `${e.x}${e.count > 1 ? ` (x${e.count})` : ""}`).join(", ");
  if (d.shell.length) F.push(`Shell: ${d.shell.map((s) => `${s.kind} ${s.w}x${s.h} at ${s.x},${s.y}`).join("; ")}`); else F.push("Shell: no fixed bar or side rail found");
  F.push(`Canvas ${d.canvas.w}x${d.canvas.h} at x=${d.canvas.x} (${d.canvas.how ?? "supplied"}), viewport ${d.viewport.w}x${d.viewport.h}`);
  if (d.content) F.push(`Content ${d.content.w}px of a ${d.content.canvas_w}px canvas (${d.content.share}%)`);
  F.push(`${d.sections.length} sections: ${d.sections.slice(0, 8).map((s) => `${s.order} ${s.w}x${s.h} y=${s.y} ${s.first_screen_share}% of first screen${s.label ? ` "${s.label.slice(0, 28)}"` : ""}`).join("; ")}${d.sections.length > 8 ? "; …" : ""}`);
  if (d.largest_element) F.push(`Largest element on first screen: ${d.largest_element.tag} '${d.largest_element.text ?? ""}' ${d.largest_element.w}x${d.largest_element.h} at y=${d.largest_element.y}`);
  if (d.largest_text) F.push(`Largest text on first screen: ${d.largest_text.tag} '${d.largest_text.text}' ${d.largest_text.font_px}px at y=${d.largest_text.y}`);
  F.push(d.footer ? `Footer starts at y=${d.footer.y}, ${d.footer.starts_in_first_screen ? "inside" : "below"} the first screen` : "No footer found");
  F.push(`${d.edges.left.length} distinct left edges: ${fmt(d.edges.left.slice(0, 8))}; ${d.edges.right.length} right edges: ${fmt(d.edges.right.slice(0, 8))}`);
  const g = d.gaps.filter((x) => x.px != null).map((x) => x.px);
  if (d.gaps.length) F.push(`Gaps between sections: ${d.gaps.map((x) => (x.beside ? `${x.between.join("|")} beside` : `${x.px}`)).join(", ")}${g.length ? ` (${new Set(g).size} distinct)` : ""}`);
  const pc = d.prominent_filled_controls;
  F.push(pc.length ? `${d.supplied ? "Supplied controls" : "Filled controls"} by area: ${pc.slice(0, 5).map((c) => `${c.rank} '${c.label || "(no label)"}' ${c.w}x${c.h}${c.fill ? ` ${c.fill}` : ""}${c.in_first_screen ? "" : " (below first screen)"}${c.in_shell ? " (in shell)" : ""}`).join("; ")}` : "No filled or saturated control found");
  if (d.page_height) F.push(`Page ${d.page_height}px tall, ${Math.round((d.page_height / d.viewport.h) * 10) / 10} screens`);
  return F;
}

// ---------- the overlay, drawn in the page ----------
const DRAW = `(d) => {
  document.getElementById("use-compose-overlay")?.remove();
  const o = document.createElement("div"); o.id = "use-compose-overlay";
  const DW = Math.max(document.documentElement.scrollWidth, d.viewport.w), DH = Math.max(document.documentElement.scrollHeight, d.viewport.h);
  o.style.cssText = "position:absolute;left:0;top:0;width:" + DW + "px;height:" + DH + "px;pointer-events:none;z-index:2147483647;font:600 11px/1.2 ui-monospace,Menlo,monospace;";
  const add = (b, css, text, lcss) => { const e = document.createElement("div"); e.style.cssText = "position:absolute;box-sizing:border-box;left:" + b.x + "px;top:" + b.y + "px;width:" + Math.max(b.w, 1) + "px;height:" + Math.max(b.h, 1) + "px;" + css; o.appendChild(e);
    if (text) { const t = document.createElement("span"); t.textContent = text; t.style.cssText = "position:absolute;left:0;top:0;padding:2px 5px;color:#fff;white-space:nowrap;" + (lcss || ""); e.appendChild(t); } return e; };
  const top = d.canvas.y, bottom = Math.min(d.canvas.y + d.canvas.h, DH);
  for (const s of d.shell) add(s, "border:2px solid #636366;background:repeating-linear-gradient(45deg,rgba(99,99,102,.14) 0 6px,transparent 6px 12px);", s.kind, "background:#636366;");
  add(d.canvas, "border:3px solid #0a84ff;", "canvas " + d.canvas.w + "px", "background:#0a84ff;top:auto;bottom:0;");
  // Every edge gets a line; the four most used each side get a label, stacked just above the fold.
  const fold = Math.min(d.viewport.h, bottom) - top;
  d.edges.left.forEach((e, i) => add({ x: e.x, y: top, w: 0, h: bottom - top }, "border-left:1px dashed #ff9f0a;", i < 4 ? "L " + e.x + (e.count > 1 ? " x" + e.count : "") : "", "background:#ff9f0a;top:" + (fold - 40 - i * 15) + "px;"));
  d.edges.right.forEach((e, i) => add({ x: e.x - 1, y: top, w: 0, h: bottom - top }, "border-left:1px dashed #30b0c7;", i < 4 ? "R " + e.x + (e.count > 1 ? " x" + e.count : "") : "", "background:#30b0c7;top:" + (fold - 40 - i * 15) + "px;right:0;left:auto;"));
  // Section labels sit outside to the left when there is room, else inside at the top right, so headings stay readable.
  for (const s of d.sections) add(s, "border:2px solid #ff2d92;background:rgba(255,45,146,.05);", "§" + s.order + " · " + s.first_screen_share + "%" + (s.name ? " " + s.name : ""), "background:#ff2d92;" + (s.x >= 90 ? "left:auto;right:100%;margin-right:2px;" : "left:auto;right:0;"));
  if (d.largest_element) add(d.largest_element, "outline:3px solid #ffd60a;outline-offset:-3px;", "largest", "background:#b08f00;top:auto;bottom:0;right:0;left:auto;");
  if (d.largest_text) add(d.largest_text, "outline:2px dotted #bf5af2;", "largest text " + (d.largest_text.font_px ? d.largest_text.font_px + "px" : ""), "background:#bf5af2;top:auto;bottom:-16px;left:auto;right:0;");
  d.prominent_filled_controls.forEach((c) => { add(c, "outline:2px solid #30d158;outline-offset:1px;"); const n = add({ x: c.x - 9, y: c.y - 9, w: 18, h: 18 }, "border-radius:9px;background:#30d158;color:#000;text-align:center;line-height:18px;font-size:10px;"); n.textContent = String(c.rank); });
  if (d.footer) add({ x: 0, y: d.footer.y, w: DW, h: 0 }, "border-top:2px solid #ff453a;", "footer y=" + d.footer.y, "background:#ff453a;");
  add({ x: 0, y: d.viewport.h - 1, w: DW, h: 0 }, "border-top:2px dashed #ff453a;", "first screen ends (" + d.viewport.h + "px)", "background:#ff453a;top:-16px;right:0;left:auto;");
  // On <html>, so the boxes are in document pixels whatever the body's position or margin.
  document.documentElement.appendChild(o);
  window.scrollTo(0, 0);
  return true;
}`;

// ---------- supplied screenshot ----------
if (shotMode) {
  const id = argId;
  if (!id) stop("usage: compose.mjs <id> --shot=<png> --regions=<json>");
  if (!existsSync(ledgerPath(id))) stop(`no ledger at ${ledgerPath(id)}. Start one with: node ledger.mjs ${id} --create --domain=<domain|none>`);
  const shot = resolve(home(String(flag("shot")))), rf = flag("regions");
  if (!existsSync(shot)) stop(`no file at ${shot}`);
  const size = pngSize(shot); if (!size) stop(`${shot} is not a PNG`);
  if (!rf || rf === true) stop("--shot needs --regions=<json file or inline JSON>");
  let regions; const rs = String(rf);
  try { regions = existsSync(resolve(home(rs))) ? readJSON(resolve(home(rs))) : JSON.parse(rs); } catch { stop("--regions is neither a JSON file nor inline JSON"); }
  if (!Array.isArray(regions) || !regions.length) stop("--regions must be a non-empty array of {name,x,y,w,h,kind}");
  const bad = regions.filter((r) => !["section", "control", "shell", "footer"].includes(r.kind) || [r.x, r.y, r.w, r.h].some((v) => !Number.isFinite(Number(v))));
  if (bad.length) stop(`bad regions (need kind section|control|shell|footer and numeric x,y,w,h): ${bad.map((r) => r.name ?? "?").join(", ")}`);
  const R = (r) => ({ name: r.name ?? null, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
  const W = size.width, H = Number(flag("first", size.height));
  const shell = regions.filter((r) => r.kind === "shell").map((r) => { const b = R(r); return { kind: b.w > W * 0.8 ? (b.y < H / 2 ? "top bar" : "bottom bar") : b.x < W / 2 ? "left rail" : "right rail", ...b }; });
  const secs = regions.filter((r) => r.kind === "section").map(R).sort((a, b) => a.y - b.y || a.x - b.x).map((b, i) => ({ order: i + 1, ...b, label: b.name, children: [] }));
  if (!secs.length) stop("--regions needs at least one section");
  // Canvas: the image minus side rails and pinned bars.
  const lr = shell.filter((s) => s.kind === "left rail"), rr = shell.filter((s) => s.kind === "right rail"), tb = shell.filter((s) => s.kind === "top bar");
  const cx = Math.max(0, ...lr.map((s) => s.x + s.w)), cxr = Math.min(W, ...rr.map((s) => s.x)), cy = Math.max(0, ...tb.map((s) => s.y + s.h));
  const ctrls = regions.filter((r) => r.kind === "control").map(R).sort((a, b) => b.w * b.h - a.w * a.h).map((b) => ({ ...b, label: b.name, in_first_screen: b.y < H, in_shell: false }));
  const ft = regions.filter((r) => r.kind === "footer").map(R)[0] ?? null;
  // A supplied control inside a section counts as that section's child for the edges.
  for (const sct of secs) sct.children = ctrls.filter((c) => c.x >= sct.x && c.y >= sct.y && c.x + c.w <= sct.x + sct.w && c.y + c.h <= sct.y + sct.h).map(({ x, y, w, h }) => ({ x, y, w, h }));
  const all = [...secs, ...ctrls];
  const largest = [...secs, ...ctrls].map((b) => ({ ...b, a: Math.max(0, Math.min(b.x + b.w, W) - Math.max(b.x, 0)) * Math.max(0, Math.min(b.y + b.h, H) - Math.max(b.y, 0)) })).sort((a, b) => b.a - a.a)[0];
  const raw = { supplied: true, viewport: { w: W, h: H }, page_height: size.height, shell, canvas: { x: cx, y: cy, w: cxr - cx, h: size.height - cy, how: "image minus supplied shell" }, sections: secs,
    footer: ft, controls: ctrls, largest_text: null, largest_element: largest ? { tag: "region", text: largest.name, first_screen_px2: largest.a, x: largest.x, y: largest.y, w: largest.w, h: largest.h } : null,
    content: { x: Math.min(...all.map((b) => b.x)), w: Math.max(...all.map((b) => b.x + b.w)) - Math.min(...all.map((b) => b.x)) } };
  const d = derive(raw);
  const file = runPath(id, "use", "compose"), dir = file.replace(/\.json$/, ""); mkdirSync(dir, { recursive: true });
  const b = await openBrowser({ device: "desktop" }).catch((e) => stop(`no browser: ${String(e.message ?? e).slice(0, 200)}`));
  let png = null;
  try {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}img{display:block}</style></head><body><img src="${fileUrl(shot)}" width="${W}" height="${size.height}"></body></html>`;
    const out = join(dir, "compose-shot.png");
    png = await renderAndDraw(b, html, out, { width: W, height: size.height }, { ...d, sections: d.sections.map((s) => ({ ...s, name: s.label })) });
  } finally { b.stop(); }
  const facts = factsOf(d).filter((f) => !/^Largest text/.test(f));
  writeFileSync(file, JSON.stringify({ id, date: today(), mode: "shot", shot, image: size, first_screen_h: H, note: "Measurements from supplied boxes, not a judgment. Largest text and children's edges aren't computable from boxes.", facts, read: d, overlay: png }, null, 2) + "\n");
  console.log(facts.map((f) => `- ${f}`).join("\n"));
  console.log(`wrote ${file}\noverlay ${png ?? "not drawn (needs system Chrome)"}`);
  process.exit(0);
}

async function renderAndDraw(b, html, out, size, data) {
  if (b.engine !== "chrome") return null;
  const tmp = out.replace(/\.png$/, `.${process.pid}.html`);
  writeFileSync(tmp, html);
  try {
    await b.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false });
    await b.goto(fileUrl(tmp), { settleMs: 300 });
    await b.eval(`() => Promise.all([...document.images].map((i) => i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; }))).then(() => true)`);
    await b.eval(`() => (${DRAW})(${JSON.stringify(data)})`);
    return await shotPng(b, out, { clip: { x: 0, y: 0, width: size.width, height: size.height } });
  } finally { rmSync(tmp, { force: true }); }
}

// ---------- live ----------
let id = argId, targets = [];
if (flag("url")) {
  const url = String(flag("url"));
  const r = resolveUrl(url);
  id = flag("id") && flag("id") !== true ? String(flag("id")) : r.id;
  if (!id) stop(`can't tell which product ${url} belongs to (${r.why}); pass --id=<id>`);
  if (!existsSync(ledgerPath(id))) stop(`no ledger at ${ledgerPath(id)}. Start one with: node ledger.mjs ${id} --create --domain=<domain|none>`);
  const L = JSON.parse(readFileSync(ledgerPath(id), "utf8"));
  const ours = hostsOf(L).has(new URL(url).host.replace(/^www\./, "").toLowerCase()) || isLocal(url);
  targets = [{ screen: r.id === id && r.screen ? r.screen.id : "adhoc", url, ours }];
} else {
  if (!id) stop("usage: compose.mjs <id> [--screen=<id>] | --url=<url> [--id=<id>] | <id> --shot=<png> --regions=<json>");
  const U = useBlock(id), origin = U.serve?.origin;
  if (!origin) stop("not configured: set use.serve.origin or pass --url", 0);
  const want = flag("screen");
  const screens = (U.core_screens ?? []).filter((s) => !want || want === true || s.id === want);
  if (!screens.length) stop(want ? `no core screen ${want}` : "not configured: no use.core_screens", 0);
  const skipped = screens.filter((s) => /<[^>]+>|\[[^\]]+\]/.test(s.path ?? ""));
  if (skipped.length) process.stderr.write(`skipped (path has a parameter; use --url): ${skipped.map((s) => s.id).join(", ")}\n`);
  targets = screens.filter((s) => !skipped.includes(s)).map((s) => ({ screen: s.id, url: new URL(s.path ?? "/", origin).toString(), ours: true }));
}
if (!targets.length) stop("nothing to load", 0);
const file = runPath(id, "use", "compose"), dir = file.replace(/\.json$/, "");
mkdirSync(dir, { recursive: true });
const rid = runId("use-compose");
const origins = [...new Set(targets.filter((t) => t.ours && !isLocal(t.url)).map((t) => new URL(t.url).origin))];
for (const o of origins) await marker(o, rid, "start");
const results = [];
for (const t of targets) {
  const tdir = targets.length > 1 ? join(dir, t.screen) : dir;
  mkdirSync(tdir, { recursive: true });
  for (const device of devices) {
    let b;
    try { b = await openBrowser({ device, blockSubmits: true }); } catch (e) { stop(`no browser: ${String(e.message ?? e).slice(0, 200)}`); }
    try {
      const nav = await b.goto(pageUrl(t.url, t.ours), { settleMs: SETTLE });
      if (!nav.ok) { results.push({ screen: t.screen, device, url: t.url, load_error: nav.error ?? "did not load" }); process.stderr.write(`${t.screen} ${device}: did not load\n`); continue; }
      const arrival = await shotPng(b, join(tdir, `arrival-${device}.png`));
      const consent = (await b.eval(CONSENT)) ?? null;
      await b.eval(PREPARE);
      const raw = await b.eval(MEASURE);
      if (!raw) { results.push({ screen: t.screen, device, url: t.url, status: nav.status, error: "could not measure the page" }); continue; }
      const d = derive(raw);
      await b.eval(`() => (${DRAW})(${JSON.stringify({ ...d, sections: d.sections.map((s) => ({ ...s, name: "" })) })})`);
      await new Promise((r) => setTimeout(r, 200));
      const overlay = await shotPng(b, join(tdir, `compose-${device}.png`));
      const facts = factsOf(d);
      results.push({ screen: t.screen, device, url: t.url, status: nav.status ?? null, consent_banners_hidden: consent, facts, read: d, shots: { arrival, overlay } });
      console.log(`\n${t.screen} · ${device}${consent ? ` (${consent} consent banner${consent > 1 ? "s" : ""} hidden for the read; visible in the arrival shot)` : ""}`);
      for (const f of facts) console.log(`- ${f}`);
    } finally { b.stop(); }
  }
}
for (const o of origins) await marker(o, rid, "end");
writeFileSync(file, JSON.stringify({ id, date: today(), mode: "live", engine: "lib/browser.mjs", run: rid,
  note: "Measurements and an annotated picture, never a judgment. prominent_filled_controls ranks filled or saturated controls by area; which one is primary is intent. Consent banners are hidden with uselib's PREPARE (never clicked) before the read; arrival-<device>.png shows them.", results }, null, 2) + "\n");
console.log(`\nwrote ${file}\nshots in ${dir}`);
