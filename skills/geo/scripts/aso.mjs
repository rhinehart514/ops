#!/usr/bin/env node
// ASO score: reads a product's live App Store and Google Play listings, scores each out of 100
// on what the stores show publicly, and benchmarks it against the apps that rank for the same
// keywords. Rubric and benchmark sources: references/aso.md.
//
//   node aso.mjs <id>                                       ledger `apps` block: { ios, android, country, keywords, peers }
//   node aso.mjs --ios=<id|url> --android=<package> --keywords="habit tracker,daily habits" [--brand=X] [--peers=5]
//
// With an <id> it writes $OPS_HOME/presence/<id>/aso-<date>.json; --out=<file> writes the same JSON anywhere.
// Store search positions come from the iTunes Search API and Play's public search page: they track
// the in-store order closely but are not the stores' own ranking, so they're labelled approximate.
import { args, stop, readLedger, writeRun, get, getJSON, pool, DAY } from "../../../lib/ops.mjs";

const A = args();
const L = A.id ? readLedger(A.id) : null;
const cfg = L?.apps ?? {};
const country = String(A.flag("country", cfg.country ?? "us")).toLowerCase();
const iosIn = A.flag("ios", cfg.ios ?? null);
const androidIn = A.flag("android", cfg.android ?? null);
const keywords = [...(A.list("keywords") ?? new Set(cfg.keywords ?? []))].map((k) => k.toLowerCase());
const brandIn = A.flag("brand", (L?.brand ?? [])[0] ?? null);
const peerCount = Number(A.flag("peers", cfg.peers?.count ?? 5));
if (!iosIn && !androidIn) stop("nothing to score: give --ios and/or --android, or put an `apps` block in the ledger (see references/aso.md)");

const BROWSER = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", "accept-language": "en-US,en;q=0.9" };
const iosId = (v) => String(v).match(/id(\d+)/)?.[1] ?? String(v).match(/(\d+)/)?.[1] ?? String(v);
const androidId = (v) => String(v).match(/id=([\w.]+)/)?.[1] ?? String(v);
const decode = (s = "") => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
const words = (s = "") => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const STOP = new Set("a an and the for of to with your you in on by & app".split(" "));
const daysSince = (d) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / DAY) : null);
const median = (xs) => { const v = xs.filter((x) => typeof x === "number").sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
const brandOf = (title) => brandIn ?? title.split(/\s*[:\-–—|]\s*/)[0];

// ---------- fetch one listing ----------
async function apple(id) {
  const look = await getJSON(`https://itunes.apple.com/lookup?id=${id}&country=${country}`);
  const r = look.json?.results?.[0];
  if (!r) return { store: "ios", id, error: `lookup ${look.status || look.error}: not found in ${country}` };
  let sm = null, lockup = null;
  // Under load the page sometimes comes back without its data block: one retry, then lookup fields only.
  for (let attempt = 0; attempt < 2 && !sm; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000));
    const page = await get(`https://apps.apple.com/${country}/app/id${id}`, { headers: BROWSER });
    try {
      const d = JSON.parse(page.body.match(/id="serialized-server-data">([\s\S]*?)<\/script>/)[1]);
      sm = d.data[0].data.shelfMapping; lockup = d.data[0].data.lockup;
    } catch { /* fall through */ }
  }
  const info = Object.fromEntries((sm?.information?.items ?? []).map((i) => [i.title, i]));
  const media = sm?.product_media_phone_?.items ?? [];
  const reviews = (sm?.allProductReviews?.items ?? []).map((i) => i.review).filter(Boolean);
  // "English and 32 more", or a short list; no Languages row means one language.
  const ls = info.Languages?.summary ?? "";
  const langs = !sm ? null : !ls ? 1 : /and (\d+) more/.test(ls) ? Number(ls.match(/and (\d+) more/)[1]) + 1 : ls.split(/,\s*|\s+and\s+/).filter(Boolean).length;
  return {
    store: "ios", id: String(id), url: r.trackViewUrl?.split("?")[0], title: r.trackName, subtitle: lockup?.subtitle ?? null,
    developer: r.sellerName, category: r.primaryGenreName, price: r.formattedPrice,
    description: r.description ?? "", rating: r.averageUserRating ?? null, ratings: r.userRatingCount ?? 0,
    updated: r.currentVersionReleaseDate, version: r.version, releaseNotes: r.releaseNotes ?? "",
    screenshots: media.length ? media.filter((m) => m.screenshot).length : (r.screenshotUrls ?? []).length,
    video: media.length ? media.some((m) => m.video || m.videos) : null,
    languages: langs, inAppPurchases: info["In-App Purchases"]?.summary === "Yes",
    reviewsVisible: reviews.length, reviewsReplied: reviews.filter((v) => v.response).length,
    pageParsed: !!sm,
  };
}

