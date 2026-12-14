#!/usr/bin/env node
// Resolve, fade, score, explain. Merges every piece of evidence inside the window
// into one record per account (an organization), lets old signals fade, and makes
// an account a play only when it has at least `min_signals` independent signals
// (different sources) inside `window_days`, at least `min_account_scoped` of them
// about the account itself (not just its market), and a proof we can build for it.
// Ranks plays by stacked strength x fit / effort, keeps the top `max_open` per signal
// combination for up to `max_plays` combinations, drops
// the rest with a reason, and never re-proposes a dropped account until it has a
// signal about itself it didn't have when dropped. Says why every account passed or didn't.
//
// Writes $OPS_HOME/presence/<id>/out-accounts-<date>.json. With --save, also writes the
// ledger's `out.plays`, `out.dropped`, `out.hunt` (and nothing else).
//
// Usage: node score.mjs <id> [--save]
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { args, stop, readLedger, writeRun, runFiles, latestRun, writeBlock, PRESENCE, DAY, today } from "../../../lib/ops.mjs";

const { id, flag } = args();
if (!id) stop("usage: score.mjs <id> [--save]");
const L = readLedger(id);
const O = L.out;
if (!O) stop("not configured: the ledger has no out block; create it first (see the out skill)", 0);
if (O.status === "n/a") stop(`out is n/a for ${id}: ${O.reason ?? "the product's rules forbid it"}`, 0);
const S = { window_days: 30, half_life_days: 14, min_signals: 2, min_account_scoped: 1, max_open: 15, max_drafts: 3, ...(O.scoring ?? {}) };
const now = Date.parse(today());
const dir = join(PRESENCE, id);

// ---- every evidence file inside the window, deduped by evidence id ----
const files = runFiles(id, "out", "evidence");
if (!files.length) stop("not configured: no out-evidence files yet; run scout.mjs first", 0);
const evidence = new Map(), seeds = new Map(), scouts = {};
for (const f of files) {
  const d = f.read();
  if (now - Date.parse(d.date) > S.window_days * DAY * 2) continue;
  for (const e of d.evidence) evidence.set(e.id, e);
  for (const s of d.seeds ?? []) seeds.set(s.key, { ...seeds.get(s.key), ...s });
  Object.assign(scouts, d.scouts);
}

const supPath = join(dir, "out-suppression.json");
const sup = existsSync(supPath) ? JSON.parse(readFileSync(supPath, "utf8")).entries : [];
const suppressed = (a) => sup.find((s) => (s.key && s.key === a.key) || (s.domain && a.domain && (a.domain === s.domain || a.domain.endsWith(`.${s.domain}`))));
const EU = /\.(de|fr|it|es|nl|be|at|ie|pt|fi|se|dk|pl|cz|gr|hu|ro|bg|hr|si|sk|lt|lv|ee|lu|mt|cy|eu|uk|co\.uk|ch|no|is)$/i;

// ---- resolve ----
const accounts = new Map();
const acct = (key, base) => { if (!accounts.has(key)) accounts.set(key, { key, name: base?.name ?? key, domain: base?.domain ?? null, kind: base?.kind ?? null, markets: [], evidence: [] }); return accounts.get(key); };
for (const s of seeds.values()) {
  const a = acct(s.key, s);
  Object.assign(a, { name: s.name ?? a.name, domain: s.domain ?? a.domain, kind: s.kind ?? a.kind, page: s.page ?? a.page, stack: s.stack ?? a.stack, seed_url: s.url, fit_notes: s.fit_notes });
  a.markets = [...new Set([...(a.markets ?? []), ...(s.markets ?? [])])];
}
for (const e of evidence.values()) if (e.scope === "account" && e.account?.key) acct(e.account.key, e.account).evidence.push(e);
const market = new Map();
for (const e of evidence.values()) if (e.scope === "market") (market.get(e.market.key) ?? market.set(e.market.key, []).get(e.market.key)).push(e);
for (const a of accounts.values()) for (const m of a.markets) for (const e of market.get(m) ?? []) a.evidence.push(e);

// ---- fit, proof, effort (per account kind, from config) ----
const fitCfg = O.fit ?? {};
function fit(a) {
  const notes = [];
  let f = fitCfg.default ?? 1;
  if (a.domain && EU.test(a.domain) && !O.eu_policy) return { fit: 0, notes: ["EU/UK domain: skipped until a legitimate-interest assessment exists (Germany needs consent)"] };
  for (const r of fitCfg.rules ?? []) {
    const v = String(a[r.field] ?? "");
    if (new RegExp(r.match, "i").test(v)) { f *= r.times; notes.push(r.note ?? `${r.field} ~ ${r.match}: x${r.times}`); }
  }
  return { fit: Math.round(f * 100) / 100, notes };
}
function proof(a) {
  const k = O.proof?.kinds?.[a.kind] ?? O.proof?.kinds?.["*"];
  if (!k) return { ok: false, why: `no proof defined for kind ${a.kind}` };
  for (const need of k.requires ?? []) {
    if (need === "domain" && !a.domain) return { ok: false, why: "no website to build the proof from" };
    if (need === "page" && !a.page) return { ok: false, why: "no product page for this account" };
    if (need.startsWith("signal:") && !a.evidence.some((e) => e.type === need.slice(7))) return { ok: false, why: `proof needs a ${need.slice(7)} signal` };
  }
  return { ok: true, what: k.what, effort_hours: k.effort_hours ?? 1 };
}

