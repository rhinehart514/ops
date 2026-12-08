#!/usr/bin/env node
// Recipient check: what a person sees when someone sends them a link to the product.
// Two parts, both from the outside, no product source read:
//   1. Link previews. Fetch each URL as Slackbot-LinkExpanding, LinkedInBot and
//      Twitterbot: status and redirects, og:title, og:image (fetched, must be image/*),
//      twitter:card, robots. A 401/403/429/503 to a bot is "unknown", not dead.
//   2. Cold open. The family's cold browser (lib/browser.mjs: system Chrome, a fresh
//      profile, never the owner's windows), driven by this script with no model, opens
//      the link on desktop and on a phone: no redirect to sign-in, no page errors,
//      visible content, and the page's call to action found, clicked and landing.
// Every surface gets a dated receipt: an excerpt of its tags and text, and a screenshot.
//
// Surfaces come from the ledger: plg.surfaces (ours) and plg.peers (other products).
// Private link shapes have no URL until the owner adds a sample_url; they are reported
// as "needs the owner's sample link" and never guessed or created.
//
// Usage: node recipient.mjs <id> [--only=a,b] [--devices=desktop,phone] [--peers=on|off|only]
//                           [--bots=on|off] [--browser=on|off]
import { join } from "node:path";
import { args, stop, readLedger, originOf, writeRun, marker, runId, PRESENCE, today } from "../../../lib/ops.mjs";
import { openBrowser, PAGE_STATE, DEVICES, isCheckout } from "../../../lib/browser.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: recipient.mjs <id> [--only=a,b] [--devices=desktop,phone] [--peers=on|off|only] [--bots=on|off] [--browser=on|off]");
const L = readLedger(id);
if (!L.plg) stop("not configured: the ledger has no plg block; create it first (see the plg skill)", 0);
const origin = originOf(L);
const only = list("only");
const peersMode = String(flag("peers", "on"));
const botsOn = flag("bots", "on") !== "off";
const browserOn = flag("browser", "on") !== "off";
const devices = String(flag("devices", "desktop,phone")).split(",").map((s) => s.trim()).filter((d) => DEVICES[d]);
const date = today();
const outbound = L.plg.outbound_path ?? L.conversion?.outbound_path ?? null;

const BOTS = {
  slack: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  linkedin: "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  twitter: "Twitterbot/1.0",
};
const BLOCKED = new Set([401, 403, 429, 503]);
const SIGNIN = /\/(sign-?in|log-?in|auth|sso)(\/|$|\?)|accounts\.google\.com|github\.com\/login/i;
const ERROR_PAGE = new RegExp(L.plg.error_pattern ?? L.conversion?.crash_pattern ?? "Something went wrong|Application error|This page could not be found|Page not found|404 ?[-|:]? ?Not Found|Internal Server Error", "i");

const surfaces = [
  ...(peersMode === "only" ? [] : (L.plg.surfaces ?? []).map((s) => ({ ...s, owner: "ours" }))),
  ...(peersMode === "off" ? [] : (L.plg.peers ?? []).filter((p) => p.url).map((p) => ({ ...p, kind: "peer", owner: "peer" }))),
].filter((s) => !only || only.has(s.id));
if (!surfaces.length) stop("not configured: no plg.surfaces or plg.peers to check", 0);