async function play(pkg) {
  const page = await get(`https://play.google.com/store/apps/details?id=${pkg}&hl=en_US&gl=${country.toUpperCase()}`, { headers: BROWSER });
  if (!page.ok) return { store: "android", id: pkg, error: `play ${page.status || page.error}` };
  const h = page.body;
  let ld = {};
  try { ld = JSON.parse(h.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]); } catch {}
  const shots = [...h.matchAll(/alt="Screenshot \d+ of (\d+)"/g)].map((m) => Number(m[1]));
  const updated = h.match(/Updated on<\/div><div[^>]*>([^<]+)</)?.[1];
  // The app's own data sits in one AF_initDataCallback block (ds:5 today); the rest of the page
  // carries similar apps, whose trailers must not count. Unknown when that block can't be found.
  const own = [...h.matchAll(/AF_initDataCallback\(\{key: '(ds:\d+)'([\s\S]*?)\}\);<\/script>/g)].find((m) => m[1] === "ds:5" && m[2].includes(pkg))?.[2];
  return {
    store: "android", id: pkg, url: `https://play.google.com/store/apps/details?id=${pkg}`,
    title: decode(ld.name ?? h.match(/<meta property="og:title" content="([^"]*)"/)?.[1]?.replace(/ - Apps on Google Play$/, "") ?? ""),
    subtitle: decode(h.match(/<meta itemprop="description" content="([^"]*)"/)?.[1] ?? ld.description ?? "") || null,
    developer: ld.author?.name ?? null, category: ld.applicationCategory ?? null, price: ld.offers?.[0]?.price === "0" ? "Free" : ld.offers?.[0]?.price ?? null,
    description: decode(h.match(/data-g-id="description"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? ""),
    rating: ld.aggregateRating ? Number(ld.aggregateRating.ratingValue) : null, ratings: ld.aggregateRating ? Number(ld.aggregateRating.ratingCount) : 0,
    updated: updated ? new Date(updated).toISOString() : null,
    installs: h.match(/>([\d.,]+[KMB]?\+)<\/div><div[^>]*>Downloads/)?.[1] ?? h.match(/>([\d.,]+[KMB]?\+)</)?.[1] ?? null,
    screenshots: shots.length ? Math.max(...shots) : 0, // every device type together: Play's page doesn't split phone from tablet
    video: own ? /youtube\.com\/embed/.test(own) : null,
    languages: null, reviewsVisible: null, reviewsReplied: null, pageParsed: !!ld.name,
  };
}

// ---------- store search order (approximate rank) ----------
async function iosSearch(term) {
  const r = await getJSON(`https://itunes.apple.com/search?entity=software&country=${country}&limit=200&term=${encodeURIComponent(term)}`);
  return (r.json?.results ?? []).map((x) => String(x.trackId));
}
async function playSearch(term) {
  const r = await get(`https://play.google.com/store/search?q=${encodeURIComponent(term)}&c=apps&hl=en_US&gl=${country.toUpperCase()}`, { headers: BROWSER });
  return [...new Set([...(r.body ?? "").matchAll(/details\?id=([\w.]+)/g)].map((m) => m[1]))];
}

