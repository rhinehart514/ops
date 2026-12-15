#!/usr/bin/env node
// Load the product before judging anything. Resolves which product and screen this is (an id,
// a URL matched against every ledger's origin and core screens, or a screenshot with --product),
// then prints what is in effect for it: the screen's job and intent, the taste files, the
// owner's verdicts on this screen, cases, DESIGN.md, peers, predictions, bookkeeping, the blind
// gate and the latest runs. It ends with what to return to the owner: every low-confidence item,
// one line each with its evidence. Read-only except its own run file.
//
// Usage: node context.mjs (<id> | --url=<url> | --shot=<path> --product=<id>) [--screen=<screen-id>] [--json]
import { existsSync, readFileSync } from "node:fs";
import { join, basename, resolve } from "node:path";
import { args, stop, writeRun, runFiles, today, home, quote, ledgerPath } from "../../../lib/ops.mjs";
import { repoOf, TASTE_DIR, SKILL_DIR, predictionLog, normHeading, blindCalibration, verdicts, requireValues } from "./uselib.mjs";
import { useLedgers, resolveUrl, readLog, repoFile, parseLog, aboutScreen, ageDays, shortDate } from "./composelib.mjs";

const { id: argId, flag } = args();
requireValues(flag, ["url", "shot", "product", "screen"]);
const url = flag("url"), shot = flag("shot"), productFlag = flag("product"), screenFlag = flag("screen"), asJson = flag("json") === true;
if (!argId && !url && !shot) stop("usage: context.mjs (<id> | --url=<url> | --shot=<path> --product=<id>) [--screen=<screen-id>] [--json]");
const lowConf = [];
const flagLow = (what, evidence) => lowConf.push({ what, evidence });

// ---------- product and screen ----------
const product = { resolution: "unresolved", how: null, id: null };
const screenR = { resolution: "unresolved", how: null };
let L = null, screen = null;
const ledgers = useLedgers();
if (url && url !== true) {
  const r = resolveUrl(url);
  if (r.id) {
    product.id = r.id; product.resolution = "resolved"; product.how = `host of ${url}`; L = r.L;
    if (r.also_matched?.length) product.also_matched = r.also_matched;
    if (r.screen) { screen = r.screen; screenR.resolution = r.ambiguous ? "ambiguous" : "resolved"; screenR.how = r.ambiguous ? `path ties between ${r.ambiguous.join(", ")}; took ${r.screen.id}` : `path ${new URL(url).pathname} matched ${r.screen.path}`; }
    else screenR.how = `no core screen path matches ${new URL(url).pathname}`;
    screenR.candidates = r.candidates;
  } else product.how = r.why;
} else if (argId) { product.id = argId; product.resolution = "resolved"; product.how = "given"; }
else if (shot) {
  if (productFlag && productFlag !== true) { product.id = String(productFlag); product.resolution = "resolved"; product.how = "--product"; }
  else { product.how = "a screenshot alone can't say which product it is: pass --product=<id>"; product.choices = ledgers.map((x) => x.id); }
}
if (product.id && !L) {
  if (!existsSync(ledgerPath(product.id))) stop(`no ledger at ${ledgerPath(product.id)}. Start one with: node ledger.mjs ${product.id} --create --domain=<domain|none>`);
  L = JSON.parse(readFileSync(ledgerPath(product.id), "utf8"));
}
const U = L?.use ?? {};
const screens = U.core_screens ?? [];
if (screenFlag && screenFlag !== true && L) {
  screen = screens.find((s) => s.id === screenFlag) ?? null;
  screenR.resolution = screen ? "resolved" : "unresolved"; screenR.how = screen ? "--screen" : `no core screen ${screenFlag}; core screens: ${screens.map((s) => s.id).join(", ")}`;
} else if (!screen && shot && L) {
  // A shot's file name often carries the screen id (use-shots/jobs-desktop-first.jpg).
  const stem = basename(String(shot)).toLowerCase();
  const hit = screens.filter((s) => stem.startsWith(`${s.id}-`) || stem.startsWith(`${s.id}.`) || stem === s.id).sort((a, b) => b.id.length - a.id.length)[0];
  if (hit) { screen = hit; screenR.resolution = "guessed"; screenR.how = `file name ${basename(String(shot))} starts with ${hit.id}`; }
  else screenR.how = "pass --screen=<id>: the file name doesn't name a core screen";
} else if (!screen && !url) screenR.how = "no --screen given";
if (product.resolution !== "resolved") flagLow("Product unresolved", product.how);
if (L && screenR.resolution !== "resolved") flagLow(`Screen ${screenR.resolution}`, screenR.how ?? "");

