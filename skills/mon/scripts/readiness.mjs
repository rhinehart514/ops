#!/usr/bin/env node
// mon readiness: what a stranger sees about paying, what the product has promised is free,
// and what every other skill's block says about where value happens. Outside first: it reads
// the live site in a cold browser, the facts file, the ledger and the repo's AGENTS.md (the
// promises file) on origin/main, and nothing else of the product's source.
//
//   1. Promises. Free commitments from facts/<id>.json, the rendered pages, and AGENTS.md on
//      origin/main, each with its quote, source and date.
//   2. Pages. Pricing, about, checkout and waitlist doors in the family's cold browser on
//      desktop and phone, with every form submit blocked: status, rendered prices and plan
//      lines, free lines, every control that leads to paying (found, never clicked), forms
//      (field types only), a screenshot. Off-site checkout links (Stripe Checkout, Payment
//      Links and the like) are recorded by host and never opened, because opening one can
//      create a real checkout session in the owner's account.
//   3. Disclosure. A price next to a pay control that leads to a form not labelled as a
//      waitlist or a price-interest page is flagged as a possible fake checkout.
//   4. Signals. Every other block's facts mon can price against, as exact ledger paths.
//   5. Rivals (with --peers). Each mon.peers pricing page, rendered today, plus its Wayback
//      captures since --from and what changed in price lines since the earliest one.
//
// Usage: node readiness.mjs <id> [--devices=desktop,phone] [--peers=on|off|only] [--from=2025] [--pages=/pricing,/about]
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { args, stop, readLedger, facts as readFacts, originOf, repoDir, gitShow, writeRun, get, quote, scrub, today, latestSibling, PRESENCE } from "../../../lib/ops.mjs";
import { openBrowser, OFFSITE_CHECKOUT, PAY_PATH } from "../../../lib/browser.mjs";
import { PAGE_READ, wayback, htmlLines, PRICE_RE, priceTokens } from "./monlib.mjs";

const { id, flag } = args();
if (!id) stop("usage: readiness.mjs <id> [--devices=desktop,phone] [--peers=on|off|only] [--from=2025] [--pages=/pricing,/about]");
const L = readLedger(id);
const M = L.mon ?? {};
const origin = originOf(L);
const date = today();
const devices = String(flag("devices", "desktop,phone")).split(",").filter(Boolean);
const peersMode = String(flag("peers", "on"));
const from = String(flag("from", String(new Date().getUTCFullYear() - 1)));
const shotDir = join(PRESENCE, id, `mon-shots-${date}`);