// ---- fade and score ----
const age = (e) => Math.max(0, (now - Date.parse(e.seen)) / DAY);
const weight = (e) => Math.pow(0.5, age(e) / S.half_life_days);
const dropped = new Map((O.dropped ?? []).map((d) => [d.key, d]));
const prevRun = latestRun(id, "out", "accounts")?.data;
const prevPlays = new Set((prevRun?.plays ?? []).flatMap((p) => (p.targets ?? [p]).map((t) => t.key)));
const out = [];
for (const a of accounts.values()) {
  if (!a.evidence.length) continue; // seeds with no signal at all aren't accounts yet
  const inWin = a.evidence.filter((e) => age(e) <= S.window_days);
  const bySource = new Map();
  for (const e of inWin) { const k = e.source; if (!bySource.has(k) || weight(e) > weight(bySource.get(k))) bySource.set(k, e); }
  const sigs = [...bySource.values()];
  const acctScoped = sigs.filter((e) => e.scope === "account").length;
  // Strength: each independent source counts once at its freshest weight, raised a little
  // (up to +50%) when that source says it more than once (repeat records, a sharper rise).
  const intensity = (e) => {
    const same = inWin.filter((x) => x.source === e.source).length;
    const extra = (e.detail?.repeats ?? 1) - 1 + (same - 1) + (e.detail?.ratio !== undefined && e.detail?.base_ratio ? Math.max(0, e.detail.ratio / e.detail.base_ratio - 1.5) : 0);
    return 1 + Math.min(0.5, 0.25 * extra);
  };
  const strength = Math.round(sigs.reduce((n, e) => n + weight(e) * intensity(e), 0) * 100) / 100;
  const combo = [...new Set(sigs.map((e) => e.type))].sort().join("+");
  const f = fit(a), p = proof(a);
  const reasons = [];
  if (sigs.length < S.min_signals) reasons.push(`${sigs.length} independent signal${sigs.length === 1 ? "" : "s"} in ${S.window_days} days (needs ${S.min_signals})`);
  if (acctScoped < S.min_account_scoped) reasons.push("no signal about the account itself, only its market");
  if (!p.ok) reasons.push(`no proof: ${p.why}`);
  if (f.fit === 0) reasons.push(f.notes[0]);
  const s = suppressed(a);
  if (s && (!s.until || s.until > today())) reasons.push(`suppressed: ${s.reason}${s.until ? ` until ${s.until}` : ""}`);
  const d = dropped.get(a.key);
  // Market signals re-fire every run, so only a new signal about the account itself revives a dropped one.
  const newSince = d ? sigs.filter((e) => e.scope === "account" && !(d.evidence ?? []).includes(e.id)) : sigs;
  if (d && !newSince.length) reasons.push(`dropped ${d.date} (${d.reason}); no new signal since`);
  const passes = !reasons.length;
  const rank = passes ? Math.round((strength * f.fit / (p.effort_hours ?? 1)) * 100) / 100 : 0;
  out.push({ key: a.key, name: a.name, kind: a.kind, domain: a.domain, page: a.page ?? null, markets: a.markets, passes, rank, strength, fit: f.fit, fit_notes: f.notes,
    combo, signals: sigs.map((e) => ({ id: e.id, type: e.type, scope: e.scope, source: e.source, url: e.url, quote: e.quote, seen: e.seen, age_days: Math.round(age(e)), weight: Math.round(weight(e) * 100) / 100, detail: e.detail })),
    proof: p, why: passes ? `passes: ${sigs.length} independent signals (${combo}), ${acctScoped} about the account, proof: ${p.what}` : reasons.join("; ") });
}
out.sort((x, y) => y.rank - x.rank || y.strength - x.strength);