const out = { id: product.id, date: today(), input: { url: url || null, shot: shot ? resolve(home(String(shot))) : null, screen: screenFlag || null }, product, screen_resolution: screenR };
if (!L) { finish(); process.exit(0); }

// ---------- product ----------
const repo = repoOf(product.id, U);
const origin = U.serve?.origin ?? (L.domain && L.domain !== "none" ? `https://${L.domain}` : null);
out.product = { ...product, repo_path: repo.path ?? null, ref: repo.ref ?? null, shared: !!(U.repo?.shared_checkout || repo.ref), origin, mode: U.mode ?? null };
out.screen = screen ? {
  id: screen.id, path: screen.path ?? null, job: screen.job ?? null, intent: screen.intent ?? null, first_action: screen.first_action ?? null,
  lead_capability: screen.lead_capability ?? null, alternatives: screen.alternatives ?? null, who_does_job: screen.who_does_job ?? null,
} : null;
out.core_screens = screens.map((s) => ({ id: s.id, path: s.path }));
if (screen && !screen.lead_capability) flagLow(`Screen ${screen.id} has no lead_capability`, "use.core_screens entry has no lead_capability: what this screen must do better than anything else isn't written");

// ---------- taste ----------
const tasteFile = (f) => { const own = join(TASTE_DIR, f), def = join(SKILL_DIR, "references", f);
  return existsSync(own) ? { file: f, source: "own", path: own } : existsSync(def) ? { file: f, source: "skill default", path: def } : { file: f, source: "none", path: null }; };
const reactionsPath = join(TASTE_DIR, "reactions.md");
const reactionEntries = existsSync(reactionsPath) ? readFileSync(reactionsPath, "utf8").split("\n").filter((l) => /^- \d{4}-\d{2}-\d{2} · /.test(l)).length : 0;
out.taste = { files: ["taste.md", "voice.md", "references.md"].map(tasteFile), reactions: { path: reactionsPath, exists: existsSync(reactionsPath), entries: reactionEntries } };

// ---------- verdicts ----------
const log = readLog(product.id, U);
const entries = parseLog(log.text, repo);
const byDate = [...entries].sort((a, b) => String(b.date).localeCompare(String(a.date)));
const brief = (v) => ({ heading: v.heading, date: v.date, kind: v.kind, stage: v.stage, quote: v.quote_full ? quote(v.quote_full, 400) : null, shot: v.shot_path ?? null, shot_exists: v.shot_exists, reacted_to: v.reacted_to ? quote(v.reacted_to, 300) : null });
const forScreen = screen ? byDate.map((v) => ({ v, m: aboutScreen(v, screen) })).filter((x) => x.m).map(({ v, m }) => ({ ...brief(v), matched_by: `${m.how} "${m.term}"` })) : [];
out.verdicts = { log: { path: repo.verdicts, source: log.source, entries: entries.length }, for_screen: forScreen,
  newest_accepts: byDate.filter((v) => v.kind === "accept").slice(0, 5).map(brief), newest_rejects: byDate.filter((v) => v.kind === "reject").slice(0, 5).map(brief) };
if (log.text == null) flagLow("No verdict log", `${repo.verdicts}: ${log.source}`);

