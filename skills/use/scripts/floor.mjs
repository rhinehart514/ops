#!/usr/bin/env node
// The floor: the repo's own design lint and index sync, measured, never typed in.
// Passing it is required and adds nothing to the score.
//
// use.floor.lint.kind:
//   oxlint   - runs `cmd` (must print oxlint JSON, e.g. `oxlint -c … -f json src`) in repo/cwd
//   eslint   - runs `cmd` (must print ESLint JSON, e.g. `pnpm exec eslint -f json src`)
//   baseline - reads the committed per-rule, per-file baseline (repo.ref for a shared checkout)
//              and how it changed in git history; nothing is run in the working tree
// use.floor.index: { file, dirs, alias, ignore } compares component files with the index.
//
// Every check gets a status: pass | fail | incomplete | n/a. Missing configuration or evidence is
// "incomplete", never pass. A committed baseline records debt; it can't say the tree passes, so it is
// "incomplete" (CI decides). The five states, the keyboard pass and the escalation triggers are checked
// by hand: pass them in with --manual, or they stay "incomplete". Overall: fail if any check fails,
// incomplete if any is incomplete, else pass.
//
// --manual=<file.json or inline JSON>:
//   {"states": "pass|fail|incomplete|n/a", "keyboard": "...", "triggers": "...",
//    "evidence": {"states": "<path>[,<path>]", "keyboard": "<path>", "triggers": "<path>"}}
//   A "pass" with no evidence file on disk for that check is recorded as "incomplete".
//
// Usage: node floor.mjs <id> [--history=20] [--manual=<json>]
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
import { join, basename, extname, resolve } from "node:path";
import { args, stop, writeRun, today, home } from "../../../lib/ops.mjs";
import { useBlock, repoOf, repoRead, run, overall, STATUS } from "./uselib.mjs";

const { id, flag } = args();
if (!id) stop("usage: floor.mjs <id> [--history=20] [--manual=<json>]");
const U = useBlock(id);
const repo = repoOf(id, U);
const dir = home(repo.path ?? "");
if (!dir || !existsSync(dir)) stop(`not configured: use.repo.path (or the project's path in projects.json) isn't on disk${repo.path ? `: ${repo.path}` : ""}`, 0);
const git = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
const out = { id, date: today(), repo: { path: repo.path, ref: repo.ref ?? null, head: null }, lint: null, index: null };
try { out.repo.head = git("rev-parse", "--short", repo.ref ?? "HEAD").trim(); } catch {}