// ---- hunt: a play is one signal combination with a small batch of targets ----
// Each signal combination is its own play with its own batch: the top `max_open` targets
// per combination (default 15, the batch cap until a play proves traction), for at most
// `max_plays` combinations (default 3). One global top 15 lets the freshest combination crowd
// out every other, so no second combination could ever be compared. Drop the rest with a
// reason and never re-propose them until they show a new signal.
S.max_plays ??= 3;
const passing = out.filter((a) => a.passes);
const combos = [...new Set(passing.map((a) => a.combo))].slice(0, S.max_plays);
const open = passing.filter((a) => combos.includes(a.combo) && passing.filter((b) => b.combo === a.combo).indexOf(a) < S.max_open);
const overflow = passing.filter((a) => !open.includes(a)).map((a) => ({ key: a.key, name: a.name, date: today(), reason: combos.includes(a.combo) ? `ranked ${a.rank}, below the top ${S.max_open} of ${a.combo} this run` : `${a.combo} is past the ${S.max_plays} plays open this run`, evidence: a.signals.map((s) => s.id) }));
// Drafts: the best target of each play first, then by rank, up to max_drafts per product.
const draftKeys = new Set([...combos.map((c) => open.find((a) => a.combo === c)), ...open].filter(Boolean).map((a) => a.key).filter((k, i, l) => l.indexOf(k) === i).slice(0, S.max_drafts));
const faded = [...prevPlays].filter((k) => !open.some((a) => a.key === k)).map((k) => {
  const a = out.find((x) => x.key === k);
  return { key: k, name: a?.name ?? k, date: today(), reason: a ? `signals faded or fell out of the window: ${a.why}` : "no signal left inside the window", evidence: a?.signals.map((s) => s.id) ?? [] };
});
const fresh = open.filter((a) => !prevPlays.has(a.key)).map((a) => a.key);
const sourcesChecked = Object.entries(scouts).map(([n, s]) => `${n}: ${s.status}${s.checked?.length ? ` (${s.checked.join("; ").slice(0, 160)})` : ""}`);

const res = {
  id, date: today(), settings: S, evidence_files: files.map((f) => f.file),
  counts: { evidence: evidence.size, accounts: out.length, passing: passing.length, open: open.length, dropped_now: overflow.length + faded.length,
    by_reason: out.filter((a) => !a.passes).reduce((m, a) => { const r = a.why.split(";")[0].replace(/\d+ independent signals?/, "N independent signals").replace(/ranked [\d.]+/, "ranked"); m[r] = (m[r] ?? 0) + 1; return m; }, {}) },
  plays: Object.values(open.reduce((m, a, i) => { (m[a.combo] ??= { combo: a.combo, targets: [] }).targets.push({ ...a, draft: draftKeys.has(a.key) }); return m; }, {})),
  new_since_last_run: fresh, faded, overflow,
  hunt: open.length ? `${fresh.length} new account${fresh.length === 1 ? "" : "s"} crossed the threshold; ${faded.length} faded` : `none found. Sources checked: ${sourcesChecked.join(" | ") || "none"}`,
  sources_checked: sourcesChecked,
  accounts: out,
};
const file = writeRun(id, "out", "accounts", res);

if (flag("save")) {
  try {
    writeBlock(id, "out", (b) => {
      // Approved, sent or judged plays stay as they are, and so does an open play this scorer
      // marked `hand_made: true` (researched by hand, like city pilots). An open play the scorer makes
      // again keeps its id, pipeline plan and bet; only its targets are re-ranked (2026-12: a
      // save wiped a hand-made play and every pipeline plan).
      const made = new Set(res.plays.map((p) => p.combo));
      const prevOpen = new Map((b.plays ?? []).filter((p) => p.status === "open" && made.has(p.combo)).map((p) => [p.combo, p]));
      const keep = (b.plays ?? []).filter((p) => (p.status && p.status !== "open") || (p.status === "open" && p.hand_made));
      const have = new Set(keep.map((p) => p.combo));
      b.plays = [...keep, ...res.plays.filter((p) => !have.has(p.combo)).map((p) => ({
        id: prevOpen.get(p.combo)?.id ?? `out-${today()}-${p.combo.replace(/[^a-z0-9]+/gi, "-")}`, combo: p.combo, status: "open", found: prevOpen.get(p.combo)?.found ?? today(),
        targets: p.targets.map((a) => ({ key: a.key, name: a.name, kind: a.kind, rank: a.rank, signals: a.signals.map((s) => ({ id: s.id, type: s.type, url: s.url, seen: s.seen })), draft: a.draft ? "pending" : null })),
        proof: p.targets[0].proof.what,
        pipeline: prevOpen.get(p.combo)?.pipeline ?? { status: "plan-only", plan: null, paths_to_delete_if_killed: [] },
        bet: prevOpen.get(p.combo)?.bet ?? { metric: "positive_replies", min_count: 1, source: "replies", before: 0, sends: 0, kill_date: new Date(now + 21 * DAY).toISOString().slice(0, 10), verdict: "pending" },
      }))];
      const d = new Map((b.dropped ?? []).map((x) => [x.key, x]));
      for (const x of [...overflow, ...faded]) d.set(x.key, x);
      b.dropped = [...d.values()];
      b.hunt = { date: today(), file: file.split("/").pop(), open: open.length, new: fresh.length, faded: faded.length, note: res.hunt.slice(0, 400) };
      return b;
    });
  } catch (e) { stop(String(e.message ?? e)); }
}
console.log(`${id} out accounts ${res.date}: ${res.counts.accounts} accounts, ${res.counts.passing} pass, ${res.counts.open} open. ${res.hunt}`);
for (const p of res.plays) console.log(`  play ${p.combo}: ${p.targets.map((t) => `${t.rank} ${t.name}${t.draft ? " (draft)" : ""}`).join(", ")}`);
for (const [r, n] of Object.entries(res.counts.by_reason)) console.log(`  not passing (${n}): ${r}`);
console.log(`wrote ${file}${flag("save") ? " and the ledger's out block" : ""}`);
