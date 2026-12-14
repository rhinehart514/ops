#!/usr/bin/env node
// Scouts: one per signal type. Each is cheap and repeatable and writes only dated,
// sourced evidence (URL, short quote, date seen), never messages. Accounts are
// organizations; nothing about a private person is stored. Warm scouts (what the
// other skills saw) always run; cold web scouts run when `out.scouts.<name>.enabled`.
//
// Writes $OPS_HOME/presence/<id>/out-evidence-<date>.json (evidence, seeds, per-scout
// status with the sources checked). Snapshots for change scouts live next to it
// (out-stack.json, out-directory.json). Never contacts anyone.
//
// Usage: node scout.mjs <id> [--only=a,b] [--limit=40]
import { readFileSync, existsSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import crypto from "node:crypto";
import { args, stop, readLedger, writeRun, latestRun, latestSibling, get, getJSON, text, domainOf, quote, scrub, pool, PRESENCE, REPORTS, DAY, today, originOf } from "../../../lib/ops.mjs";

// Directory pages: the account key is the first capture of `key_pattern` on the URL (default:
// the whole URL), and the name is the first capture of `name_pattern` (default: the last path
// segment, dashes to spaces).
const dirKey = (cfg, u) => `${cfg.key_prefix ?? "dir"}:${(cfg.key_pattern ? u.match(new RegExp(cfg.key_pattern))?.[1] : null) ?? u}`;
const dirName = (cfg, u) => (cfg.name_pattern ? u.match(new RegExp(cfg.name_pattern))?.[1] : null) ?? decodeURIComponent(u.replace(/\/$/, "").split("/").pop() ?? "").replace(/[-_]/g, " ");

const { id, flag, list } = args();
if (!id) stop("usage: scout.mjs <id> [--only=a,b] [--limit=40]");
const L = readLedger(id);
const O = L.out;
if (!O) stop("not configured: the ledger has no out block; run readiness.mjs and create it (see the out skill)", 0);
if (O.status === "n/a") stop(`out is n/a for ${id}: ${O.reason ?? "the product's rules forbid it"}`, 0);
const CFG = O.scouts ?? {};
const only = list("only");
const LIMIT = Number(flag("limit", "40"));
const now = Date.now();
const day = (t) => new Date(t).toISOString().slice(0, 10);
const hash = (...p) => crypto.createHash("sha1").update(p.join("|")).digest("hex").slice(0, 12);
mkdirSync(join(PRESENCE, id), { recursive: true });

const evidence = [];     // { id, scout, type, scope, source, account?, market?, url, quote, seen, found }
const seeds = new Map(); // key -> { key, name, domain, kind, from, url, markets, fit_notes }
const status = {};       // scout -> { status, checked: [], note, counts }
const ev = (e) => evidence.push({ id: hash(e.scout, e.account?.key ?? e.market?.key, e.url, e.seen), found: today(), ...e, quote: scrub(quote(e.quote, 220)) });
const seed = (s) => { if (!seeds.has(s.key)) seeds.set(s.key, s); return seeds.get(s.key); };
const prev = latestRun(id, "out", "accounts")?.data;
const fill = (tpl, row) => String(tpl ?? "").replace(/\{(\w+)\}/g, (_, k) => String(row[k] ?? "").trim());

// ======================= warm: the other skills' run files =======================
// seo: Search Console queries that name an organization we already track as an account.
// Reads the latest $OPS_HOME/reports/<date>/week.json and takes every { query, impressions }
// row under this product's section.
async function warmSeo() {
  const st = { checked: [], counts: {} };
  const dirs = existsSync(REPORTS) ? readdirSync(REPORTS).filter((d) => existsSync(join(REPORTS, d, "week.json"))).sort() : [];
  if (!dirs.length) return { ...st, status: "no-source", note: "no $OPS_HOME/reports/<date>/week.json from seo yet" };
  const d = dirs.at(-1);
  const week = JSON.parse(readFileSync(join(REPORTS, d, "week.json"), "utf8"));
  const section = week.sites?.[id] ?? week.projects?.[id] ?? week[id] ?? (Array.isArray(week.sites) ? week.sites.find((s) => s.id === id) : null);
  st.checked.push(`reports/${d}/week.json`);
  if (!section) return { ...st, status: "no-source", note: `week.json has no section for ${id}` };
  const qs = [];
  (function walk(o) { if (!o || typeof o !== "object") return; if (typeof o.query === "string") qs.push({ q: o.query, imp: o.impressions ?? 0 }); for (const v of Object.values(o)) walk(v); })(section);
  const names = [...(prev?.accounts ?? []).map((a) => ({ key: a.key, name: a.name })), ...[...seeds.values()].map((s) => ({ key: s.key, name: s.name }))].filter((n) => n.name && n.name.length >= 5);
  st.counts = { queries: qs.length, names: names.length };
  for (const { q, imp } of qs) for (const n of names) {
    const core = n.name.toLowerCase().replace(/\b(inc|llc|ltd|co|corp|the)\b\.?/g, "").trim();
    if (core.length >= 5 && q.toLowerCase().includes(core)) ev({ scout: "warm-seo", type: "searched-us", scope: "account", source: "gsc", account: { key: n.key, name: n.name }, url: `reports/${d}/week.json`, quote: `query "${q}" (${imp} impressions)`, seen: d });
  }
  return { ...st, status: "ok", note: "matched account names against Search Console queries" };
}
// aao: agent calls aggregated by client organization (never a person), when aao saves them.
async function warmAao() {
  if (!L.agent) return { status: "no-source", checked: ["ledger.agent"], note: "no agent block: the product has no MCP server in the family yet" };
  const usage = latestSibling(id, /^agent-usage-.*\.json$/);
  if (!usage) return { status: "no-source", checked: [`presence/${id}/agent-usage-*.json`], note: "aao saves no per-organization usage yet; when it writes agent-usage-<date>.json with an organizations aggregate (client organization, never a person), out reads it" };
  for (const o of usage.data?.organizations ?? []) if (o.domain && o.calls >= 3)
    ev({ scout: "warm-aao", type: "agent-usage", scope: "account", source: "aao", account: { key: o.domain, name: o.name ?? o.domain, domain: o.domain }, url: `presence/${id}/${usage.file}`, quote: `${o.calls} tool calls from this organization's agents`, seen: usage.data.date ?? today() });
  return { status: "ok", checked: [usage.file] };
}
// cro / plg: organizations whose people keep using or sharing the product, aggregate only.
async function warmCroPlg() {
  const checked = [], notes = [];
  for (const [skill, re] of [["cro", /^funnel-.*\.json$/], ["plg", /^plg-counts-.*\.json$/]]) {
    const f = latestSibling(id, re);
    checked.push(f ? f.file : `${skill}: none`);
    const orgs = f?.data?.organizations;
    if (!f) { notes.push(`${skill}: no run file`); continue; }
    if (!Array.isArray(orgs)) { notes.push(`${skill}: ${f.file} has no organizations aggregate`); continue; }
    for (const o of orgs) if (o.domain && (o.count ?? 0) >= (skill === "plg" ? 2 : 3))
      ev({ scout: `warm-${skill}`, type: skill === "plg" ? "shares-us" : "uses-us", scope: "account", source: skill, account: { key: o.domain, name: o.name ?? o.domain, domain: o.domain }, url: `presence/${id}/${f.file}`, quote: `${o.count} ${skill === "plg" ? "shared links opened" : "sessions"} from this organization (aggregate)`, seen: f.data.date ?? today() });
  }
  return { status: notes.length === 2 ? "no-source" : "ok", checked, note: notes.join("; ") };
}

// ======================= cold: seeds =======================
// A public page that lists organizations (a partner directory, a member list): each
// detail page (`detail_pattern`) links the organization's own site.
async function pageSeed(cfg) {
  if (!cfg.url || !cfg.detail_pattern) return { status: "not configured", checked: [], note: "page-seed needs url and detail_pattern" };
  const st = { checked: [cfg.url], counts: {} };
  const r = await get(cfg.url);
  if (!r.ok) return { ...st, status: r.status === 403 ? "unknown" : "failed", note: `${cfg.url} answered ${r.status || r.error}` };
  const re = new RegExp(cfg.detail_pattern, "g");
  const links = [...new Set([...r.body.matchAll(re)].map((m) => new URL(m[0].replace(/^href="|"$/g, ""), cfg.url).href))].slice(0, cfg.max ?? 200);
  st.counts.listed = links.length;
  const host = domainOf(cfg.url);
  const skip = new RegExp(cfg.skip_hosts ?? "github\\.com|linkedin\\.com|x\\.com|twitter\\.com|instagram\\.com|youtube\\.com|facebook\\.com|tiktok\\.com");
  await pool(links, 6, async (u) => {
    const d = await get(u);
    if (!d.ok) return;
    const site = [...d.body.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).find((h) => domainOf(h) !== host && !domainOf(h)?.endsWith(`.${host}`) && !skip.test(h));
    const name = (d.body.match(/<title>([^<|–-]+)/)?.[1] ?? u.split("/").pop()).trim();
    const tier = cfg.tier_pattern ? (text(d.body).match(new RegExp(cfg.tier_pattern))?.[0] ?? null) : null;
    if (site) seed({ key: domainOf(site), name, domain: domainOf(site), kind: cfg.kind ?? "organization", from: "page-seed", url: u, markets: cfg.markets ?? [], fit_notes: tier ? [tier] : [] });
  });
  st.counts.seeded = [...seeds.values()].filter((s) => s.from === "page-seed").length;
  return { ...st, status: "ok" };
}

// Pages on the product's own directory (organizations it already lists, unclaimed), as
// seeds for a partner play: their pre-filled page is the proof. `pages` each with a url
// and the markets it covers; `link_pattern` matches an organization's page.
async function directorySeed(cfg) {
  if (!cfg.pages?.length || !cfg.link_pattern) return { status: "not configured", checked: [], note: "directory-seed needs pages and link_pattern" };
  const st = { checked: [], counts: { seeded: 0 } };
  for (const c of cfg.pages) {
    const r = await get(c.url); st.checked.push(c.url);
    if (!r.ok) continue;
    const links = [...new Set([...r.body.matchAll(new RegExp(`href="(${cfg.link_pattern})"`, "g"))].map((m) => new URL(m[1], c.url).href))];
    for (const u of links) {
      const key = dirKey(cfg, u);
      seed({ key, name: dirName(cfg, u), domain: null, kind: cfg.kind ?? "organization", from: "directory-seed", url: u, page: u, markets: c.markets ?? [] });
    }
  }
  st.counts.seeded = [...seeds.values()].filter((x) => x.from === "directory-seed").length;
  return { ...st, status: "ok" };
}

// ======================= cold: account signals =======================
// Hiring for the job the product does, read from the organization's own careers page.
async function careers(cfg) {
  const st = { checked: [], counts: { sites: 0, hiring: 0 } };
  const list = [...seeds.values()].filter((s) => s.domain).slice(0, LIMIT);
  if (!cfg.role_pattern) return { ...st, status: "not configured", note: "careers needs role_pattern (the job titles that do the work the product does)" };
  const role = new RegExp(cfg.role_pattern, "i");
  await pool(list, 6, async (s) => {
    for (const p of cfg.paths ?? ["/careers", "/jobs", "/careers/", "/join-us", "/about/careers"]) {
      const r = await get(`https://${s.domain}${p}`, { timeout: 12000 });
      if (!r.ok || !/text\/html/.test(r.headers?.["content-type"] ?? "")) continue;
      if (domainOf(r.url) !== s.domain && !domainOf(r.url)?.endsWith(`.${s.domain}`)) continue;
      st.counts.sites++;
      // Quote only the role title, never the text around it: careers pages carry team members' names.
      const t = text(r.body);
      if (!/apply|open (roles|positions)|we('|’)re hiring|join (us|our team)|current openings|job openings/i.test(t)) break;
      const roles = [...t.matchAll(new RegExp(role.source, "gi"))].filter((m) => !/^\s*\(?closed|filled/i.test(t.slice(m.index + m[0].length, m.index + m[0].length + 12)));
      if (roles.length) { st.counts.hiring++; ev({ scout: "careers", type: "hiring", scope: "account", source: "careers-page", account: { key: s.key, name: s.name, domain: s.domain }, url: r.url, quote: `open role listed: ${[...new Set(roles.map((m) => m[0]))].slice(0, 3).join(", ")}`, seen: today() }); }
      break;
    }
  });
  st.checked.push(`${list.length} careers pages (${(cfg.paths ?? ["/careers", "/jobs"]).join(", ")})`);
  return { ...st, status: list.length ? "ok" : "no-seeds", note: list.length ? "" : "no seeds with a website; enable a seed scout first" };
}

// HN "Who is hiring?" comments (public Algolia API), for software products.
async function hnHiring(cfg) {
  const st = { checked: [], counts: {} };
  const s = await getJSON("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=5");
  if (!s.status) return { ...st, status: "failed", note: `network error: ${s.error}` };
  const story = s.json?.hits?.find((h) => /who is hiring/i.test(h.title));
  if (!story) return { ...st, status: "failed", note: "no Who is hiring story found" };
  st.checked.push(`news.ycombinator.com/item?id=${story.objectID} (${story.title})`);
  const must = (cfg.must ?? []).map((m) => new RegExp(m, "i"));
  const boards = /greenhouse|lever\.co|ashbyhq|workable|ycombinator|linkedin|notion|docs\.google|forms\.gle|wellfound|jobs\.|apply\./i;
  let seen = 0;
  for (const q of cfg.queries ?? []) {
    const r = await getJSON(`https://hn.algolia.com/api/v1/search?tags=comment,story_${story.objectID}&query=${encodeURIComponent(q)}&hitsPerPage=200`);
    for (const h of r.json?.hits ?? []) {
      const t = text(h.comment_text ?? ""); seen++;
      if (!must.every((re) => re.test(t.slice(0, 400)))) continue; // the company describes itself up top
      const company = t.split(/\s[|•–-]\s/)[0].trim().slice(0, 60);
      const url = (h.comment_text.match(/href="([^"]+)"/)?.[1] ?? "").replace(/&#x2F;/g, "/");
      const domain = url && !boards.test(url) ? domainOf(url) : null;
      const key = domain ?? `hn:${company.toLowerCase()}`;
      seed({ key, name: company, domain, kind: cfg.kind ?? "company", from: "hn-hiring", url: `https://news.ycombinator.com/item?id=${h.objectID}`, markets: [], fit_notes: [] });
      // The header line only (company | role | place), never the rest of the comment.
      ev({ scout: "hn-hiring", type: "hiring", scope: "account", source: "hn", account: { key, name: company, domain }, url: `https://news.ycombinator.com/item?id=${h.objectID}`, quote: t.split(/\s{2,}/)[0].slice(0, 140), seen: day(Date.parse(h.created_at)) });
    }
  }
  st.counts = { comments_read: seen, matched: evidence.filter((e) => e.scout === "hn-hiring").length };
  return { ...st, status: cfg.queries?.length ? "ok" : "not configured", note: cfg.queries?.length ? "" : "hn-hiring needs queries (and optionally must patterns)" };
}

// The organization's own site failing seo's kind of live checks (status, speed, title,
// description, indexability, sitemap, robots groups, preview-host canonical). A 403 from
// bot protection is unknown.
async function siteHealth(cfg) {
  const st = { checked: [], counts: { sites: 0, failing: 0, unknown: 0 } };
  const list = [...seeds.values()].filter((s) => s.domain).slice(0, LIMIT);
  const slowMs = cfg.slow_ms ?? 2500;
  await pool(list, 6, async (s) => {
    const a = await get(`https://${s.domain}/`, { timeout: 20000 });
    if (a.status === 403 || a.status === 429) { st.counts.unknown++; return; }
    st.counts.sites++;
    const b = a.ok ? await get(`https://${s.domain}/`, { timeout: 20000 }) : a;
    const ttfb = Math.min(a.ms, b.ms ?? a.ms);
    const issues = [];
    if (!a.ok) issues.push({ sev: 2, what: a.status ? `home page answers ${a.status}` : `home page unreachable (${a.error})` });
    else {
      const h = a.body;
      if (ttfb > slowMs) issues.push({ sev: ttfb > 2 * slowMs ? 2 : 1, what: `home page took ${(ttfb / 1000).toFixed(1)} s to respond (best of 2)` });
      if (!/<title>[^<]{3,}/i.test(h)) issues.push({ sev: 1, what: "no page title" });
      if (!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i.test(h) && !/<meta[^>]+content=["'][^"']{20,}["'][^>]+name=["']description/i.test(h)) issues.push({ sev: 1, what: "no meta description" });
      if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(h)) issues.push({ sev: 2, what: "home page says noindex" });
      if (text(h).length < 200) issues.push({ sev: 1, what: "home page has almost no text in its HTML (search and AI crawlers see an empty page)" });
      const sm = await get(`https://${s.domain}/sitemap.xml`, { timeout: 10000 });
      if (sm.status === 404) issues.push({ sev: 1, what: "no sitemap.xml" });
      const rb = await get(`https://${s.domain}/robots.txt`, { timeout: 10000 });
      if (rb.ok && robotsBlocksAll(rb.body)) issues.push({ sev: 2, what: "robots.txt blocks every crawler" });
      const og = h.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i)?.[1] ?? h.match(/property=["']og:url["'][^>]+content=["']([^"']+)/i)?.[1];
      if (og && /^https?:/.test(og) && domainOf(og) !== s.domain && /vercel\.app|netlify\.app|herokuapp|staging|preview|localhost|pages\.dev/i.test(og)) issues.push({ sev: 2, what: `canonical or og:url points to ${domainOf(og)}, a preview host, so shares and search credit go there` });
    }
    const score = issues.reduce((n, i) => n + i.sev, 0);
    if (score >= (cfg.min_score ?? 2)) {
      st.counts.failing++;
      ev({ scout: "site-health", type: "site-failing", scope: "account", source: "live-check", account: { key: s.key, name: s.name, domain: s.domain }, url: `https://${s.domain}/`, quote: issues.map((i) => i.what).join("; "), seen: today(), detail: { ttfb, status: a.status, issues: issues.map((i) => i.what) } });
    }
  });
  st.checked.push(`${st.counts.sites + st.counts.unknown} home pages, robots.txt, sitemap.xml`);
  return { ...st, status: list.length ? "ok" : "no-seeds" };
}

// robots.txt groups (RFC 9309): does the group for * disallow everything?
function robotsBlocksAll(body) {
  const groups = []; let g = null, lastUA = false;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
    const [k, ...v] = line.split(":"); const key = k.trim().toLowerCase(), val = v.join(":").trim();
    if (key === "user-agent") { if (!lastUA) { g = { agents: [], rules: [] }; groups.push(g); } g.agents.push(val.toLowerCase()); lastUA = true; }
    else { lastUA = false; if (g && (key === "allow" || key === "disallow")) g.rules.push([key, val]); }
  }
  const star = groups.find((x) => x.agents.includes("*"));
  return !!star && star.rules.some(([k, v]) => k === "disallow" && v === "/") && !star.rules.some(([k, v]) => k === "allow" && v.length > 0);
}

// Client sites an agency lists on its own work page, checked live. A broken client site
// is a signal about the agency, and fixing it is finished work to lead with.
async function portfolio(cfg) {
  const st = { checked: [], counts: { agencies: 0, client_sites: 0, failing: 0 } };
  const list = [...seeds.values()].filter((s) => s.domain && s.kind === (cfg.kind ?? "agency")).slice(0, LIMIT);
  const social = /linkedin|twitter|x\.com|instagram|facebook|youtube|vimeo|dribbble|behance|github|medium|clutch|awwwards|google|apple\.com|vercel|netlify|figma|tiktok|pinterest|calendly|hubspot|typeform|cdn\.|fonts\.|wa\.me|mailto|cookiebot|onetrust|shopify\.com$/i;
  const infra = /^(analytics|js|cdn|assets?|static|embed|api|cloud|app|portal|images?|img|media|files|fonts|track|go|links?|status|docs|help|support|login|auth|shop|store|blog|careers)\./i;
  await pool(list, 4, async (s) => {
    for (const p of cfg.paths ?? ["/work", "/projects", "/portfolio", "/case-studies", "/clients"]) {
      const r = await get(`https://${s.domain}${p}`, { timeout: 12000 });
      if (!r.ok || domainOf(r.url) !== s.domain) continue;
      st.counts.agencies++;
      // Only <a> links to a site's own root domain; <link>/<script> hosts and asset or app subdomains aren't client sites.
      const sites = [...new Set([...r.body.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"#?]+)/gi)].map((m) => domainOf(m[1]))
        .filter((d) => d && d !== s.domain && !d.endsWith(`.${s.domain}`) && !social.test(d) && !infra.test(d) && (d.split(".").length === 2 || /\.(co|com|org|net)\.[a-z]{2}$/.test(d))))].slice(0, cfg.per_agency ?? 6);
      for (const d of sites) {
        st.counts.client_sites++;
        const a = await get(`https://${d}/`, { timeout: 15000 });
        const gone = a.status === 0 && /ENOTFOUND/.test(a.error ?? "");
        if (a.status === 403 || a.status === 429 || (a.status === 0 && !gone)) continue;
        const issues = [];
        if (gone) issues.push("the domain no longer resolves");
        else if (a.status >= 500 || a.status === 404) issues.push(`home page answers ${a.status}`);
        else if (a.ok) {
          if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(a.body)) issues.push("home page says noindex");
          const og = a.body.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i)?.[1];
          if (og && /vercel\.app|netlify\.app|staging|preview|localhost|pages\.dev/i.test(og)) issues.push(`canonical points to ${domainOf(og)}`);
          // Only failures a person would call broken; a missing title on a client-rendered app isn't one.
        }
        if (issues.length) {
          st.counts.failing++;
          ev({ scout: "portfolio", type: "client-site-failing", scope: "account", source: "client-live-check", account: { key: s.key, name: s.name, domain: s.domain }, url: `https://${d}/`, quote: `client site listed on ${s.domain}${p}: ${issues.join("; ")}`, seen: today(), detail: { client_domain: d, listed_on: r.url, issues } });
        }
      }
      break;
    }
  });
  st.checked.push(`${st.counts.agencies} agency work pages, ${st.counts.client_sites} client sites`);
  return { ...st, status: list.length ? "ok" : "no-seeds" };
}

// Stack change: what serves the site now against the last snapshot.
async function stack() {
  const st = { checked: [], counts: { sites: 0, changed: 0 } };
  const path = join(PRESENCE, id, "out-stack.json");
  const before = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  const after = { ...before };
  const list = [...seeds.values()].filter((s) => s.domain).slice(0, LIMIT);
  await pool(list, 6, async (s) => {
    const r = await get(`https://${s.domain}/`, { timeout: 15000 });
    if (!r.ok) return;
    st.counts.sites++;
    const h = r.headers, b = r.body;
    const tags = [];
    if (h["x-vercel-id"] || /vercel/i.test(h.server ?? "")) tags.push("vercel");
    if (/netlify/i.test(h.server ?? "") || h["x-nf-request-id"]) tags.push("netlify");
    if (/__next|_next\/static/.test(b)) tags.push("nextjs");
    if (/wp-content|wp-includes/.test(b)) tags.push("wordpress");
    if (/cdn\.shopify|Shopify\.theme/.test(b)) tags.push("shopify");
    if (/webflow/i.test(h["x-powered-by"] ?? "") || /data-wf-site/.test(b)) tags.push("webflow");
    if (/squarespace/i.test(b.slice(0, 5000))) tags.push("squarespace");
    if (/wix\.com|_wixCIDX/.test(b.slice(0, 20000))) tags.push("wix");
    if (/astro-island|data-astro/.test(b)) tags.push("astro");
    const sig = tags.sort().join("+") || "unknown";
    s.stack = sig;
    const old = before[s.key];
    after[s.key] = { stack: sig, date: today() };
    if (old && old.stack !== sig && old.stack !== "unknown" && sig !== "unknown") {
      st.counts.changed++;
      ev({ scout: "stack", type: "stack-change", scope: "account", source: "headers+html", account: { key: s.key, name: s.name, domain: s.domain }, url: `https://${s.domain}/`, quote: `site moved from ${old.stack} (seen ${old.date}) to ${sig}`, seen: today() });
    }
  });
  if (st.counts.sites) writeFileSync(path, JSON.stringify(after, null, 2) + "\n");
  st.checked.push(`${st.counts.sites} sites fingerprinted; ${Object.keys(before).length} had a prior snapshot`);
  return { ...st, status: list.length ? "ok" : "no-seeds", note: Object.keys(before).length ? "" : "first snapshot: a change can only show from the next run on" };
}

// A public record about an organization, from an open-data JSON endpoint (Socrata SoQL
// or any endpoint that takes a where filter): an inspection, a permit, a license, a
// filing. One account per `key_field`; the quote is `quote` filled from the row.
//   url, where (with {since}), select, order, date_field, key_field, name_field,
//   market_field (adds the account to market `<market_prefix>:<value>`), quote, type,
//   source, kind, key_prefix, days, limit
async function openData(cfg) {
  for (const k of ["url", "date_field", "key_field", "name_field", "type"]) if (!cfg[k]) return { status: "not configured", checked: [], note: `open-data needs url, date_field, key_field, name_field and type (missing ${k})` };
  const st = { checked: [cfg.url], counts: {} };
  const since = day(now - (cfg.days ?? 30) * DAY);
  const q = new URLSearchParams({ $where: fill(cfg.where ?? `${cfg.date_field} > '{since}'`, { since }), $order: `${cfg.date_field} DESC`, $limit: String(cfg.limit ?? 2000) });
  if (cfg.select) q.set("$select", cfg.select);
  const u = `${cfg.url}?${q}`;
  let r = await getJSON(u, { timeout: 30000 });
  if (!Array.isArray(r.json) && r.status) r = await getJSON(u, { timeout: 30000 }); // open-data portals often fail once under load
  if (!Array.isArray(r.json)) return { ...st, status: "failed", note: r.status ? `${r.status}: ${quote(r.body, 120)}` : `network error: ${r.error}` };
  const by = new Map();
  for (const row of r.json) {
    const k = `${cfg.key_prefix ?? "rec"}:${row[cfg.key_field]}`;
    const a = by.get(k) ?? { row, dates: new Set(), n: 0 };
    a.dates.add(String(row[cfg.date_field]).slice(0, 10)); a.n++; by.set(k, a);
  }
  for (const [k, a] of by) {
    const { row } = a;
    const name = String(row[cfg.name_field] ?? k).trim();
    const markets = cfg.market_field && row[cfg.market_field] ? [`${cfg.market_prefix ?? "area"}:${row[cfg.market_field]}`] : [];
    const recUrl = `${cfg.url}?${cfg.key_field}=${encodeURIComponent(row[cfg.key_field])}`;
    seed({ key: k, name, domain: cfg.website_field ? domainOf(row[cfg.website_field] ?? "") : null, kind: cfg.kind ?? "organization", from: "open-data", url: recUrl, markets });
    const dates = [...a.dates].sort();
    ev({ scout: "open-data", type: cfg.type, scope: "account", source: cfg.source ?? "open-data", account: { key: k, name }, url: recUrl,
      quote: `${fill(cfg.quote ?? `{${cfg.date_field}}`, row)} (${dates.join(", ")})`, seen: dates.at(-1), detail: { repeats: a.n, dates } });
  }
  st.counts = { rows: r.json.length, accounts: by.size };
  return { ...st, status: "ok" };
}

// Public records about places (buildings, lots, sites), rolled up to the organization that
// runs them through a registration dataset: the account is the managing company, never a
// person. Optionally a `recheck` filter on the same records (a certified fix found false on
// re-inspection) and a second agency's `corroborate` dataset on the same places add their
// own signals, so one company can stack two independent sources. Corporation names only:
// an owner name that doesn't match `org_pattern` is skipped.
//   url, where (with {since}), date_field, place_field, join_field, area_field, type, source,
//   kind, key_prefix, min_places, days, limit, quote ("{n} records at {places} places")
//   owners: { url, key_field, name_field, where (extra filter), org_pattern, batch }
//   recheck: { where (with {since}), date_field, days, type, source }
//   corroborate: { url, place_field, date_field, where (with {since}), type, source }
const ORG = /\b(LLC|L\.?L\.?C|INC|CORP|CORPORATION|CO|COMPANY|MANAGEMENT|MGMT|REALTY|PROPERTIES|PROPERTY|ASSOC|ASSOCIATES|GROUP|SERVICES|HOUSING|LP|L\.P|ESTATE|PARTNERS|TRUST|HOLDINGS|DEVELOPMENT|ENTERPRISES|LTD|GMBH)\b/;
async function openDataOwner(cfg) {
  const o = cfg.owners ?? {};
  for (const k of ["url", "date_field", "place_field", "join_field", "type"]) if (!cfg[k]) return { status: "not configured", checked: [], note: `open-data-owner needs url, date_field, place_field, join_field, type and owners (missing ${k})` };
  if (!o.url || !o.key_field || !o.name_field) return { status: "not configured", checked: [], note: "open-data-owner needs owners.url, owners.key_field and owners.name_field" };
  const st = { checked: [cfg.url, o.url], counts: {} };
  const since = day(now - (cfg.days ?? 30) * DAY);
  const soda = async (url, params) => {
    const u = `${url}?${new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)))}`;
    let r = await getJSON(u, { timeout: 45000 }); if (!Array.isArray(r.json) && r.status) r = await getJSON(u, { timeout: 45000 });
    return Array.isArray(r.json) ? r.json : null;
  };
  const sel = [cfg.join_field, cfg.place_field, cfg.date_field, cfg.area_field].filter(Boolean).join(",");
  const rows = await soda(cfg.url, { $select: sel, $where: fill(cfg.where ?? `${cfg.date_field} > '{since}'`, { since }), $limit: String(cfg.limit ?? 20000) });
  if (!rows) return { ...st, status: "failed", note: "records query failed (network error or the endpoint refused it)" };
  let rech = [];
  if (cfg.recheck?.where) {
    const df = cfg.recheck.date_field ?? cfg.date_field;
    rech = await soda(cfg.url, { $select: [cfg.join_field, cfg.place_field, df].join(","), $where: fill(cfg.recheck.where, { since: day(now - (cfg.recheck.days ?? 90) * DAY) }), $limit: "20000" }) ?? [];
    rech = rech.map((r) => ({ ...r, _d: String(r[df]).slice(0, 10) }));
  }
  const corro = new Map();
  if (cfg.corroborate?.url) {
    const c = cfg.corroborate; st.checked.push(c.url);
    const cr = await soda(c.url, { $select: `${c.place_field},${c.date_field}`, $where: fill(c.where ?? `${c.date_field} > '{since}'`, { since }), $limit: "50000" });
    if (!cr) return { ...st, status: "failed", note: "corroborate query failed" };
    for (const r of cr) { if (!r[c.place_field]) continue; const p = String(r[c.place_field]), d = String(r[c.date_field]).slice(0, 10); if ((corro.get(p) ?? "") < d) corro.set(p, d); }
  }
  const ids = [...new Set([...rows, ...rech].map((r) => r[cfg.join_field]))].filter((x) => x && x !== "0");
  const ownerOf = {}, pat = o.org_pattern ? new RegExp(o.org_pattern, "i") : ORG;
  for (let i = 0; i < ids.length; i += o.batch ?? 150) {
    const inList = ids.slice(i, i + (o.batch ?? 150)).map((x) => `'${String(x).replace(/'/g, "''")}'`).join(",");
    const got = await soda(o.url, { $select: `${o.key_field},${o.name_field}`, $where: [`${o.key_field} in (${inList})`, `${o.name_field} IS NOT NULL`, o.where].filter(Boolean).join(" AND "), $limit: "50000" });
    for (const c of got ?? []) { const n = String(c[o.name_field]).trim().toUpperCase().replace(/[.,]/g, "").replace(/\s+/g, " "); if (pat.test(n)) (ownerOf[c[o.key_field]] ??= new Set()).add(n); }
  }
  const co = new Map();
  const org = (n) => co.get(n) ?? (co.set(n, { n, recs: new Map(), corro: new Map(), rech: new Map(), areas: new Set() }), co.get(n));
  // A record with no place (a missing bbl) can't be matched across sources (2026-12: "undefined" matched "undefined").
  for (const r of rows) for (const n of r[cfg.place_field] ? ownerOf[r[cfg.join_field]] ?? [] : []) {
    const x = org(n), p = String(r[cfg.place_field]), d = String(r[cfg.date_field]).slice(0, 10);
    x.recs.set(p, (x.recs.get(p) ?? 0) + 1); if (cfg.area_field && r[cfg.area_field]) x.areas.add(r[cfg.area_field]);
    if (corro.has(p)) x.corro.set(p, corro.get(p));
    if ((x.latest ?? "") < d) x.latest = d;
  }
  for (const r of rech) for (const n of r[cfg.place_field] ? ownerOf[r[cfg.join_field]] ?? [] : []) { const x = org(n), p = String(r[cfg.place_field]); if ((x.rech.get(p) ?? "") < r._d) x.rech.set(p, r._d); }
  const min = cfg.min_places ?? 2;
  let emitted = 0;
  for (const x of co.values()) {
    if (x.recs.size < min && !x.rech.size && !x.corro.size) continue;
    const key = `${cfg.key_prefix ?? "owner"}:${x.n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    const markets = cfg.area_field ? [...x.areas].map((a) => `${cfg.market_prefix ?? "area"}:${a}`) : [];
    const acct = { key, name: x.n };
    const ownerUrl = `${o.url}?${o.name_field}=${encodeURIComponent(x.n)}`;
    seed({ key, name: x.n, domain: null, kind: cfg.kind ?? "organization", from: "open-data-owner", url: ownerUrl, markets });
    if (x.recs.size) {
      const n = [...x.recs.values()].reduce((a, b) => a + b, 0);
      ev({ scout: "open-data-owner", type: cfg.type, scope: "account", source: cfg.source ?? "open-data", account: acct, url: ownerUrl,
        quote: fill(cfg.quote ?? "{n} records at {places} places it runs since {since}, latest {latest}", { n, places: x.recs.size, since, latest: x.latest }), seen: x.latest,
        detail: { repeats: n, places: [...x.recs.keys()], areas: [...x.areas] } });
      emitted++;
    }
    if (x.rech.size) {
      const d = [...x.rech.values()].sort().at(-1);
      ev({ scout: "open-data-owner", type: cfg.recheck.type ?? `${cfg.type}-recheck-failed`, scope: "account", source: cfg.recheck.source ?? `${cfg.source ?? "open-data"}-recheck`, account: acct, url: ownerUrl,
        quote: `re-inspection found the fix didn't hold at ${x.rech.size} of its places, latest ${d}`, seen: d, detail: { places: [...x.rech.keys()] } });
    }
    if (x.corro.size) {
      const d = [...x.corro.values()].sort().at(-1);
      ev({ scout: "open-data-owner", type: cfg.corroborate.type ?? "corroborated", scope: "account", source: cfg.corroborate.source ?? "open-data-2", account: acct, url: cfg.corroborate.url,
        quote: `a second record source flagged ${x.corro.size} of the same places, latest ${d}`, seen: d, detail: { places: [...x.corro.keys()] } });
    }
  }
  st.counts = { rows: rows.length, rechecks: rech.length, corroborating_places: corro.size, owners: co.size, emitted };
  return { ...st, status: "ok" };
}

// A market signal from the same kind of endpoint: records per group (an area, a ZIP)
// in the last `days`, against the same days in each of the two years before and against
// the whole set over the same dates, so a quiet year or a set-wide swing doesn't read as
// a local rise. Each `address_field` value counts at most `per_address_cap` times, so one
// repeat filer can't make a neighborhood signal.
//   url, where (base filter), date_field, group_field, address_field, per_address_cap,
//   days, min_count, min_ratio, type, source, market_prefix
async function openDataMarket(cfg) {
  for (const k of ["url", "date_field", "group_field", "type"]) if (!cfg[k]) return { status: "not configured", checked: [], note: `open-data-market needs url, date_field, group_field and type (missing ${k})` };
  const st = { checked: [cfg.url], counts: {} };
  const days = cfg.days ?? 30, to = now, from = now - days * DAY;
  const ts = (t) => new Date(t).toISOString().slice(0, 19);
  const where = (a, b) => [cfg.where, `${cfg.date_field} >= '${ts(a)}' AND ${cfg.date_field} < '${ts(b)}'`].filter(Boolean).join(" AND ");
  const fetchRows = async (select, group, a, b, limit) => {
    const u = `${cfg.url}?${new URLSearchParams({ $select: select, $where: where(a, b), $group: group, $limit: String(limit) })}`;
    let r = await getJSON(u, { timeout: 90000 }); if (!Array.isArray(r.json) && r.status) r = await getJSON(u, { timeout: 90000 });
    return Array.isArray(r.json) ? r.json : null;
  };
  const counts = async (a, b) => { const rows = await fetchRows(`${cfg.group_field},count(*) as n`, cfg.group_field, a, b, 5000); return rows && Object.fromEntries(rows.map((x) => [x[cfg.group_field], Number(x.n)])); };
  let cur, addrs = {};
  const cap = cfg.per_address_cap ?? 3;
  if (cfg.address_field) {
    const rows = await fetchRows(`${cfg.group_field},${cfg.address_field},count(*) as n`, `${cfg.group_field},${cfg.address_field}`, from, to, 50000);
    if (rows) { cur = {}; for (const x of rows) { const g = x[cfg.group_field]; cur[g] = (cur[g] ?? 0) + Math.min(Number(x.n), cap); addrs[g] = (addrs[g] ?? 0) + 1; } }
  } else cur = await counts(from, to);
  const y1 = await counts(from - 365 * DAY, to - 365 * DAY), y2 = await counts(from - 730 * DAY, to - 730 * DAY);
  if (!cur || !y1 || !y2) return { ...st, status: "failed", note: "query failed (network error or the endpoint refused the aggregate)" };
  const sum = (o) => Object.values(o).reduce((n, x) => n + x, 0);
  const allNow = sum(cur), allBase = (sum(y1) + sum(y2)) / 2, allRatio = allNow / Math.max(1, allBase);
  const minN = cfg.min_count ?? 10, ratio = cfg.min_ratio ?? 1.5;
  let rising = 0;
  for (const [g, n] of Object.entries(cur)) {
    const base = ((y1[g] ?? 0) + (y2[g] ?? 0)) / 2;
    const gr = n / Math.max(1, base);
    if (!g || g === "undefined" || n < minN || gr < ratio * allRatio) continue;
    rising++;
    const key = `${cfg.market_prefix ?? "area"}:${g}`;
    ev({ scout: "open-data-market", type: cfg.type, scope: "market", source: cfg.source ?? "open-data", market: { key },
      url: `${cfg.url}?${cfg.group_field}=${encodeURIComponent(g)}`,
      quote: `${n} records in ${g} in the last ${days} days${cfg.address_field ? ` from ${addrs[g]} addresses (at most ${cap} each)` : ""}, against ${y1[g] ?? 0} and ${y2[g] ?? 0} in the same days of the two years before; the whole set is ${allNow} against ${sum(y1)} and ${sum(y2)}`,
      seen: day(now - DAY), detail: { now: n, year_before: y1[g] ?? 0, two_years_before: y2[g] ?? 0, ratio: Math.round(gr * 100) / 100, base_ratio: Math.round(allRatio * 100) / 100, days } });
  }
  st.counts = { groups_now: Object.keys(cur).length, rising, all_now: allNow, all_base: Math.round(allBase), all_ratio: Math.round(allRatio * 100) / 100 };
  return { ...st, status: "ok" };
}

// A percentage change the product (or a public source) prints on its own pages, read
// as a market signal for the markets each page covers. `pages: [{ url, markets }]`,
// `pattern` with one capture group holding a signed percentage, `min_change`.
async function pageMetric(cfg) {
  if (!cfg.pages?.length || !cfg.pattern || !cfg.type) return { status: "not configured", checked: [], note: "page-metric needs pages, pattern and type" };
  const st = { checked: [], counts: { pages: 0, rising: 0 } };
  const seenLast = [];
  for (const p of cfg.pages) {
    const u = new URL(p.url, originOf(L)).toString();
    const r = await get(u); st.checked.push(u);
    if (!r.ok) continue;
    st.counts.pages++;
    const m = text(r.body).match(new RegExp(cfg.pattern));
    const pct = m ? Number(m[1].replace("−", "-").replace("+", "")) : null;
    if (pct !== null && pct >= (cfg.min_change ?? 10)) {
      st.counts.rising++;
      for (const mk of p.markets ?? []) ev({ scout: "page-metric", type: cfg.type, scope: "market", source: cfg.source ?? "page-metric", market: { key: mk }, url: u, quote: `${m[0]}`, seen: today() });
    } else if (pct !== null) seenLast.push(`${u}: ${pct}%`);
  }
  return { ...st, status: "ok", note: seenLast.join(", ") };
}

// New pages in a directory sitemap since the last snapshot: new listings, new licenses.
async function directory(cfg) {
  if (!cfg.sitemap || !cfg.pattern) return { status: "not configured", checked: [], note: "directory needs sitemap and pattern" };
  const st = { checked: [cfg.sitemap], counts: {} };
  const r = await get(new URL(cfg.sitemap, originOf(L)).toString(), { timeout: 30000 });
  if (!r.ok) return { ...st, status: "failed", note: `${r.status || r.error}` };
  const urls = [...r.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => new RegExp(cfg.pattern).test(u));
  const path = join(PRESENCE, id, "out-directory.json");
  const before = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  const known = new Set(before?.urls ?? []);
  const fresh = before ? urls.filter((u) => !known.has(u)) : [];
  writeFileSync(path, JSON.stringify({ date: today(), count: urls.length, urls }, null, 2) + "\n");
  for (const u of fresh.slice(0, 200)) {
    const key = dirKey(cfg, u);
    const name = dirName(cfg, u);
    seed({ key, name, domain: null, kind: cfg.kind ?? "organization", from: "directory", url: u, page: u, markets: [] });
    ev({ scout: "directory", type: cfg.type ?? "new-listing", scope: "account", source: cfg.source ?? "directory", account: { key, name }, url: u, quote: `new page since ${before.date}`, seen: today() });
  }
  st.counts = { listed: urls.length, new: fresh.length };
  return { ...st, status: "ok", note: before ? "" : "first snapshot: new pages show from the next run on" };
}

// Rival mentions on HN in the last N days: market context for the pitch, not an account signal.
async function hnRivals(cfg) {
  const st = { checked: [], counts: {} };
  const since = Math.floor((now - (cfg.days ?? 30) * DAY) / 1000);
  let n = 0;
  for (const rival of cfg.rivals ?? L.competitors ?? []) {
    const r = await getJSON(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(`"${rival}"`)}&tags=(story,comment)&numericFilters=created_at_i>${since}&hitsPerPage=30`);
    st.checked.push(`hn.algolia.com "${rival}"`);
    if (!r.status) return { ...st, status: "failed", note: `network error: ${r.error}` };
    for (const h of r.json?.hits ?? []) {
      const t = text(h.comment_text ?? h.title ?? "");
      if (!new RegExp(cfg.complaint ?? "(slow|broke|expensive|price|alternative|switch|frustrat|support|bug|down)", "i").test(t)) continue;
      n++;
      ev({ scout: "hn-rivals", type: "rival-complaint", scope: "market", source: "hn", market: { key: `rival:${rival.toLowerCase()}` }, url: `https://news.ycombinator.com/item?id=${h.objectID}`, quote: t.slice(0, 200), seen: day(Date.parse(h.created_at)) });
    }
  }
  st.counts.matched = n;
  return { ...st, status: "ok" };
}

const SCOUTS = { "page-seed": pageSeed, "directory-seed": directorySeed, "hn-hiring": hnHiring, "open-data": openData, "open-data-owner": openDataOwner, directory,
  careers, portfolio, "site-health": siteHealth, stack, "open-data-market": openDataMarket, "page-metric": pageMetric, "hn-rivals": hnRivals,
  "warm-seo": warmSeo, "warm-aao": warmAao, "warm-cro-plg": warmCroPlg };
// Seeds first, then account signals that need seeds, then market signals, then warm matching
// (warm-seo matches names, so it runs after the seeds exist).
const ORDER = ["page-seed", "directory-seed", "hn-hiring", "open-data", "open-data-owner", "directory", "careers", "portfolio", "site-health", "stack", "open-data-market", "page-metric", "hn-rivals", "warm-aao", "warm-cro-plg", "warm-seo"];
// Warm scouts always run: they cost nothing and the family reads them every time.
const enabled = ORDER.filter((n) => (CFG[n]?.enabled ?? n.startsWith("warm-")) && (!only || only.has(n)));
for (const n of enabled) {
  const t0 = Date.now();
  try { status[n] = { ...(await SCOUTS[n](CFG[n] ?? {})), ms: Date.now() - t0 }; }
  catch (e) { status[n] = { status: "failed", note: String(e.message).slice(0, 200), ms: Date.now() - t0 }; }
  console.log(`  ${n.padEnd(17)} ${status[n].status}${Object.keys(status[n].counts ?? {}).length ? ` ${JSON.stringify(status[n].counts)}` : ""}${status[n].note ? `  ${status[n].note}` : ""}`);
}
const file = writeRun(id, "out", "evidence", { id, date: today(), scouts: status, seeds: [...seeds.values()], evidence });
const byType = evidence.reduce((m, e) => (m[e.type] = (m[e.type] ?? 0) + 1, m), {});
console.log(`${id} out scouts: ${seeds.size} seeds, ${evidence.length} pieces of evidence ${JSON.stringify(byType)}`);
console.log(`wrote ${file}`);