// ---------- lint ----------
const L = U.floor?.lint;
const byRule = (pairs) => { const m = {}; for (const [r, n] of pairs) m[r] = (m[r] ?? 0) + n; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
if (L?.kind === "baseline") {
  const read = (rev) => { try { return JSON.parse(git("show", `${rev}:${L.baseline}`)); } catch { return null; } };
  const total = (b) => Object.values(b ?? {}).reduce((s, files) => s + Object.values(files).reduce((a, n) => a + n, 0), 0);
  const ref = repo.ref ?? "HEAD";
  const now = read(ref);
  const rules = byRule(Object.entries(now ?? {}).map(([r, files]) => [r, Object.values(files).reduce((a, n) => a + n, 0)]));
  const topFiles = Object.entries(now ?? {}).flatMap(([r, files]) => Object.entries(files).map(([f, n]) => ({ rule: r, file: f, n }))).sort((a, b) => b.n - a.n).slice(0, 10);
  let history = [];
  try {
    history = git("log", `-${flag("history", 20)}`, "--format=%h %ad %s", "--date=short", ref, "--", L.baseline).trim().split("\n").filter(Boolean)
      .map((l) => { const [h, d, ...s] = l.split(" "); const b = read(h); return { commit: h, date: d, total: total(b), subject: s.join(" ").slice(0, 80) }; });
  } catch {}
  out.lint = { kind: "baseline", source: `${ref}:${L.baseline}`, measured: "committed debt, not today's tree", total: total(now), rules, top_files: topFiles, history,
    // pass (deprecated): null = unknown, false = no baseline. Read `status`.
    pass: now ? null : false, status: "incomplete",
    reason: now ? "a committed baseline records debt; it can't say whether today's tree passes (the repo's CI decides)" : `no baseline at ${ref}:${L.baseline}`,
    note: "A baseline can't say whether the tree passes; the repo's CI decides that. Growth between commits is the signal." };
} else if (L?.cmd) {
  const cwd = join(dir, L.cwd ?? "");
  const r = await run("sh", ["-c", L.cmd], { cwd, timeout: 600000 });
  let diags = [];
  try {
    const j = JSON.parse(r.out.slice(r.out.search(/[[{]/)));
    if (L.kind === "eslint") diags = j.flatMap((f) => f.messages.map((m) => ({ rule: m.ruleId ?? "parse", severity: m.severity === 2 ? "error" : "warning", file: f.filePath.replace(dir + "/", ""), message: m.message })));
    else diags = (j.diagnostics ?? j).map((d) => ({ rule: String(d.code ?? d.rule ?? "").replace(/^.*\((.*)\)$/, "$1"), severity: d.severity, file: d.filename, message: d.message }));
  } catch (e) { out.lint = { kind: L.kind, error: `could not parse lint output: ${e.message}`, stderr: r.err.slice(-400), pass: false, status: "fail", reason: "the lint command ran but its output didn't parse", note: "A lint that didn't run fails the floor until it runs." }; }
  if (!out.lint) {
    const errors = diags.filter((d) => d.severity === "error");
    out.lint = { kind: L.kind, cmd: L.cmd, exit: r.code, errors: errors.length, warnings: diags.length - errors.length,
      rules: byRule(diags.map((d) => [d.rule, 1])), examples: errors.slice(0, 10), pass: errors.length === 0,
      status: errors.length === 0 ? "pass" : "fail", reason: `${errors.length} errors` };
  }
} else out.lint = { kind: null, note: "no use.floor.lint configured", pass: null, status: "incomplete", reason: "no use.floor.lint configured" };

// ---------- index sync ----------
const I = U.floor?.index;
if (I?.file) {
  const ignore = (I.ignore ?? []).map((s) => new RegExp(s));
  const listed = (d) => {
    if (repo.ref) { try { return git("ls-tree", "-r", "--name-only", repo.ref, "--", d).trim().split("\n").filter(Boolean); } catch { return []; } }
    const walk = (p) => !existsSync(join(dir, p)) ? [] : readdirSync(join(dir, p)).flatMap((f) => statSync(join(dir, p, f)).isDirectory() ? walk(join(p, f)) : [join(p, f)]);
    return walk(d);
  };
  const files = (I.dirs ?? []).flatMap(listed).filter((f) => /\.(tsx?|jsx?)$/.test(f) && !ignore.some((re) => re.test(f)) && !/(^|\/)index\.[jt]sx?$/.test(f));
  const text = repoRead(repo, I.file) ?? "";
  const stem = (f) => basename(f, extname(f));
  const missing = files.filter((f) => !new RegExp(`(^|[^A-Za-z0-9_-])${stem(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_-]|$)`).test(text));
  // Paths the index names: backticked tokens with a slash, braces expanded, aliases resolved.
  const tokens = [...text.matchAll(/`([^`\s]*\/[^`\s]*)`/g)].map((m) => m[1]).flatMap((t) => {
    const b = /^(.*)\{([^}]+)\}(.*)$/.exec(t); return b ? b[2].split(",").map((x) => b[1] + x + b[3]) : [t];
  });
  const all = new Set((I.dirs ?? []).flatMap(listed));
  const known = [...all].map((f) => f.replace(/\.[jt]sx?$/, ""));
  const resolveTok = (t) => { for (const [a, to] of Object.entries(I.alias ?? {})) if (t.startsWith(a)) return to + t.slice(a.length); return t; };
  const inScope = (p) => (I.dirs ?? []).some((d) => p.startsWith(d) || p.startsWith(d.split("/").slice(-2).join("/")));
  const stale = tokens.filter((t) => !t.endsWith("/")).map((t) => ({ t, p: resolveTok(t).replace(/\.[jt]sx?$/, "") }))
    .filter(({ p }) => inScope(p) || (I.dirs ?? []).some((d) => p.includes(d.split("/").at(-1) + "/")))
    .filter(({ p }) => !known.some((k) => k === p || k.endsWith("/" + p) || k.endsWith(p)))
    .map(({ t }) => t);
  const found = text !== "";
  out.index = { file: I.file, found, component_files: files.length, missing_from_index: missing, index_paths_without_file: [...new Set(stale)],
    pass: found && missing.length === 0 && stale.length === 0,
    status: !found ? "incomplete" : missing.length === 0 && stale.length === 0 ? "pass" : "fail",
    reason: !found ? `${I.file} not found, so nothing was compared` : `${missing.length} files missing from the index, ${new Set(stale).size} index paths with no file` };
} else out.index = { note: "no use.floor.index configured", pass: null, status: "incomplete", reason: "no use.floor.index configured" };

// ---------- the checks done by hand ----------
const MANUAL = { states: "five states (empty, loading, error, long data, phone width)", keyboard: "keyboard pass", triggers: "escalation triggers" };
let manual = {};
const mf = flag("manual");
if (mf && mf !== true) {
  const raw = String(mf).trim();
  try { manual = JSON.parse(raw.startsWith("{") ? raw : readFileSync(resolve(home(raw)), "utf8")); }
  catch (e) { stop(`--manual: not JSON and not a readable JSON file (${String(e.message).slice(0, 120)})`); }
}
out.manual = {};
for (const [k, what] of Object.entries(MANUAL)) {
  const given = manual[k] == null ? null : String(manual[k]).toLowerCase();
  const ev = String(manual.evidence?.[k] ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((p) => resolve(home(p)));
  const onDisk = ev.filter((p) => existsSync(p));
  let status, reason;
  if (given == null) { status = "incomplete"; reason = `${what}: not checked (pass --manual)`; }
  else if (!STATUS.includes(given)) { status = "incomplete"; reason = `${what}: "${manual[k]}" isn't one of ${STATUS.join(", ")}`; }
  else if (given === "pass" && !onDisk.length) { status = "incomplete"; reason = `${what}: marked pass with no evidence file on disk${ev.length ? ` (${ev.join(", ")} missing)` : ""}`; }
  else { status = given; reason = `${what}: ${given}${onDisk.length ? ` (evidence: ${onDisk.join(", ")})` : ""}`; }
  out.manual[k] = { status, reason, evidence: onDisk, evidence_missing: ev.filter((p) => !onDisk.includes(p)) };
}

out.checks = { lint: out.lint.status, index: out.index.status, ...Object.fromEntries(Object.entries(out.manual).map(([k, v]) => [k, v.status])) };
out.status = overall(Object.values(out.checks));
// pass (deprecated, kept for older readers): true only on "pass", false on "fail", null when incomplete. Read `status`.
out.pass = out.status === "pass" ? true : out.status === "fail" ? false : null;
out.note = "The floor gates a change. It never counts toward good.";
const f = writeRun(id, "use", "floor", out);
const l = out.lint;
console.log(`${id} floor ${out.date} @ ${out.repo.head ?? "?"}: ${out.status.toUpperCase()}`);
console.log(`  lint   [${l.status}] ${l.kind ?? "none"}: ${l.kind === "baseline" ? `${l.total} recorded violations; top ${Object.entries(l.rules).slice(0, 3).map(([r, n]) => `${r} ${n}`).join(", ")}` : l.errors != null ? `${l.errors} errors, ${l.warnings} warnings` : l.error ?? l.note}`);
if (out.index.file) console.log(`  index  [${out.index.status}] ${out.index.component_files} files; ${out.index.found ? "" : `${out.index.file} not found; `}${out.index.missing_from_index.length} missing from ${out.index.file}${out.index.missing_from_index.length ? ` (${out.index.missing_from_index.join(", ")})` : ""}; ${out.index.index_paths_without_file.length} index paths with no file`);
else console.log(`  index  [${out.index.status}] ${out.index.note}`);
for (const [k, v] of Object.entries(out.manual)) console.log(`  ${k.padEnd(8)} [${v.status}] ${v.reason}`);
const owe = Object.entries(out.checks).filter(([, s]) => s === "incomplete");
if (owe.length) console.log(`Return to the owner: ${owe.map(([k]) => k).join(", ")} ${owe.length === 1 ? "is" : "are"} incomplete; the floor hasn't passed.`);
console.log(`wrote ${f}`);