const FREE_RE = /\b(free|no charge|no cost|never (charge|pay)|at no cost|without paying|costs nothing)\b/i;
const WAITLIST_RE = /\b(waitlist|wait list|join the list|price[- ]interest|register interest|request access|not a purchase|you won't be charged|no card|pilot)\b/i;

// Preflight: a dead network is one line, not a page of "unknown".
const pre = await get(origin, { timeout: 15000 });
const online = !!pre.status;

// ---------- 1. promises ----------
const promises = [];
const F = readFacts(id);
if (F) {
  for (const p of F.pricing ?? []) if (FREE_RE.test(p.price ?? "")) promises.push({ quote: quote(p.price, 220), scope: p.plan ?? null, source: `facts/${id}.json pricing (${p.source ?? "no source"})`, confirmed: F.confirmed === true, date: F.drafted ?? null });
  for (const c of F.claims ?? []) if (FREE_RE.test(c)) promises.push({ quote: quote(c, 220), scope: null, source: `facts/${id}.json claims`, confirmed: F.confirmed === true, date: F.drafted ?? null });
}
const repo = repoDir(id);
let agentsHead = null;
if (repo) {
  const a = gitShow(repo, "AGENTS.md");
  if (a) {
    agentsHead = a.head;
    a.text.split("\n").forEach((line, i) => {
      if (FREE_RE.test(line) || /\b(price|pricing|charge|billing|stripe|paid|pay)\b/i.test(line)) promises.push({
        quote: quote(line.replace(/^[-*\s]+/, ""), 300), scope: null, kind: FREE_RE.test(line) ? "free" : "money-rule",
        source: `AGENTS.md:${i + 1} @ origin/main ${a.head}`, date });
    });
  }
}

// ---------- 2. pages ----------
const pageList = M.pages?.length ? M.pages : String(flag("pages", "/pricing,/about")).split(",").map((u) => ({ id: u.replace(/\W+/g, "") || "home", url: u, kind: /pric/.test(u) ? "pricing" : /about/.test(u) ? "about" : "page" }));
const pages = [];
async function readPage(b, page, device) {
  const url = new URL(page.url, origin).toString();
  const nav = await b.goto(url);
  const s = (nav.ok ? await b.eval(PAGE_READ) : null) ?? {};
  mkdirSync(shotDir, { recursive: true });
  const shot = join(shotDir, `${page.id}-${device}.jpeg`);
  const saved = nav.ok ? await b.screenshot(shot).catch(() => false) : false;
  const status = nav.status;
  return { id: page.id, kind: page.kind, device, url, landed: s.url ?? null, status, title: s.title ?? null, h1: s.h1 ?? null,
    verdict: !nav.ok || status == null ? "unknown" : status === 404 ? "missing" : status >= 400 ? (status === 403 || status === 429 ? "unknown" : "fail") : "ok",
    prices: (s.prices ?? []).map((x) => scrub(x)).slice(0, 25), free: (s.free ?? []).map((x) => scrub(x)).slice(0, 25),
    pay_controls: (s.ctas ?? []).map((c) => {
      let host = null; try { host = c.href ? new URL(c.href).hostname : null; } catch {}
      return { ...c, offsite_checkout: !!host && OFFSITE_CHECKOUT.test(host), host };
    }),
    forms: s.forms ?? [], stripe_js: !!s.stripe_js, page_errors: s.errors ?? [], ...(nav.ok ? {} : { error: nav.error }),
    screenshot: saved ? shot.slice(PRESENCE.length + 1) : null,
    receipt: { url, seen: date, quote: quote([s.h1, ...(s.prices ?? []).slice(0, 2), ...(s.free ?? []).slice(0, 1)].filter(Boolean).join(" | "), 240) } };
}
const doors = new Map(); // on-site pay doors to open read-only (waitlist, pricing interest, sign-up for a plan)
if (online && peersMode !== "only") for (const device of devices) {
  let b;
  try { b = await openBrowser({ device, blockSubmits: true }); }
  catch (e) { pages.push({ id: "*", device, verdict: "unknown", url: origin, prices: [], free: [], pay_controls: [], forms: [], error: `browser did not start: ${String(e.message ?? e).slice(0, 160)}` }); continue; }
  try {
    for (const page of pageList) {
      const r = await readPage(b, page, device);
      pages.push(r);
      for (const c of r.pay_controls) if (c.href && !c.offsite_checkout && c.href.startsWith(origin) && !doors.has(c.href.split("#")[0]) && !pageList.some((p) => new URL(p.url, origin).toString() === c.href.split("#")[0])) doors.set(c.href.split("#")[0], c.text);
    }
    // Follow on-site doors (GET only; the init script blocks every form submit).
    for (const [href, text] of [...doors].slice(0, 6)) {
      // A route that looks like it starts a payment is never loaded, and neither is one that
      // answers with a redirect to a hosted checkout (checked with a HEAD, redirects not followed).
      const skip = (why) => pages.push({ id: `door-skipped`, kind: "door", device, url: href, from_control: text, verdict: "not-opened", why, prices: [], free: [], pay_controls: [], forms: [] });
      if (PAY_PATH.test(new URL(href).pathname.slice(1))) { skip("looks like a payment route"); continue; }
      try {
        const h = await fetch(href, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(15000) });
        const loc = h.headers.get("location");
        if (loc && OFFSITE_CHECKOUT.test(new URL(loc, href).hostname)) { skip(`redirects to a hosted checkout (${new URL(loc, href).hostname})`); continue; }
      } catch { /* the browser load reports the failure */ }
      const r = await readPage(b, { id: `door-${new URL(href).pathname.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "root"}`, kind: "door", url: href }, device);
      const body = [r.title, r.h1, ...r.free, ...r.prices].join(" ");
      r.from_control = text;
      r.discloses_waitlist = WAITLIST_RE.test(body) || WAITLIST_RE.test(r.landed ?? "");
      pages.push(r);
    }
  } finally { b.stop(); }
}
for (const p of pages) for (const f of p.free) if (p.kind !== "door" && !promises.some((x) => x.quote === f)) promises.push({ quote: f, scope: null, source: `${p.url} rendered (${p.device})`, date });

// ---------- 3. disclosure ----------
const flags = [];
for (const p of pages.filter((x) => x.kind === "door")) {
  const hasPayForm = p.forms.some((f) => f.fields.length > 0);
  const pricedNearby = pages.some((q) => q.kind !== "door" && q.prices.length && q.pay_controls.some((c) => c.href?.split("#")[0] === p.url));
  if (hasPayForm && pricedNearby && !p.discloses_waitlist) flags.push({ page: p.url, device: p.device, flag: "possible fake checkout: a priced page leads to a form that doesn't say it's a waitlist or price-interest page" });
}
for (const p of pages) for (const c of p.pay_controls.filter((x) => x.offsite_checkout)) flags.push({ page: p.url, device: p.device, flag: `live checkout link to ${c.host} ("${c.text}"), recorded, not opened` });

