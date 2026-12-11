// A `vercel` count source for cro's funnel, until it moves into lib/sources.mjs.
// Reads Vercel CDN request records through the Vercel CLI (`vercel logs requests`):
// static and cached pages included, about 14 days kept. Records carry path, method,
// status and user agent, never the query string, so a stranger run's start and end
// markers are recognised by their user agent (`ops-check/<run>-start|end`, sent by
// stranger.mjs). The user agent is read here only to tell a browser from a crawler
// and is never written out.
//
// Source config (ledger `sources.<name>`): { "kind": "vercel", "team": "<scope>",
// "project": "<project>", "host": "<production hostname, optional>" }.
// Step fields: path (JS regex on the path), method (GET), status (regex), human
// (default true: browser user agents only), document (default true: drop assets).
import { execFileSync } from "node:child_process";
import { iso, DAY } from "../../../lib/ops.mjs";

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|lighthouse|headless|curl|python|scrapy|wget|go-http|java\/|okhttp|node|axios|undici|compatible|wordpress|jetpack|networkingextension|censys|dataprovider|pandalytics|preview|monitor|uptime|httpclient|feed|GSA\/|ops-check/i;
const ASSET = /\.(js|css|png|jpe?g|gif|svg|ico|woff2?|webp|avif|txt|xml|json|map|rsc)$|^\/_next\/|^\/api\//;
const cache = new Map();

function read(ctx, name, w) {
  const cfg = ctx.S[name] ?? {};
  const key = `vercel|${name}|${w.from}|${w.to}`;
  if (cache.has(key)) return cache.get(key);
  if (!cfg.team || !cfg.project) {
    ctx.missing.push({ source: name, why: "not configured: a vercel source needs team and project", fix: "add team, project and host to the ledger's sources" });
    cache.set(key, null); return null;
  }
  const rows = [];
  let next = null, pages = 0;
  try {
    do {
      const argv = ["-y", "vercel@latest", "logs", "requests", "--scope", cfg.team, "-p", cfg.project, "-e", "production", "--json", "-n", "10000"];
      if (next) argv.push("--next", next); else argv.push("--since", iso(w.from), "--until", iso(w.to));
      const out = execFileSync("npx", argv, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout: 300_000 });
      next = null;
      for (const line of out.split("\n")) {
        if (!line.trim()) continue;
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.type === "summary") { next = e.pagination?.hasMore ? e.pagination.next : null; continue; }
        if (e.type !== "request") continue;
        const d = e.data, ua = d.clientUserAgent ?? "";
        const marker = /^ops-check\/(.+)-(start|end)$/.exec(ua);
        rows.push({ ts: Date.parse(d.timestamp), method: d.requestMethod, status: Number(d.httpStatus), path: d.requestPath ?? "", host: d.requestHostname,
          human: ua.startsWith("Mozilla/") && !BOT_UA.test(ua), marker: marker ? [marker[1], marker[2]] : null });
      }
    } while (next && ++pages < 20);
  } catch (e) {
    const why = String(e.stderr || e.message).split("\n").find((l) => /error/i.test(l))?.slice(0, 160) ?? "see stderr";
    ctx.missing.push({ source: name, why: `vercel logs requests failed (${why})`, fix: "npx vercel login with access to the team, then re-run" });
    cache.set(key, null); return null;
  }
  if (rows.length && Math.min(...rows.map((r) => r.ts)) > w.from + DAY) rows.retentionShort = true;
  cache.set(key, rows);
  return rows;
}

// Our own stranger runs, from their user-agent markers across every window read, plus self_windows.
function selfWindows(ctx) {
  const runs = new Map();
  for (const [k, rows] of cache) if (k.startsWith("vercel|") && rows) for (const r of rows) if (r.marker) {
    const x = runs.get(r.marker[0]) ?? {}; x[r.marker[1]] = r.ts; runs.set(r.marker[0], x);
  }
  const w = [...runs.values()].filter((x) => x.start).map((x) => [x.start - 60_000, (x.end ?? x.start + 90 * 60_000) + 120_000]);
  for (const s of ctx.extraSelf ?? []) w.push([Date.parse(s.from), Date.parse(s.to)]);
  return w;
}

export function countVercel(ctx, step, w, { excludeSelf = false, alsoRead = [] } = {}) {
  const all = read(ctx, step.source, w);
  if (!all) return null;
  for (const o of alsoRead) read(ctx, step.source, o); // so markers from the other window count too
  const host = ctx.S[step.source]?.host;
  const re = new RegExp(step.path ?? ".");
  const method = step.method ?? "GET";
  const self = excludeSelf ? selfWindows(ctx) : [];
  let dropped = 0;
  const hits = all.filter((r) => {
    if (r.method !== method || (host && r.host !== host)) return false;
    if (!re.test(r.path)) return false;
    if (step.document !== false && method === "GET" && ASSET.test(r.path) && !step.asset) return false;
    if (step.human !== false && !r.human) return false;
    if (self.some(([a, b]) => r.ts >= a && r.ts <= b)) { dropped++; return false; }
    return true;
  });
  const ok = hits.filter((r) => (step.status ? new RegExp(step.status).test(String(r.status)) : r.status < 400));
  return { count: ok.length, errors: hits.length - ok.length, self_excluded: dropped, retention_short: all.retentionShort || undefined };
}
