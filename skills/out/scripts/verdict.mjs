#!/usr/bin/env node
// Verdicts and learning, from real sources only:
//   sends        the ledger's play targets marked sent by a person (date + channel)
//   replies      $OPS_HOME/presence/<id>/out-replies-*.json, saved from the owner's mailbox
//                connector (thread ids, sender domain, rule-based class; see SKILL.md,
//                Channels). Never typed counts.
//   proof opens  the product's own request logs, aggregate per proof path: --logs=<Apache or
//                nginx combined log file>, or out.sources.proof_opens.source naming a
//                request-log source (gcloud-logging or access-log) in the ledger's `sources`
//   activations  out.sources.activations: a JSON file of { "<account key>": count }, else missing
// Circuit breakers stop a play at once, whatever the sample: bounce rate >= bounce_stop,
// any spam complaint at low volume or a complaint rate >= complaint_stop.
// Verdicts per play: kept, harmed or inconclusive, with the family's minimum sample
// (min_sample.sends exposures and min_sample.replies conversions). At the kill date, a
// play that isn't kept is listed for KILL with its pipeline paths for a delete PR.
// Learning: sends, replies, positive replies and activations credited to each signal
// combination, with a reply rate only once a combination has per_combo_sends sends.
//
// Usage: node verdict.mjs <id> [--logs=<file>] [--save]
import { readFileSync, existsSync } from "node:fs";
import { args, stop, readLedger, writeRun, runFiles, writeBlock, home, configFile, DAY, today } from "../../../lib/ops.mjs";
import { context, measure } from "../../../lib/sources.mjs";

const { id, flag } = args();
if (!id) stop("usage: verdict.mjs <id> [--logs=<file>] [--save]");
const L = readLedger(id);
const O = L.out;
if (!O) stop("not configured: the ledger has no out block", 0);
if (O.status === "n/a") stop(`out is n/a for ${id}: ${O.reason ?? ""}`, 0);
const B = { bounce_stop: 0.02, complaint_stop: 0.003, ...(O.breakers ?? {}) };
const M = { sends: 100, replies: 10, per_combo_sends: 30, ...(O.min_sample ?? {}) };
const missing = [];

// ---- sends: only what a person marked sent ----
const plays = O.plays ?? [];
const sent = plays.flatMap((p) => (p.targets ?? []).filter((t) => t.sent).map((t) => ({ play: p.id, combo: p.combo, key: t.key, sent: t.sent, channel: t.channel ?? "email", proof_path: t.proof_path ?? null })));

// ---- replies: saved thread metadata, re-classified by rule where a rule can tell ----
const RULES = [
  { cls: "bounce", test: (r) => /mailer-daemon|postmaster/i.test(r.from_local ?? "") || /undeliverable|delivery status notification|returned mail|address not found/i.test(r.subject ?? "") },
  { cls: "auto-reply", test: (r) => /automatic reply|auto(matic)?[- ]?reply|out of (the )?office|away from/i.test(r.subject ?? "") || r.auto_submitted === true },
  { cls: "complaint", test: (r) => /\b(spam|reported|harass)/i.test(r.snippet ?? "") },
  { cls: "unsubscribe", test: (r) => /^\s*(no|stop|unsubscribe|remove( me)?|not interested)\b/i.test(r.snippet ?? "") },
];
const replies = [];
for (const f of runFiles(id, "out", "replies")) for (const r of f.read().replies ?? []) {
  const rule = RULES.find((x) => x.test(r));
  replies.push({ ...r, cls: rule ? rule.cls : r.class ?? "unclassified", by: rule ? "rule" : r.class ? "agent" : "none", file: f.file });
}
const seenThreads = new Set();
const uniq = replies.filter((r) => !seenThreads.has(r.thread_id) && seenThreads.add(r.thread_id));
if (!replies.length && O.sources?.replies?.status !== "ok") missing.push({ source: "replies", why: O.sources?.replies?.note ?? "no replies file yet", fix: "after the owner approves the mailbox connector, run the replies step in SKILL.md" });