// ---------- score ----------
// Each check: points earned of points available, or `null` when the store doesn't show it.
// The score is earned ÷ available × 100, and `coverage` says how much of the 100 was measurable.
function score(app, ranks) {
  const c = {};
  const add = (key, max, earned, note) => { c[key] = earned === null ? { max, earned: null, note: note ?? "not shown publicly" } : { max, earned: Math.round(earned * 10) / 10, note }; };
  const ios = app.store === "ios";
  const brandWords = new Set(words(brandOf(app.title)));
  const titleKw = words(app.title).filter((w) => !brandWords.has(w) && !STOP.has(w));
  const subLimit = ios ? 30 : 80;
  const indexed = ios ? `${app.title} ${app.subtitle ?? ""}` : `${app.title} ${app.subtitle ?? ""} ${app.description}`;

  // Metadata: 30
  add("title_length", 5, Math.min(1, app.title.length / 25) * 5, `${app.title.length}/30 chars`);
  add("title_keyword", 7, titleKw.length ? 7 : 0, titleKw.length ? `keywords beyond the brand: ${titleKw.join(", ")}` : "title is brand only");
  add("subtitle_length", 5, app.subtitle ? Math.min(1, app.subtitle.length / (subLimit - 6)) * 5 : 0, app.subtitle ? `${app.subtitle.length}/${subLimit} chars` : "no subtitle");
  if (ios) {
    const rep = words(app.subtitle ?? "").filter((w) => !STOP.has(w) && words(app.title).includes(w));
    add("no_repeats", 5, app.subtitle ? (rep.length ? Math.max(0, 5 - 2.5 * rep.length) : 5) : 0, rep.length ? `subtitle repeats: ${rep.join(", ")}` : "no title words repeated");
  } else {
    const lead = app.description.slice(0, 250).toLowerCase();
    const hit = keywords.length ? keywords.some((k) => lead.includes(k)) : titleKw.some((w) => lead.includes(w));
    add("keyword_up_front", 5, app.description ? (hit ? 5 : 0) : null, hit ? "a keyword in the first 250 chars" : "no keyword in the first 250 chars");
  }
  if (keywords.length) {
    const t = indexed.toLowerCase();
    const covered = keywords.filter((k) => words(k).every((w) => t.includes(w)));
    add("keyword_coverage", 8, (covered.length / keywords.length) * 8, `${covered.length}/${keywords.length} target keywords in indexed text`);
  } else add("keyword_coverage", 8, null, "no target keywords: set apps.keywords");

  // Search visibility: 15
  if (keywords.length) {
    const pts = (p) => (p == null ? 0 : p <= 10 ? 1 : p <= 25 ? 0.7 : p <= 50 ? 0.4 : 0.15);
    const per = keywords.map((k) => ({ k, pos: ranks[k] ?? null }));
    add("search_rank", 15, (per.reduce((s, x) => s + pts(x.pos), 0) / per.length) * 15, per.map((x) => `${x.k}: ${x.pos ?? "not in top " + (ios ? 200 : 30)}`).join("; ") + " (approximate)");
  } else add("search_rank", 15, null, "no target keywords");

  // Product page: 20
  add("screenshots", 7, app.screenshots >= 5 ? 7 : app.screenshots >= 3 ? 4 : app.screenshots ? 1 : 0, `${app.screenshots} screenshots${ios ? " (iPhone)" : " (all devices)"}`);
  add("video", 6, app.video === null ? null : app.video ? 6 : 0, app.video ? "preview video" : "no preview video");
  const opener = app.description.slice(0, 170);
  const genericOpen = /^(welcome|introducing|this app|the app|download)/i.test(opener.trim());
  add("description", 3, app.description ? (app.description.length >= 1000 ? 2 : 1) + (genericOpen ? 0 : 1) : 0, `${app.description.length} chars${genericOpen ? ", generic opener" : ""}`);
  add("localization", 4, app.languages === null ? null : app.languages >= 10 ? 4 : app.languages >= 5 ? 3 : app.languages >= 2 ? 1.5 : 0, app.languages === null ? undefined : `${app.languages} language(s)`);

  // Ratings: 25
  const r = app.rating;
  add("rating", 10, r == null || !app.ratings ? 0 : r >= 4.5 ? 10 : r >= 4.0 ? 7 : r >= 3.5 ? 3 : 0, r ? `${r.toFixed(2)} stars` : "no ratings");
  const n = app.ratings;
  add("rating_count", 10, n >= 10000 ? 10 : n >= 1000 ? 7 : n >= 100 ? 4 : n >= 10 ? 2 : 0, `${n.toLocaleString("en-US")} ratings`);
  add("review_replies", 5, app.reviewsVisible ? Math.min(5, (app.reviewsReplied / app.reviewsVisible) * 10) : null, app.reviewsVisible ? `${app.reviewsReplied}/${app.reviewsVisible} visible reviews answered` : undefined);

  // Freshness: 10
  const age = daysSince(app.updated);
  add("freshness", 10, age === null ? null : age <= 30 ? 10 : age <= 60 ? 7 : age <= 90 ? 5 : age <= 180 ? 2 : 0, age === null ? undefined : `updated ${age} days ago`);

  const vals = Object.values(c);
  const avail = vals.filter((x) => x.earned !== null).reduce((s, x) => s + x.max, 0);
  const earned = vals.filter((x) => x.earned !== null).reduce((s, x) => s + x.earned, 0);
  const total = avail ? Math.round((earned / avail) * 100) : 0;
  return { score: total, grade: total >= 85 ? "A" : total >= 70 ? "B" : total >= 50 ? "C" : total >= 30 ? "D" : "F", coverage: avail, checks: c };
}