// ---------- link previews ----------
const decode = (s) => s?.replace(/&amp;/g, "&").replace(/&#x2F;|&#47;/g, "/").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key.replace(/[:.]/g, "\\$&")}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "") : null;
}
async function fetchAs(url, ua, max = 6) {
  const chain = [];
  let cur = url;
  for (let i = 0; i < max; i++) {
    const r = await fetch(cur, { redirect: "manual", headers: { "user-agent": ua, accept: "text/html,application/xhtml+xml,*/*" }, signal: AbortSignal.timeout(25000) });
    chain.push({ status: r.status, url: cur });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).toString(); continue; }
    return { res: r, chain, final: cur };
  }
  return { res: null, chain, final: cur };
}
async function preview(url, ua) {
  const t0 = Date.now();
  try {
    const { res, chain, final } = await fetchAs(url, ua);
    if (!res) return { verdict: "fail", why: "too many redirects", chain };
    const status = res.status;
    const html = (await res.text()).slice(0, 600_000);
    const out = { status, ms: Date.now() - t0, chain: chain.length > 1 ? chain.map((c) => `${c.status} ${c.url}`) : undefined, final: final !== url ? final : undefined,
      to_signin: SIGNIN.test(final),
      og_title: meta(html, "og:title"), og_description: meta(html, "og:description")?.slice(0, 200) ?? null, og_image: meta(html, "og:image"),
      twitter_card: meta(html, "twitter:card"), twitter_image: meta(html, "twitter:image"), robots: meta(html, "robots"), x_robots: res.headers.get("x-robots-tag") };
    if (BLOCKED.has(status)) return { ...out, verdict: "unknown", why: `${status} to this bot; sites block bot user agents from some addresses, so check by hand` };
    if (out.og_image) {
      try {
        const ir = await fetch(new URL(out.og_image, final).toString(), { headers: { "user-agent": ua }, signal: AbortSignal.timeout(25000) });
        const buf = Buffer.from(await ir.arrayBuffer());
        out.image = { status: ir.status, type: ir.headers.get("content-type"), bytes: buf.length };
      } catch (e) { out.image = { status: null, error: String(e.message).slice(0, 120) }; }
    }
    const fails = [];
    if (status !== 200) fails.push(`status ${status}`);
    if (out.to_signin) fails.push("redirects to sign-in");
    if (!out.og_title) fails.push("no og:title");
    if (!out.og_image) fails.push("no og:image");
    else if (!/^image\//.test(out.image?.type ?? "")) fails.push(`og:image is ${out.image?.status ?? "unreachable"} ${out.image?.type ?? ""}`.trim());
    if (!out.twitter_card) fails.push("no twitter:card");
    return { ...out, verdict: fails.length ? "fail" : "pass", fails };
  } catch (e) {
    return { verdict: "unknown", why: `fetch failed: ${String(e.cause?.code ?? e.message).slice(0, 160)}` };
  }
}

// ---------- cold open ----------
// Marks the first visible link or button whose text, label or address matches the surface's CTA pattern.
const markCta = (pattern) => `() => {
  const re = new RegExp(${JSON.stringify(pattern)}, "i");
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  // Visible text or label first, the address only as a fallback; inside main before the whole page,
  // so the site nav never stands in for the page's own next step.
  const els = (root) => [...root.querySelectorAll("a[href],button,[role=button]")].filter(vis);
  const byText = (el) => re.test((el.innerText || "").trim()) || re.test(el.getAttribute("aria-label") || "");
  const byHref = (el) => re.test(el.getAttribute("href") || "");
  const main = document.querySelector("main");
  const roots = main ? [main, document] : [document];
  const hit = roots.map((r) => els(r).find(byText)).find(Boolean) || roots.map((r) => els(r).find(byHref)).find(Boolean);
  if (!hit) return { found: false };
  hit.setAttribute("data-ops-cta", "1");
  const r = hit.getBoundingClientRect();
  const href = hit.getAttribute("href");
  const file = !!href && (hit.hasAttribute("download") || /\\.(csv|json|pdf|zip|xlsx|ics|txt)(\\?|$)/i.test(href));
  return { found: true, text: (hit.innerText || hit.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 80), href, abs: href ? new URL(href, location.href).href : null,
    above_fold: r.top < innerHeight, download: file, new_tab: hit.getAttribute("target") === "_blank" };
}`;
const strip = ({ body_text, ...s }) => s;

async function coldOpen(b, surface, url, shotDir) {
  const nav = await b.goto(url, { settleMs: Math.min(30, surface.wait_s ?? 2) * 1000 });
  if (!nav.ok) return { verdict: "unknown", fails: [`navigate failed: ${String(nav.error).slice(0, 160)}`] };
  const s = (await b.eval(PAGE_STATE)) ?? {};
  const shot = join(shotDir, `${surface.id}-${b.device}.jpeg`);
  const saved = await b.screenshot(shot);
  const fails = [];
  const landed = s.url ?? "";
  if (SIGNIN.test(landed) && !surface.signin_ok) fails.push(`redirected to sign-in (${landed})`);
  const status = nav.status ?? s.status;
  if (status && status >= 400) fails.push(`status ${status}`);
  const minText = surface.min_text ?? 80;
  if ((s.text_chars ?? 0) < minText) fails.push(`little visible content (${s.text_chars ?? 0} characters, floor ${minText})`);
  if (ERROR_PAGE.test(`${s.title} ${s.h1} ${s.excerpt}`)) fails.push("error page");
  const pageErrors = (s.errors ?? []).filter((e) => e.kind === "error" || e.kind === "rejection");
  if (pageErrors.length) fails.push(`${pageErrors.length} page error(s)`);
  let cta = null;
  if (surface.cta) {
    cta = (await b.eval(markCta(surface.cta))) ?? { found: false };
    if (!cta.found) fails.push(`no visible call to action matching /${surface.cta}/`);
    else if (cta.abs && isCheckout(cta.abs)) {
      // Never click or fetch a payment route: it can open a real checkout session.
      cta.checkout = true; cta.ok = null; cta.note = "leads to a payment route; found, not followed";
    }
    else if ((cta.download || cta.new_tab) && cta.abs && !(outbound && new RegExp(outbound).test(new URL(cta.abs).pathname))) {
      // A download or a new tab doesn't move this page. Check the target answers instead of clicking.
      try {
        const r = await fetch(cta.abs, { redirect: "follow", signal: AbortSignal.timeout(25000) });
        cta.landed = r.url; cta.target_status = r.status; cta.target_type = r.headers.get("content-type");
        await r.body?.cancel();
        cta.ok = r.status < 400;
        if (!cta.ok) fails.push(`${cta.download ? "download" : "new-tab link"} answers ${r.status}`);
      } catch (e) { cta.ok = false; fails.push(`${cta.download ? "download" : "new-tab link"} failed: ${String(e.message).slice(0, 100)}`); }
    } else {
      const c = await b.click("[data-ops-cta]");
      const after = (await b.eval(PAGE_STATE)) ?? {};
      cta.clicked = c.ok;
      cta.landed = after.url ?? null;
      cta.landed_title = after.title ?? null;
      cta.moved = !!after.url && after.url !== landed;
      const outside = /^about:blank#ops-reached/.test(after.url ?? "");
      const bad = !c.ok ? `click failed: ${String(c.error).slice(0, 120)}`
        : !cta.moved && !surface.cta_in_place ? "click did not go anywhere"
        : !outside && ERROR_PAGE.test(`${after.title} ${after.h1} ${after.excerpt}`) ? "call to action lands on an error page"
        : surface.cta_expect && !new RegExp(surface.cta_expect, "i").test(after.url ?? "") ? `landed on ${after.url}, expected /${surface.cta_expect}/`
        : null;
      if (bad) fails.push(bad);
      cta.ok = !bad;
      const ctaErrors = (after.errors ?? []).filter((e) => e.kind === "error" || e.kind === "rejection").length - (outside ? 0 : pageErrors.length);
      if (!outside && ctaErrors > 0) fails.push(`${ctaErrors} page error(s) after the click`);
    }
  }
  return { verdict: fails.length ? "fail" : "pass", fails, landed, title: s.title, h1: s.h1, excerpt: s.excerpt, text_chars: s.text_chars, ttfb_ms: s.ttfb_ms,
    first_screen_ctas: s.first_screen_ctas, errors: s.errors, cta, screenshot: saved ? shot.replace(PRESENCE + "/", "") : null };
}

// ---------- run ----------
const RUN_ID = runId("plg");
const shotDir = join(PRESENCE, id, `plg-shots-${date}`);
const results = [];
// The site-wide default card, so a page that only repeats it is flagged as generic.
let homeCard = null;
const ours = surfaces.some((s) => s.owner === "ours");
if (botsOn && ours) { const h = await preview(`${origin}/`, BOTS.slack); homeCard = { og_title: h.og_title ?? null, og_image: h.og_image ?? null }; }

if (ours) await marker(origin, RUN_ID, "start");
for (const s of surfaces) {
  const url = s.sample_url ?? (s.url ? new URL(s.url, origin).toString() : null);
  const row = { id: s.id, owner: s.owner, kind: s.kind, product: s.product, url, checked: date };
  if (!url) { results.push({ ...row, verdict: "needs the owner's sample link", shape: s.shape, note: s.note }); continue; }
  if (botsOn) {
    row.previews = {};
    for (const [bot, ua] of Object.entries(BOTS)) row.previews[bot] = await preview(url, ua);
    const p = row.previews.slack;
    if (homeCard?.og_image && s.owner === "ours" && p?.og_image === homeCard.og_image) row.generic_image = true;
    if (homeCard?.og_title && s.owner === "ours" && p?.og_title === homeCard.og_title) row.generic_title = true;
  }
  // A private sample link opened in a browser can register as an open on the owner's side. Previews only.
  if (browserOn && s.kind !== "private") {
    row.open = {};
    for (const d of devices) {
      let b = null;
      try { b = await openBrowser({ device: d, outbound, blockSubmits: true }); row.open[d] = await coldOpen(b, s, url, shotDir); }
      catch (e) { row.open[d] = { verdict: "unknown", fails: [`browser failed: ${String(e.message).slice(0, 160)}`] }; }
      finally { b?.stop(); }
    }
  }
  const verdicts = [...Object.values(row.previews ?? {}), ...Object.values(row.open ?? {})].map((x) => x.verdict);
  row.verdict = verdicts.includes("fail") ? "fail" : verdicts.includes("unknown") || !verdicts.length ? "unknown" : "pass";
  results.push(row);
  process.stderr.write(`${row.verdict.toUpperCase().padEnd(7)} ${String(s.owner ?? "?").padEnd(4)} ${s.id}${row.generic_image ? "  (site-wide card image)" : ""}\n`);
}
if (ours) await marker(origin, RUN_ID, "end");

const out = { id, date, run_id: RUN_ID, origin, bots: botsOn ? Object.keys(BOTS) : [], devices: browserOn ? devices : [], home_card: homeCard, results };
const file = writeRun(id, "plg", "recipient", out);
console.log(`\n${id} recipient check ${date}  (${results.length} surfaces; bots ${out.bots.join(", ") || "off"}; browser ${out.devices.join("+") || "off"})`);
for (const r of results) {
  const pv = r.previews ? Object.entries(r.previews).map(([b, p]) => `${b} ${p.verdict}`).join(", ") : "";
  const op = r.open ? Object.entries(r.open).map(([d, o]) => `${d} ${o.verdict}`).join(", ") : "";
  console.log(`  ${String(r.verdict).padEnd(30)} ${String(r.owner ?? "?").padEnd(4)} ${String(r.id ?? "?").padEnd(24)} ${[pv, op].filter(Boolean).join(" | ")}${r.generic_image ? "  site-wide image" : ""}${r.generic_title ? "  site-wide title" : ""}`);
  for (const x of [...Object.entries(r.previews ?? {}), ...Object.entries(r.open ?? {})]) if (x[1].fails?.length || x[1].why) console.log(`      ${x[0]}: ${x[1].fails?.join("; ") || x[1].why}`);
}
console.log(`wrote ${file}`);
