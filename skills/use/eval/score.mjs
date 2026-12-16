#!/usr/bin/env node
// Score `claude plugin eval --json` results per arm against the owner's held-out verdicts:
// verdict exact (3 classes), reasons that name what he singled out, both, whether the skill fired,
// and cost and time per run. Arms come from files: --arm=<name>:<file>:<with|without>.
// --leaked=<case name substrings, comma-separated> splits scores into clean and leaked cases.
//
// Usage: node score.mjs --arm=full:a.json:with --arm=none:a.json:without --arm=trimmed:b.json:with [--leaked=a,b] [--json=out.json]
import { readFileSync, writeFileSync } from "node:fs";

const arms = process.argv.filter((a) => a.startsWith("--arm=")).map((a) => { const [name, file, side] = a.slice(6).split(":"); return { name, file, side }; });
const opt = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=`).slice(k.length + 3);
const leaked = opt("leaked").split(",").filter(Boolean);
// --verdicts=verdicts.json --leakfile=leak.json: leaked and split per case, from leak.mjs and verdicts.mjs.
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
const meta = {};
if (opt("verdicts")) { const L = opt("leakfile") ? JSON.parse(readFileSync(opt("leakfile"), "utf8")) : {}; for (const v of JSON.parse(readFileSync(opt("verdicts"), "utf8")).rows) meta[`${v.product}-${v.date}-${slug(v.title)}`] = { split: v.split, label: v.label, leaked: !!L[v.id]?.leaked }; }
const isLeaked = (c) => meta[c] ? meta[c].leaked : leaked.some((l) => c.includes(l));
const g = (run, n) => (run.graders ?? []).find((x) => x.name === n);
const mean = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const pct = (x) => x == null ? "n/a" : `${Math.round(100 * x)}%`;
// Wilson 95% interval for a proportion.
const wilson = (k, n) => { if (!n) return [null, null]; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; };

const res = {};
for (const a of arms) {
  const d = JSON.parse(readFileSync(a.file, "utf8"));
  const rows = [];
  for (const c of d.cases) for (const r of c.arms?.[a.side] ?? []) {
    if (r.error) { rows.push({ case: c.name, error: true }); continue; }
    const pred = ["accept", "mixed", "reject"].find((l) => g(r, `pred-${l}`)?.passed) ?? "none";
    rows.push({ case: c.name, split: meta[c.name]?.split ?? null, label: meta[c.name]?.label ?? null, pred, leaked: isLeaked(c.name), verdict: !!g(r, "verdict")?.passed, reasons: !!g(r, "reasons")?.passed, fired: g(r, "skill-fired")?.passed ?? null,
      cost: (r.costUsd ?? 0), minutes: (r.durationSeconds ?? 0) / 60, turns: r.turns });
  }
  const sum = (xs) => { const ok = xs.filter((x) => !x.error); const k = ok.filter((x) => x.verdict).length; return {
    runs: ok.length, errors: xs.length - ok.length, verdict: pct(k / ok.length), verdict_ci: wilson(k, ok.length).map(pct).join("–"),
    reasons: pct(mean(ok.map((x) => +x.reasons))), both: pct(mean(ok.map((x) => +(x.verdict && x.reasons)))),
    fired: ok.some((x) => x.fired != null) ? pct(mean(ok.filter((x) => x.fired != null).map((x) => +x.fired))) : "n/a",
    cost_per_run: `$${(mean(ok.map((x) => x.cost)) ?? 0).toFixed(3)}`, minutes_per_run: (mean(ok.map((x) => x.minutes)) ?? 0).toFixed(2), turns: (mean(ok.map((x) => x.turns)) ?? 0).toFixed(1) }; };
  const perCase = {}; for (const r of rows) (perCase[r.case] ??= []).push(r);
  res[a.name] = { all: sum(rows), clean: sum(rows.filter((r) => !r.leaked)), leaked: sum(rows.filter((r) => r.leaked)),
    fired_only: sum(rows.filter((r) => r.fired === true)),
    heldout: sum(rows.filter((r) => r.split === "heldout")), dev: sum(rows.filter((r) => r.split === "dev")),
    clean_heldout: sum(rows.filter((r) => r.split === "heldout" && !r.leaked)),
    // Screens, not runs: a screen counts as right when most of its runs were right.
    screens: (() => { const by = {}; for (const r of rows.filter((x) => !x.error)) (by[r.case] ??= []).push(r); const sc = Object.values(by); const maj = (xs, k) => xs.filter((x) => x[k]).length * 2 > xs.length;
      const f = (xs) => `${xs.filter((x) => maj(x, "verdict")).length}/${xs.length} verdict, ${xs.filter((x) => maj(x, "reasons")).length}/${xs.length} reasons`;
      return { all: f(sc), clean: f(sc.filter((x) => !x[0].leaked)), leaked: f(sc.filter((x) => x[0].leaked)) }; })(),
    confusion: (() => { const t = {}; for (const r of rows.filter((x) => !x.error && x.label)) { t[r.label] ??= { accept: 0, mixed: 0, reject: 0, none: 0 }; t[r.label][r.pred]++; } return t; })(),
    per_case: Object.fromEntries(Object.entries(perCase).map(([k, xs]) => [k, `${xs.filter((x) => x.verdict).length}/${xs.length} verdict, ${xs.filter((x) => x.reasons).length}/${xs.length} reasons`])) };
}
const flag = process.argv.find((a) => a.startsWith("--json="));
if (flag) writeFileSync(flag.slice(7), JSON.stringify(res, null, 1));
for (const part of ["all", "clean", "leaked", "heldout", "clean_heldout", "dev", "fired_only"]) { console.log(`\n${part}`); console.table(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v[part]]))); }
console.log("\nscreens (majority of runs):"); for (const [k, v] of Object.entries(res)) console.log(k.padEnd(8), JSON.stringify(v.screens));
console.log("\nconfusion (rows: his verdict, cols: predicted):"); for (const [k, v] of Object.entries(res)) console.log(k.padEnd(8), JSON.stringify(v.confusion));
console.log("\nper case:"); const cases = [...new Set(Object.values(res).flatMap((v) => Object.keys(v.per_case)))];
for (const c of cases) console.log(c.slice(0, 60).padEnd(60), Object.entries(res).map(([k, v]) => `${k}: ${v.per_case[c] ?? "-"}`).join(" | "));