// ---------- cases, DESIGN.md ----------
const casesDir = U.repo?.cases ?? "design/cases";
const cases = repoFile(repo, `${casesDir}/INDEX.md`);
out.cases = { path: `${casesDir}/INDEX.md`, source: cases.source, lines: cases.text ? cases.text.split("\n").filter((l) => l.trim()) : [] };
const dm = repoFile(repo, "DESIGN.md");
out.design_md = { path: "DESIGN.md", source: dm.source, exists: dm.text != null, bytes: dm.text != null ? Buffer.byteLength(dm.text) : null, headings: dm.text ? dm.text.split("\n").filter((l) => /^## /.test(l)).map((l) => l.slice(3).trim()) : [] };

// ---------- peers ----------
const peers = (U.peers ?? []).map((p) => { const age = ageDays(p.looked); return { name: p.name, url: p.url, job: p.job ?? null, looked: p.looked ?? null, age_days: age, stale: age == null || age > 30 }; });
out.peers = peers;
if (!peers.length) flagLow("No peers", "use.peers is empty");
for (const p of peers.filter((x) => x.stale)) flagLow(`Peer ${p.name} is stale`, p.looked ? `looked ${p.looked}, ${p.age_days} days ago (over 30)` : "never looked at (no date)");

// ---------- predictions ----------
const preds = [...(U.predictions ?? []).map((p) => ({ id: p.id, date: p.date, what: p.what ?? null, predicted: p.predicted ?? null, outcome: p.outcome ?? null, from: "ledger" })),
  ...predictionLog(product.id).lines.map((p) => ({ id: p.id, date: p.date, predicted: p.predicted, outcome: p.outcome && p.outcome !== "none" ? p.outcome : null, from: "private log" }))];
const open = preds.filter((p) => !p.outcome).sort((a, b) => String(a.date).localeCompare(String(b.date)));
out.predictions = { total: preds.length, open: open.length, resolved: preds.length - open.length, oldest_open: open[0] ? { id: open[0].id, date: open[0].date, age_days: ageDays(open[0].date) } : null };
const oldOpen = open.filter((p) => (ageDays(p.date) ?? 0) > 14);
if (oldOpen.length) flagLow(`${oldOpen.length} open predictions older than 14 days`, oldOpen.slice(0, 4).map((p) => `${p.id} (${p.date})`).join(", "));

// ---------- bookkeeping ----------
const shownHeads = new Set((U.shown ?? []).map((s) => normHeading(s.verdict_heading)).filter(Boolean));
const logHeads = new Set(entries.map((v) => normHeading(v.heading)));
const unreconciled = entries.filter((v) => !shownHeads.has(normHeading(v.heading))).map((v) => v.heading);
const dangling = (U.shown ?? []).filter((s) => s.verdict_heading && !logHeads.has(normHeading(s.verdict_heading))).map((s) => ({ id: s.id, verdict_heading: s.verdict_heading }));
out.bookkeeping = { shown: (U.shown ?? []).length, log_entries: entries.length, not_in_shown: unreconciled, shown_heading_not_in_log: dangling };
if (unreconciled.length) flagLow(`${unreconciled.length} of ${entries.length} verdicts aren't reconciled into use.shown`, `newest: "${unreconciled[0]}"`);
if (dangling.length) flagLow(`${dangling.length} use.shown entries name a heading the log doesn't have`, dangling.map((d) => `${d.id}: "${d.verdict_heading}"`).join("; "));

// ---------- blind gate ----------
const blinds = runFiles(product.id, "use", "blind").map((f) => { let d = null; try { d = f.read(); } catch {} return { file: f.file, date: f.date, screen: d?.screen ?? null, parity: d?.parity ?? null, bar: d?.bar ?? 40, status: d?.status ?? null, pass: d?.pass ?? null }; });
// One rule for the gate, shared with eval-use (uselib's blindCalibration): a run passes on its own status.
const cal = blindCalibration(product.id, U, verdicts(log.text));
const why = [];
if (cal.gate !== "calibrated") {
  if (cal.accepted_with_blind_run < 2) why.push(`${cal.accepted_with_blind_run} blind runs within ${cal.window_days} days of a material-stage accept; needs 2`);
  if (cal.blind_runs >= 5 && cal.share_passing < 20) why.push(`${cal.passing} of ${cal.blind_runs} runs passed the gate (${cal.share_passing}%, under 20%)`);
  if (!why.length) why.push(cal.meaning);
}
out.blind_gate = { runs: cal.blind_runs, passed: cal.passing, share_passed: cal.share_passing, runs_on_material_accept_screens: cal.accepted_with_blind_run,
  status: cal.blind_runs ? cal.gate : "incomplete", why, rule: cal.rule, latest: blinds.slice(-3).reverse() };
if (out.blind_gate.status !== "calibrated") flagLow(`Blind gate ${out.blind_gate.status}`, why.join("; "));

// ---------- last runs ----------
out.last_runs = Object.fromEntries(["look", "cold", "floor", "spec"].map((k) => { const f = runFiles(product.id, "use", k).at(-1); return [k, f ? { date: f.date, file: f.file } : null]; }));

// ---------- accepted directions nothing shows were built ----------
if (screen) {
  const exps = U.experiments ?? [];
  const built = (v) => byDate.some((w) => w.date > v.date && w.stage === "material" && aboutScreen(w, screen))
    || exps.some((e) => (e.screens ?? []).includes(screen.id) && e.shipped && String(e.shipped) >= String(v.date));
  const open = byDate.filter((v) => (v.kind === "accept" || v.kind === "direction") && v.stage === "sketch" && aboutScreen(v, screen) && !built(v));
  out.unbuilt_accepts = open.map((v) => ({ heading: v.heading, date: v.date, kind: v.kind }));
  for (const v of open.slice(0, 5)) {
    flagLow(`${v.kind === "accept" ? "Accepted" : "Direction given"} for ${screen.id}, nothing shows it built`,
      `${shortDate(v.date)} ${v.kind === "accept" ? "accepted" : "gave the direction"} "${v.subject}" for ${screen.path ?? screen.id}; is that what's live?`);
  }
}
finish();

// ---------- output ----------
function finish() {
  out.return_to_owner = lowConf;
  const f = product.id ? writeRun(product.id, "use", "context", out) : null;
  if (asJson) { console.log(JSON.stringify(out, null, 2)); return; }
  const P = [];
  const p = out.product;
  P.push("Product");
  P.push(`  ${p.id ?? "unresolved"}${p.how ? ` (${p.how})` : ""}`);
  if (p.choices) P.push(`  products with a use block: ${p.choices.join(", ")}`);
  if (p.repo_path !== undefined) {
    P.push(`  repo ${p.repo_path ?? "none"}${p.ref ? ` at ${p.ref}` : ""}${p.shared ? " (shared checkout: read only, never written)" : ""}`);
    P.push(`  origin ${p.origin ?? "none"}`);
  }
  if (out.screen !== undefined) {
    P.push("", "Screen");
    if (!out.screen) P.push(`  ${screenR.resolution}: ${screenR.how ?? ""}`, `  core screens: ${out.core_screens.map((s) => `${s.id} ${s.path}`).join(", ")}`);
    else {
      const s = out.screen, nw = (x) => (x == null ? "not written" : Array.isArray(x) ? x.join("; ") : typeof x === "object" ? JSON.stringify(x) : x);
      P.push(`  ${s.id}  ${s.path ?? ""}${screenR.resolution !== "resolved" ? `  (${screenR.resolution}: ${screenR.how})` : ""}`);
      for (const k of ["job", "intent", "first_action", "lead_capability", "alternatives", "who_does_job"]) P.push(`  ${k.replace(/_/g, " ")}: ${nw(s[k])}`);
    }
  }
  if (out.taste) {
    P.push("", "Taste in effect");
    for (const t of out.taste.files) P.push(`  ${t.file.padEnd(14)} ${t.source}${t.path ? `  ${t.path}` : ""}`);
    P.push(`  reactions.md   ${out.taste.reactions.exists ? `${out.taste.reactions.entries} entries` : "not compiled (node taste.mjs reactions --write)"}`);
  }
  if (out.verdicts) {
    const V = out.verdicts, line = (v) => `  ${v.date} · ${v.kind} · ${v.stage} · ${v.heading.split(" · ").slice(1, -1).join(" · ") || v.heading}`;
    P.push("", `Verdicts for this screen (log: ${V.log.entries} entries, read from ${V.log.source})`);
    if (!out.screen) P.push("  no screen chosen");
    else if (!V.for_screen.length) P.push("  none");
    for (const v of V.for_screen) { P.push(`${line(v)}   [${v.matched_by}]`); if (v.quote) P.push(`      > ${quote(v.quote, 220)}`); if (v.shot) P.push(`      shot ${v.shot}${v.shot_exists === false ? " (missing on disk)" : ""}`); }
    P.push("  Newest accepts:"); for (const v of V.newest_accepts) P.push(`  ${line(v)}`);
    P.push("  Newest rejects:"); for (const v of V.newest_rejects) P.push(`  ${line(v)}`);
  }
  if (out.cases) {
    P.push("", `Cases (${out.cases.path}: ${out.cases.source})`);
    if (!out.cases.lines.length) P.push("  none"); for (const l of out.cases.lines.slice(0, 30)) P.push(`  ${l}`);
    P.push("", "DESIGN.md");
    P.push(out.design_md.exists ? `  ${out.design_md.bytes} bytes (${out.design_md.source}); ## ${out.design_md.headings.join(" | ")}` : `  absent at ${p.ref ?? "disk"}`);
  }
  if (out.peers) {
    P.push("", "Peers");
    if (!out.peers.length) P.push("  none");
    for (const x of out.peers) P.push(`  ${x.name} ${x.url}  looked ${x.looked ?? "never"}${x.age_days != null ? `, ${x.age_days} day${x.age_days === 1 ? "" : "s"}` : ""}${x.stale ? "  STALE" : ""}`);
    const pr = out.predictions;
    P.push("", "Predictions", `  ${pr.open} open, ${pr.resolved} resolved${pr.oldest_open ? `; oldest open ${pr.oldest_open.id} (${pr.oldest_open.date}, ${pr.oldest_open.age_days} days)` : ""}`);
    const bk = out.bookkeeping;
    P.push("", "Bookkeeping", `  ${bk.not_in_shown.length} of ${bk.log_entries} verdict headings aren't in use.shown (${bk.shown} shown)`);
    for (const h of bk.not_in_shown.slice(0, 6)) P.push(`    ${h}`);
    if (bk.not_in_shown.length > 6) P.push(`    … ${bk.not_in_shown.length - 6} more in the run file`);
    for (const d of bk.shown_heading_not_in_log) P.push(`  ${d.id} names "${d.verdict_heading}", which the log doesn't have`);
    const g = out.blind_gate;
    P.push("", "Blind gate", `  ${g.status}: ${g.runs} runs, ${g.passed} passed the gate${g.share_passed != null ? ` (${g.share_passed}%)` : ""}; ${g.runs_on_material_accept_screens} on screens with a material-stage accept`);
    for (const w of g.why) P.push(`  ${w}`);
    P.push("", "Last runs", `  ${Object.entries(out.last_runs).map(([k, v]) => `${k} ${v?.date ?? "never"}`).join(", ")}`);
  }
  P.push("", "Return to the owner");
  if (!lowConf.length) P.push("  nothing low-confidence found");
  for (const x of lowConf) P.push(`  - ${x.what}: ${x.evidence}`);
  P.push("", f ? `wrote ${f}` : "no run file: the product is unresolved, so there is no run folder to write to");
  console.log(P.join("\n"));
}
