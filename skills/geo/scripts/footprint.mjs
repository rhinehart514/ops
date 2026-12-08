#!/usr/bin/env node
// Footprint: what exists for a product off-site right now.
// Wikidata, Hacker News, GitHub (via gh), and directory pages from ledger slugs.
// Usage: node footprint.mjs <id>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const OPS_HOME = process.env.OPS_HOME ?? join(homedir(), ".ops");
const ROOT = join(OPS_HOME, "presence");
const UA = "geo-footprint/1.0";
const id = process.argv[2];
if (!id) { console.error("usage: footprint.mjs <id>"); process.exit(1); }
const ledgerPath = join(ROOT, `${id}.json`);
if (!existsSync(ledgerPath)) { console.error(`no ledger at ${ledgerPath}`); process.exit(1); }
const L = JSON.parse(readFileSync(ledgerPath, "utf8"));
const domain = L.domain.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
const brand = (L.brand || [])[0];

const getJSON = async (url) => {
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
};
const status = async (url) => {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (r.status === 404 || r.status === 410) return "missing";
    if (r.ok) return "live";
    return `unknown (${r.status})`;
  } catch (e) { return `unknown (${e.name})`; }
};
const gh = (args) => {
  try { return JSON.parse(execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); }
  catch { return null; }
};

const out = { id, date: new Date().toISOString().slice(0, 10), domain };

// Wikidata: an item whose official website (P856) is this domain, else a label match.
try {
  const hits = [];
  for (const v of [`https://${domain}/`, `https://${domain}`, `https://www.${domain}/`, `https://www.${domain}`]) {
    const j = await getJSON(`https://www.wikidata.org/w/api.php?action=query&list=search&format=json&srsearch=${encodeURIComponent(`haswbstatement:P856=${v}`)}`);
    for (const h of j.query?.search || []) hits.push(h.title);
  }
  let labelMatches = [];
  if (brand) {
    const j = await getJSON(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=5&search=${encodeURIComponent(brand)}`);
    labelMatches = (j.search || []).map((s) => ({ id: s.id, label: s.label, description: s.description || "" }));
  }
  out.wikidata = { byWebsite: [...new Set(hits)], labelMatches };
} catch (e) { out.wikidata = { error: String(e.message) }; }

// Hacker News: stories linking the domain.
try {
  const j = await getJSON(`https://hn.algolia.com/api/v1/search?tags=story&restrictSearchableAttributes=url&hitsPerPage=50&query=${encodeURIComponent(domain)}`);
  const hits = (j.hits || []).filter((h) => (h.url || "").includes(domain));
  out.hackerNews = {
    stories: hits.length,
    showHN: hits.filter((h) => /^show hn/i.test(h.title || "")).map((h) => ({ title: h.title, points: h.points, date: h.created_at?.slice(0, 10), url: `https://news.ycombinator.com/item?id=${h.objectID}` })),
    top: hits.sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 5).map((h) => ({ title: h.title, points: h.points, url: `https://news.ycombinator.com/item?id=${h.objectID}` })),
  };
} catch (e) { out.hackerNews = { error: String(e.message) }; }

// GitHub: READMEs that mention the domain (awesome lists, integrations) and repos about it.
const code = gh(["search", "code", domain, "--filename", "README.md", "--limit", "50", "--json", "repository,path"]);
out.githubMentions = code
  ? [...new Map(code.map((c) => [c.repository.nameWithOwner, { repo: c.repository.nameWithOwner, path: c.path }])).values()]
  : { error: "gh search code unavailable (gh auth?)" };
const repos = gh(["search", "repos", domain, "--limit", "20", "--json", "fullName,stargazersCount,url"]);
out.githubRepos = repos || { error: "gh search repos unavailable" };

// Directory pages from ledger slugs. Cloudflare 403s read as unknown, not missing.
const S = L.slugs || {};
const pages = {
  alternativeto: S.alternativeto && `https://alternativeto.net/software/${S.alternativeto}/about/`,
  saashub: S.saashub && `https://www.saashub.com/${S.saashub}`,
  g2: S.g2 && `https://www.g2.com/products/${S.g2}/reviews`,
  producthunt: S.producthunt && `https://www.producthunt.com/products/${S.producthunt}`,
};
out.directories = {};
for (const [k, url] of Object.entries(pages)) out.directories[k] = url ? { url, status: await status(url) } : { status: "no slug in ledger" };

// Crawler access: robots.txt rules for the AI search crawlers.
try {
  const r = await fetch(`https://${domain}/robots.txt`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) });
  const txt = r.ok ? await r.text() : "";
  const bots = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Claude-User", "Googlebot", "GPTBot", "ClaudeBot", "Google-Extended"];
  const groups = []; let cur = null;
  for (const raw of txt.split("\n")) {
    const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
    const [k, ...rest] = line.split(":"); const v = rest.join(":").trim(); const kk = k.trim().toLowerCase();
    if (kk === "user-agent") { if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); }
    else if (cur && (kk === "disallow" || kk === "allow")) cur.rules.push([kk, v]);
  }
  const blocked = (bot) => {
    const g = groups.find((g) => g.agents.includes(bot.toLowerCase())) || groups.find((g) => g.agents.includes("*"));
    return !!g && g.rules.some(([k, v]) => k === "disallow" && v === "/") && !g.rules.some(([k, v]) => k === "allow" && v === "/");
  };
  out.robots = { found: r.ok, blockedAtRoot: bots.filter(blocked) };
} catch (e) { out.robots = { error: String(e.message) }; }

mkdirSync(join(ROOT, id), { recursive: true });
const file = join(ROOT, id, `footprint-${out.date}.json`);
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log(`\nwrote ${file}`);
