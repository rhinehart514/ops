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
// Usage: node floor.mjs <id> [--history=20]
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, basename, extname } from "node:path";
import { args, stop, writeRun, today, home } from "../../../lib/ops.mjs";
import { useBlock, repoOf, repoRead, run } from "./uselib.mjs";

const { id, flag } = args();
if (!id) stop("usage: floor.mjs <id> [--history=20]");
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
    pass: now ? null : false, note: "A baseline can't say whether the tree passes; the repo's CI decides that. Growth between commits is the signal." };
} else if (L?.cmd) {
  const cwd = join(dir, L.cwd ?? "");
  const r = await run("sh", ["-c", L.cmd], { cwd, timeout: 600000 });
  let diags = [];
  try {
    const j = JSON.parse(r.out.slice(r.out.search(/[[{]/)));
    if (L.kind === "eslint") diags = j.flatMap((f) => f.messages.map((m) => ({ rule: m.ruleId ?? "parse", severity: m.severity === 2 ? "error" : "warning", file: f.filePath.replace(dir + "/", ""), message: m.message })));
    else diags = (j.diagnostics ?? j).map((d) => ({ rule: String(d.code ?? d.rule ?? "").replace(/^.*\((.*)\)$/, "$1"), severity: d.severity, file: d.filename, message: d.message }));
  } catch (e) { out.lint = { kind: L.kind, error: `could not parse lint output: ${e.message}`, stderr: r.err.slice(-400), pass: false, note: "A lint that didn't run fails the floor until it runs." }; }
  if (!out.lint) {
    const errors = diags.filter((d) => d.severity === "error");
    out.lint = { kind: L.kind, cmd: L.cmd, exit: r.code, errors: errors.length, warnings: diags.length - errors.length,
      rules: byRule(diags.map((d) => [d.rule, 1])), examples: errors.slice(0, 10), pass: errors.length === 0 };
  }
} else out.lint = { kind: null, note: "no use.floor.lint configured" };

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
  out.index = { file: I.file, found: text !== "", component_files: files.length, missing_from_index: missing, index_paths_without_file: [...new Set(stale)],
    pass: text !== "" && missing.length === 0 && stale.length === 0 };
} else out.index = { note: "no use.floor.index configured" };

out.pass = out.lint?.pass !== false && out.index?.pass !== false;
out.note = "The floor gates a change. It never counts toward good.";
const f = writeRun(id, "use", "floor", out);
const l = out.lint;
console.log(`${id} floor ${out.date} @ ${out.repo.head ?? "?"}: ${out.pass ? "pass" : "FAIL"}`);
console.log(`  lint   ${l.kind ?? "none"}: ${l.kind === "baseline" ? `${l.total} recorded violations; top ${Object.entries(l.rules).slice(0, 3).map(([r, n]) => `${r} ${n}`).join(", ")}` : l.errors != null ? `${l.errors} errors, ${l.warnings} warnings` : l.error ?? l.note}`);
if (out.index.file) console.log(`  index  ${out.index.component_files} files; ${out.index.found ? "" : `${out.index.file} not found; `}${out.index.missing_from_index.length} missing from ${out.index.file}${out.index.missing_from_index.length ? ` (${out.index.missing_from_index.join(", ")})` : ""}; ${out.index.index_paths_without_file.length} index paths with no file`);
else console.log(`  index  ${out.index.note}`);
console.log(`wrote ${f}`);