// ---------- 4. signals from every other block ----------
const sig = [];
const put = (path, value, note) => { if (value !== undefined && value !== null) sig.push({ path, value, note }); };
put("type", L.type);
if (L.agent) {
  put("agent.scores", L.agent.scores ?? null);
  put("agent.endpoints", (L.agent.endpoints ?? []).map((e) => e.url));
  put("agent.usage.cmd", L.agent.usage?.cmd, "real agent call volume by tool and client; the cost and metering basis");
}
if (L.conversion) {
  put("conversion.jobs", L.conversion.jobs ?? L.conversion.baseline?.jobs, "cro's first-win jobs: where a stranger gets a concrete result");
  put("conversion.min_sample", L.conversion.min_sample);
}
if (L.plg) {
  put("plg.surfaces", (L.plg.surfaces ?? []).map((s) => `${s.id} (${s.kind})`), "shared outputs other people open");
  const pc = latestSibling(id, /^plg-counts-.*\.json$/);
  if (pc?.data) put(`presence/${id}/${pc.file}`, Object.fromEntries(Object.entries(pc.data.metrics ?? {}).map(([k, v]) => [k, v?.value ?? v?.count ?? null])), "external opens of shared outputs");
}
if (L.out) put("out.status", L.out.status, L.out.reason ?? null);
put("ret", L.ret ? { mode: L.ret.mode, core_repeat_job: L.ret.core_repeat_job } : "absent", L.ret ? "reliance on background work and what brings people back" : "ret block not built yet; skipped");
if (L.site) put("site.done", Object.entries(L.site).filter(([, v]) => v?.status === "done").map(([k]) => k));
if (L.items) put("items.done", Object.entries(L.items).filter(([, v]) => v?.status === "done").map(([k]) => k));
put("prompts", (L.prompts ?? []).slice(0, 12), "what people ask AI; demand mon can price against");
put("competitors", L.competitors);

// ---------- 5. rivals ----------
const peers = [];
if (online && peersMode !== "off" && (M.peers ?? []).length) {
  let b = null;
  try { b = await openBrowser({ device: "desktop", blockSubmits: true }); } catch (e) { peers.push({ name: "*", verdict: "unknown", why: `browser did not start: ${String(e.message ?? e).slice(0, 160)}` }); }
  if (b) try {
    for (const peer of M.peers) {
      const r = await readPage(b, { id: `peer-${String(peer.name ?? peer.url ?? "peer").toLowerCase().replace(/\W+/g, "-")}`, kind: "peer", url: peer.url }, "desktop");
      const wb = await wayback(peer.url, from);
      let change = null;
      if (wb.status === "ok") {
        const old = await get(wb.earliest_url, { timeout: 40000 });
        if (old.ok) {
          const wasLines = htmlLines(old.body).filter((l) => PRICE_RE.test(l) && l.length < 200);
          const was = priceTokens(wasLines), now = priceTokens(r.prices);
          change = { since: wb.earliest, prices_gone: [...was].filter((x) => !now.has(x)), prices_new: [...now].filter((x) => !was.has(x)), lines_then: wasLines.slice(0, 15),
            note: "price amounts in the earliest capture's raw HTML against today's rendered page; a price drawn only by script can show as new" };
        } else change = { since: wb.earliest, status: "unknown", why: `snapshot ${old.status || old.error}` };
      }
      peers.push({ name: peer.name, url: peer.url, verdict: r.verdict, status: r.status, prices: r.prices, free: r.free, screenshot: r.screenshot, receipt: r.receipt, wayback: wb, change });
    }
  } finally { b.stop(); }
}

const out = { id, date, origin, online, devices, agents_md_head: agentsHead, promises, pages, flags, signals: sig, peers,
  notes: ["Pay controls are found and never clicked. Off-site checkout links are never opened. Every form submit is blocked.", "A 403 or 429 to this browser is 'unknown', not dead."] };
const file = writeRun(id, "mon", "readiness", out);
console.log(`${id} mon readiness ${date}  ${origin}`);
if (!online) console.log(`  network error: ${origin} did not answer (${pre.error}); no page or peer was loaded`);
console.log(`  promises found: ${promises.length} (${promises.filter((p) => p.kind !== "money-rule").length} free-type)${repo ? "" : "; no local checkout in projects.json, so AGENTS.md was not read"}`);
for (const p of pages) console.log(`  ${p.verdict.padEnd(7)} ${p.device.padEnd(7)} ${p.url}  ${p.status ?? "?"}  prices ${p.prices.length}  pay controls ${p.pay_controls.length}${p.kind === "door" ? `  waitlist-disclosed ${p.discloses_waitlist}` : ""}${p.error ? `  ${p.error}` : ""}`);
for (const f of flags) console.log(`  FLAG ${f.flag} (${f.page}, ${f.device})`);
for (const p of peers) console.log(`  peer ${p.name.padEnd(18)} ${p.verdict}  prices ${p.prices?.length ?? 0}  wayback ${p.wayback?.status ?? "-"} ${p.wayback?.capture_days ?? ""}${p.change?.prices_gone ? `  since ${p.change.since.slice(0, 8)}: gone [${p.change.prices_gone.join(" ")}] new [${p.change.prices_new.join(" ")}]` : ""}${p.why ? `  ${p.why}` : ""}`);
console.log(`wrote ${file}`);