// ---- proof opens: request logs, aggregate per path, crawlers and our own loads dropped ----
const opens = {};
const paths = [...new Set(sent.map((s) => s.proof_path).filter(Boolean))];
if (paths.length) {
  const logFile = flag("logs") ? home(String(flag("logs"))) : null;
  const src = O.sources?.proof_opens?.source;
  if (logFile && existsSync(logFile)) {
    for (const line of readFileSync(logFile, "utf8").split("\n")) {
      const m = line.match(/"GET ([^ ]+) HTTP[^"]*" (\d{3}) .*?"[^"]*" "([^"]*)"/);
      if (!m || m[2] !== "200" || /bot|crawl|spider|preview|slurp|facebookexternalhit|HeadlessChrome|ops-check/i.test(m[3]) || /[?&]ops-check=/.test(m[1])) continue;
      const p = m[1].split("?")[0];
      if (paths.includes(p)) opens[p] = (opens[p] ?? 0) + 1;
    }
  } else if (src) {
    const ctx = context(L, O);
    const w = { from: Date.now() - 30 * DAY, to: Date.now() };
    for (const p of paths) {
      const r = await measure(ctx, { id: `open:${p}`, source: src, needle: p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), path: `^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, status: "^200$" }, w, { excludeSelf: true });
      if (r?.count != null) opens[p] = r.count;
    }
    missing.push(...ctx.missing);
  } else missing.push({ source: "proof_opens", why: O.sources?.proof_opens?.why ?? "no log source", fix: O.sources?.proof_opens?.fix ?? "name a request-log source in out.sources.proof_opens.source, or pass --logs=<access log>" });
}

// ---- activations: only from a script-readable aggregate ----
let activations = null;
const A = O.sources?.activations;
const aPath = A?.kind === "file" ? home(A.path) ?? configFile(id, "activations.json") : null;
if (aPath && existsSync(aPath)) activations = JSON.parse(readFileSync(aPath, "utf8")); // { "<account key>": count }
else missing.push({ source: "activations", why: A?.why ?? "no source", fix: A?.fix ?? "a daily aggregate of activations by organization, as JSON" });

// ---- per play: counts, breakers, verdict ----
const cls = (key, c) => uniq.filter((r) => r.target_key === key && r.cls === c).length;
const result = plays.map((p) => {
  const ts = (p.targets ?? []).filter((t) => t.sent);
  const n = ts.length;
  const count = (c) => ts.reduce((s, t) => s + cls(t.key, c), 0);
  const c = { sends: n, bounces: count("bounce"), complaints: count("complaint"), unsubscribes: count("unsubscribe"), not_now: count("not-now"), positive: count("positive"), auto: count("auto-reply"),
    replies: ts.reduce((s, t) => s + uniq.filter((r) => r.target_key === t.key && !["bounce", "auto-reply"].includes(r.cls)).length, 0),
    activations: activations ? ts.reduce((s, t) => s + (activations[t.key] ?? 0), 0) : null,
    proof_opens: ts.some((t) => t.proof_path) ? ts.reduce((s, t) => s + (opens[t.proof_path] ?? 0), 0) : null };
  const breakers = [];
  if (n && c.bounces / n >= B.bounce_stop) breakers.push(`bounce rate ${(100 * c.bounces / n).toFixed(1)}% >= ${(100 * B.bounce_stop).toFixed(1)}%`);
  if (c.complaints && (n < 1000 || c.complaints / n >= B.complaint_stop)) breakers.push(`${c.complaints} spam complaint${c.complaints > 1 ? "s" : ""} (stop at any complaint below 1,000 sends; Gmail's line is 0.3%)`);
  let verdict = "inconclusive", why;
  if (breakers.length) { verdict = "harmed"; why = `circuit breaker: ${breakers.join("; ")}`; }
  else if (n < M.sends || c.replies < M.replies) why = `${n} sends and ${c.replies} replies; the minimum is ${M.sends} sends and ${M.replies} replies`;
  else if (c.positive >= (p.bet?.min_count ?? 1)) { verdict = "kept"; why = `${c.positive} positive replies from ${n} sends`; }
  else { verdict = "harmed"; why = `${n} sends, ${c.positive} positive replies, ${c.unsubscribes} asked to stop`; }
  const kill = verdict === "harmed" || (p.bet?.kill_date && today() >= p.bet.kill_date && verdict !== "kept");
  return { play: p.id, combo: p.combo, status: p.status, counts: c, verdict, why, stop_now: breakers.length > 0,
    kill: kill ? { reason: why, delete_pr_paths: p.pipeline?.paths_to_delete_if_killed ?? [], repo: p.pipeline?.repo ?? null } : null };
});

// ---- learning: credit outcomes to signal combinations ----
const combos = {};
for (const r of result) {
  const x = combos[r.combo] ??= { sends: 0, replies: 0, positive: 0, unsubscribes: 0, activations: 0, plays: 0 };
  x.plays++; x.sends += r.counts.sends; x.replies += r.counts.replies; x.positive += r.counts.positive; x.unsubscribes += r.counts.unsubscribes; x.activations += r.counts.activations ?? 0;
}
for (const x of Object.values(combos)) x.reply_rate = x.sends >= M.per_combo_sends ? Math.round(1000 * x.replies / x.sends) / 10 : `n/a below ${M.per_combo_sends} sends`;
// Which signal types preceded the replies that did happen: a hint for new signal types to scout.
const precededReplies = {};
for (const r of uniq.filter((x) => ["positive", "not-now"].includes(x.cls))) {
  const t = plays.flatMap((p) => p.targets ?? []).find((t) => t.key === r.target_key);
  for (const s of t?.signals ?? []) precededReplies[s.type] = (precededReplies[s.type] ?? 0) + 1;
}

const res = { id, date: today(), breakers: B, min_sample: M, sends: sent.length, replies: { total: uniq.length, by_class: uniq.reduce((m, r) => (m[r.cls] = (m[r.cls] ?? 0) + 1, m), {}), classified_by: uniq.reduce((m, r) => (m[r.by] = (m[r.by] ?? 0) + 1, m), {}) },
  proof_opens: opens, plays: result, learning: { combos, preceded_replies: precededReplies }, missing };
const file = writeRun(id, "out", "verdict", res);
if (flag("save")) {
  try {
    writeBlock(id, "out", (b) => {
      b.learning = { date: today(), file: file.split("/").pop(), combos, preceded_replies: precededReplies };
      for (const p of b.plays ?? []) { const r = result.find((x) => x.play === p.id); if (r && p.bet) { p.bet.verdict = r.verdict; p.bet.why = r.why; p.bet.counts = r.counts; if (r.kill) p.kill = r.kill; } }
      return b;
    });
  } catch (e) { stop(String(e.message ?? e)); }
}
console.log(`${id} out verdict ${res.date}: ${sent.length} sends, ${uniq.length} replies, ${plays.length} plays`);
for (const r of result) console.log(`  ${r.verdict} ${r.combo}: ${r.why}${r.kill ? ` KILL -> delete ${r.kill.delete_pr_paths.join(", ") || "(no pipeline)"}` : ""}`);
for (const m of missing) console.log(`  not measured: ${m.source}: ${m.why}${m.fix ? `. Fix: ${m.fix}` : ""}`);
console.log(`wrote ${file}`);
