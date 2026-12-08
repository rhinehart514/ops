// What mon adds to the shared libs: money counts from Stripe (a read-only restricted key,
// never printed), buyer conversations the owner logs by hand, one `collect` over every mon
// metric, and the page reader, Wayback history and price-token helpers the readiness check uses.
//
// A mon metric names a source in the ledger's `sources` (top level, or mon.sources), like
// every skill's. Besides the shared kinds (lib/sources.mjs: gcloud-logging, access-log,
// firestore, ga4, sql, json, monitoring, log-file) mon reads two of its own:
//   stripe         config: key_env (the env var holding a restricted read-only key). Step:
//                  stat = revenue | charges | refunds | checkout_started | checkout_completed |
//                  active_subscriptions | new_subscriptions | upgrades | downgrades
//   conversations  $OPS_HOME/presence/<id>/config/conversations.json, { entries: [{ date, kind,
//                  segment }] } with no names; step: kind, segment
// Aggregates only: no customer names, emails, ids or per-customer amounts reach a file.
import { readFileSync } from "node:fs";
import { DAY, envValue, mask, configFile, get } from "../../../lib/ops.mjs";
import { context, measure, kindOf } from "../../../lib/sources.mjs";

// ---------- stripe ----------
async function stripeList(key, path, params) {
  const rows = []; let after = null;
  for (let page = 0; page < 200; page++) {
    const q = new URLSearchParams({ limit: "100", ...params, ...(after ? { starting_after: after } : {}) });
    const r = await fetch(`https://api.stripe.com/v1/${path}?${q}`, { headers: { authorization: `Bearer ${key}`, "stripe-version": "2024-06-20" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { const t = await r.text(); throw new Error(`stripe ${path} ${r.status} ${mask(t).slice(0, 160)}`); }
    const j = await r.json();
    rows.push(...j.data);
    if (!j.has_more || !j.data.length) break;
    after = j.data.at(-1).id;
  }
  return rows;
}
const itemsTotal = (items) => (items?.data ?? []).reduce((s, i) => s + (i.price?.unit_amount ?? 0) * (i.quantity ?? 1), 0);
async function stripeStat(key, stat, since, until) {
  const created = { "created[gte]": String(Math.floor(since / 1000)), "created[lt]": String(Math.floor(until / 1000)) };
  const byCur = (rows, f) => rows.reduce((m, r) => { m[r.currency] = (m[r.currency] ?? 0) + f(r); return m; }, {});
  switch (stat) {
    case "charges": case "revenue": case "refunds": {
      const ch = (await stripeList(key, "charges", created)).filter((c) => c.status === "succeeded");
      if (stat === "charges") return { value: ch.length };
      if (stat === "refunds") return { value: ch.filter((c) => c.amount_refunded > 0).length, amount_minor: byCur(ch, (c) => c.amount_refunded) };
      const net = byCur(ch, (c) => c.amount - c.amount_refunded);
      return { value: Object.values(net).reduce((a, b) => a + b, 0) / 100, amount_minor: net, note: "net of refunds, before Stripe fees; summed across currencies only if there is one" };
    }
    case "checkout_started": return { value: (await stripeList(key, "checkout/sessions", created)).length };
    case "checkout_completed": return { value: (await stripeList(key, "checkout/sessions", { ...created, status: "complete" })).length };
    case "active_subscriptions": return { value: (await stripeList(key, "subscriptions", { status: "active" })).length, note: "point in time (now), not windowed" };
    case "new_subscriptions": return { value: (await stripeList(key, "subscriptions", { ...created, status: "all" })).length };
    case "upgrades": case "downgrades": {
      if (Date.now() - since > 30 * DAY) return { value: null, status: "partial", note: "Stripe keeps events for 30 days; the window starts earlier" };
      const ev = await stripeList(key, "events", { ...created, type: "customer.subscription.updated" });
      let up = 0, down = 0;
      for (const e of ev) {
        const prev = e.data.previous_attributes?.items;
        if (!prev) continue;
        const now = itemsTotal(e.data.object.items), was = itemsTotal(prev);
        if (now > was) up++; else if (now < was) down++;
      }
      return { value: stat === "upgrades" ? up : down };
    }
    default: throw new Error(`unknown stripe stat ${stat}`);
  }
}

function conversationCount(id, m, since, until) {
  const p = configFile(id, "conversations.json");
  if (!p) return { value: 0, status: "empty", note: "no conversations logged yet ($OPS_HOME/presence/<id>/config/conversations.json)" };
  const rows = JSON.parse(readFileSync(p, "utf8")).entries ?? [];
  return { value: rows.filter((r) => (!m.kind || r.kind === m.kind) && (!m.segment || r.segment === m.segment) && Date.parse(r.date) >= since && Date.parse(r.date) < until).length };
}

// Every mon metric (or `only` those ids) for one window: { <id>: { source, value, status, note } }.
export async function collect(L, { id = null, since, until, only = null } = {}) {
  const M = L.mon ?? {};
  const ctx = context(L, M);
  const out = {};
  for (const m of (M.metrics ?? []).filter((x) => !only || only.has(x.id))) {
    const kind = m.source === "missing" ? "missing" : ctx.S[m.source]?.kind ?? m.source;
    let r;
    try {
      if (kind === "missing") r = { value: null, status: "missing", note: m.why };
      else if (kind === "stripe") {
        const env = ctx.S[m.source]?.key_env;
        const key = envValue(env);
        r = !key ? { value: null, status: "missing", note: `not configured: no restricted key in ${env ?? "(sources.<name>.key_env not set)"} (environment or $OPS_HOME/.env)` } : await stripeStat(key, m.stat, since, until);
      } else if (kind === "conversations") r = conversationCount(id ?? L.id, m, since, until);
      else {
        const before = ctx.missing.length;
        const x = await measure(ctx, m, { from: since, to: until }, { excludeSelf: true });
        if (x == null) { const g = ctx.missing.slice(before)[0]; r = { value: null, status: /^not configured|^no token|^no Google|^no access log|^no log folder/.test(g?.why ?? "") ? "missing" : "error", note: g ? `${g.why}. Fix: ${g.fix}` : `${kindOf(ctx.S, m.source)}: no result` }; }
        else r = { value: x.count ?? null, status: x.status === "out-of-retention" || x.status === "partial" ? x.status : x.count == null ? "error" : "ok", note: x.note ?? (x.truncated ? "hit the read limit; a floor" : undefined) };
      }
    } catch (e) { r = { value: null, status: "error", note: mask(String(e.message)).slice(0, 240) }; }
    out[m.id] = { source: m.source, label: m.label ?? null, status: r.status ?? "ok", ...r };
  }
  return out;
}

// ---------- reading pay pages ----------
// What a person sees on a page: prices, plan names, free promises, and every control that leads
// to paying, found but never clicked. A function's source, for the shared browser's eval.
export const PAGE_READ = `() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const text = ((document.body && document.body.innerText) || "").replace(/[ \\t]+/g, " ");
  const lines = text.split(/\\n+/).map((l) => l.trim()).filter(Boolean);
  const PRICE = /([$€£]\\s?\\d[\\d,]*(?:\\.\\d{2})?(?:\\s?(?:\\/|per)\\s?[a-z]+(?:\\s[a-z]+)?)?)/i;
  const FREE = /\\b(free|no charge|no cost|never charge|at no cost|free forever)\\b/i;
  const PAYCTA = /\\b(buy|subscribe|upgrade|checkout|check out|start (a )?(free )?trial|get started|choose|select plan|go pro|pay|purchase|join waitlist|waitlist|book a demo|contact sales|talk to (us|sales)|request access|pricing)\\b/i;
  const prices = lines.filter((l) => PRICE.test(l) && l.length < 220).slice(0, 40);
  const free = lines.filter((l) => FREE.test(l) && l.length < 300).slice(0, 40);
  const ctas = [...document.querySelectorAll("a[href],button,[role=button],input[type=submit]")].filter(vis).map((el) => {
    const t = (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().replace(/\\s+/g, " ").slice(0, 80);
    const href = el.getAttribute("href");
    let abs = null; try { abs = href ? new URL(href, location.href).href : null; } catch {}
    const r = el.getBoundingClientRect();
    return { text: t, href: abs, tag: el.tagName.toLowerCase(), form_action: (el.form && el.form.action) || null, above_fold: r.top < innerHeight };
  }).filter((c) => c.text && !(c.href && c.href.split("#")[0] === location.href.split("#")[0] && c.href.includes("#")))
    .filter((c) => PAYCTA.test(c.text) || /checkout|billing|stripe|subscribe|upgrade|waitlist|pay\\b/i.test(c.href || ""));
  const forms = [...document.querySelectorAll("form")].filter(vis).map((f) => ({ action: f.action || null, method: (f.method || "get").toLowerCase(),
    fields: [...f.querySelectorAll("input,select,textarea")].filter((i) => vis(i) && i.type !== "hidden").map((i) => i.type || i.tagName.toLowerCase()) }));
  return { url: location.href, title: document.title, h1: (document.querySelector("h1") || {}).innerText || null,
    text_chars: text.length, prices, free, ctas: ctas.slice(0, 30), forms: forms.slice(0, 10),
    stripe_js: [...document.scripts].some((s) => /js\\.stripe\\.com/.test(s.src)),
    errors: (window.__opsErrors || []).slice(0, 10) };
}`;

// Wayback history of a URL: distinct capture days since `from`, the earliest and the latest capture.
// The CDX API caps rows per query, so the earliest and latest come from their own queries.
export async function wayback(url, from = "2025") {
  const base = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}&output=json&from=${from}&filter=statuscode:200`;
  const q = async (extra) => { const r = await get(base + extra, { timeout: 45000 }); if (!r.ok) return { err: `cdx ${r.status || r.error}` }; try { return { rows: JSON.parse(r.body || "[]").slice(1) }; } catch { return { err: "cdx not json" }; } };
  const first = await q("&limit=1");
  if (first.err) return { status: "unknown", why: first.err };
  if (!first.rows.length) return { status: "none", captures: 0 };
  const last = await q("&limit=-1");
  const days = await q("&collapse=timestamp:8&fl=timestamp&limit=5000");
  const e = first.rows[0], l = last.rows?.[0] ?? e;
  return { status: "ok", capture_days: days.rows?.length ?? null, earliest: e[1], latest: l[1],
    earliest_url: `https://web.archive.org/web/${e[1]}id_/${e[2]}`, latest_url: `https://web.archive.org/web/${l[1]}/${l[2]}` };
}
// Price amounts in a set of lines, normalized ("$1,490" -> "$1490"), so a format change isn't a price change.
export const priceTokens = (lines) => new Set(lines.flatMap((l) => (String(l).match(/[$€£]\s?\d[\d,]*(?:\.\d{2})?/g) ?? []).map((t) => t.replace(/[\s,]/g, "").replace(/\.00$/, ""))));
export const htmlLines = (html) => String(html).replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, "\n")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
export const PRICE_RE = /[$€£]\s?\d[\d,]*(?:\.\d{2})?/;
