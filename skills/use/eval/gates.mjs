#!/usr/bin/env node
// Tie every blind-read and cold-read run file to the /use run that produced it (by finding the file's
// name in that run's tool output), then to the owner's next message after that run. Writes one row per
// gate result: what the gate said, and what the owner said next.
//
// Usage: node gates.mjs --runs=runs.json --reactions=reactions.json --presence=$OPS_HOME/presence --root=~/.claude/projects --out=gates.json
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const runs = JSON.parse(readFileSync(arg("runs", "runs.json"), "utf8"));
const reactions = JSON.parse(readFileSync(arg("reactions", "reactions.json"), "utf8"));
const presence = arg("presence", join(process.env.OPS_HOME ?? join(homedir(), ".ops"), "presence"));
const root = arg("root", join(homedir(), ".claude/projects")).replace(/^~/, homedir());

const gateFiles = [];
for (const prod of readdirSync(presence)) {
  const d = join(presence, prod);
  let names = []; try { names = readdirSync(d); } catch { continue; }
  for (const n of names) if (/^use-(blind|cold)-.*\.json$/.test(n)) gateFiles.push({ prod, name: n, path: join(d, n) });
}
// Index: for each run's session file, the text of its records in window order, searched for gate file names.
const bySession = new Map();
for (const r of runs) { if (!bySession.has(r.file)) bySession.set(r.file, []); bySession.get(r.file).push(r); }
const rows = [];
for (const g of gateFiles) {
  const d = JSON.parse(readFileSync(g.path, "utf8"));
  const kind = g.name.startsWith("use-blind") ? "blind" : "cold";
  // Find the earliest record that mentions this file by name, across sessions that ran /use.
  let hit = null;
  for (const [file, rs] of bySession) {
    const txt = readFileSync(join(root, file), "utf8");
    if (!txt.includes(g.name)) continue;
    for (const l of txt.split("\n")) {
      if (!l.includes(`${g.prod}/${g.name}`) && !l.includes(`-> ${g.name}`) && !l.includes(`/${g.name}`)) continue;
      let rec; try { rec = JSON.parse(l); } catch { continue; }
      if (!rec.timestamp) continue;
      const run = rs.filter((r) => r.at <= rec.timestamp).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (run && (!hit || rec.timestamp < hit.ts)) hit = { ts: rec.timestamp, run };
      break;
    }
  }
  const run = hit?.run;
  const lab = run ? reactions[run.uuid] : null;
  const base = { product: g.prod, file: g.name, kind, date: d.date, screen: d.screen, label: d.label ?? null, run_at: run?.at ?? null, run_session: run?.session ?? null,
    owner_next: run?.next?.slice(0, 400) ?? null, owner_reaction: lab?.reaction ?? null, shown: lab?.shown ?? null };
  if (kind === "blind") rows.push({ ...base, parity: d.parity, pass: d.pass ?? (d.status === "pass"), bar: d.bar, runs: d.runs, zero_parts: d.zero_parts ?? [] });
  else rows.push({ ...base, match_rate: d.match_rate, picks: d.picks ?? null, shots: (d.shots ?? []).map((s) => String(s).split("/").pop()), compare: (d.compare ?? []).map?.((s) => String(s).split("/").pop()) ?? d.compare });
}
rows.sort((a, b) => `${a.product}${a.date}${a.file}`.localeCompare(`${b.product}${b.date}${b.file}`));
writeFileSync(arg("out", "gates.json"), JSON.stringify(rows, null, 1));
console.log(`${rows.length} gate results, ${rows.filter((r) => r.run_at).length} tied to a run, ${rows.filter((r) => r.owner_next).length} with the owner's next message`);