// ---------- run one store ----------
async function runStore(store, ownId) {
  const fetchOne = store === "ios" ? apple : play;
  const search = store === "ios" ? iosSearch : playSearch;
  const results = {};
  for (const k of keywords) results[k] = await search(k);
  const rankOf = (id) => Object.fromEntries(keywords.map((k) => { const i = results[k].indexOf(String(id)); return [k, i < 0 ? null : i + 1]; }));

  const own = await fetchOne(ownId);
  if (own.error) return { own, peers: [] };
  own.ranks = rankOf(ownId);
  own.result = score(own, own.ranks);

  // Peers: named in the ledger, else the apps on top of the first keyword's results.
  const named = (cfg.peers?.[store] ?? []).map(String);
  const peerIds = (named.length ? named : (keywords[0] ? results[keywords[0]] : [])).filter((p) => p !== String(ownId)).slice(0, peerCount);
  const peers = (await pool(peerIds, 3, fetchOne)).filter((p) => !p.error);
  for (const p of peers) { p.ranks = rankOf(p.id); p.result = score(p, p.ranks); }
  const benchmark = {
    peers: peers.length,
    score_median: median(peers.map((p) => p.result.score)),
    rating_median: median(peers.map((p) => p.rating)),
    ratings_median: median(peers.map((p) => p.ratings)),
    screenshots_median: median(peers.map((p) => p.screenshots)),
    video_share: peers.length ? peers.filter((p) => p.video).length / peers.length : null,
    days_since_update_median: median(peers.map((p) => daysSince(p.updated))),
    subtitle_length_median: median(peers.map((p) => p.subtitle?.length ?? 0)),
  };
  const better = peers.filter((p) => p.result.score > own.result.score).length;
  benchmark.own_rank_among_peers = `${better + 1} of ${peers.length + 1}`;
  return { own, peers, benchmark };
}

const slim = (a) => a.error ? a : ({ id: a.id, url: a.url, title: a.title, subtitle: a.subtitle, developer: a.developer, rating: a.rating, ratings: a.ratings, screenshots: a.screenshots, video: a.video, languages: a.languages, updated: a.updated?.slice(0, 10), installs: a.installs, ranks: a.ranks, pageParsed: a.pageParsed, ...a.result });
const out = { id: A.id ?? null, date: new Date().toISOString().slice(0, 10), country, keywords, method: "public store pages + iTunes Search API; ranks approximate" };
for (const [store, raw] of [["ios", iosIn && iosId(iosIn)], ["android", androidIn && androidId(androidIn)]]) {
  if (!raw) continue;
  const r = await runStore(store, raw);
  out[store] = { own: slim(r.own), benchmark: r.benchmark ?? null, peers: r.peers.map(slim) };
}

// ---------- print ----------
for (const store of ["ios", "android"]) {
  const s = out[store]; if (!s) continue;
  const o = s.own;
  console.log(`\n${store === "ios" ? "App Store" : "Google Play"} — ${o.title ?? o.id}`);
  if (o.error) { console.log(`  ${o.error}`); continue; }
  console.log(`  score ${o.score}/100 (${o.grade}), measured ${o.coverage} of 100 points${o.pageParsed ? "" : "; store page didn't parse, lookup fields only"}`);
  for (const [k, v] of Object.entries(o.checks)) console.log(`  ${k.padEnd(17)} ${v.earned === null ? "  –" : String(v.earned).padStart(4)}/${v.max}  ${v.note ?? ""}`);
  if (s.benchmark?.peers) {
    const b = s.benchmark;
    console.log(`  peers (${b.peers}): median score ${b.score_median}, rating ${b.rating_median?.toFixed(2)}, ratings ${Math.round(b.ratings_median ?? 0).toLocaleString("en-US")}, screenshots ${b.screenshots_median}, video ${Math.round((b.video_share ?? 0) * 100)}%, updated ${b.days_since_update_median} days ago. This app ranks ${b.own_rank_among_peers}.`);
    for (const p of s.peers) console.log(`    ${String(p.score).padStart(3)}  ${p.title}  (${p.rating?.toFixed(1) ?? "–"}★, ${p.ratings?.toLocaleString("en-US")})`);
  }
}
if (A.id) console.log(`\nwrote ${writeRun(A.id, null, "aso", out)}`);
const outFile = A.flag("out", null);
if (outFile) { (await import("node:fs")).writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n"); console.log(`\nwrote ${outFile}`); }
