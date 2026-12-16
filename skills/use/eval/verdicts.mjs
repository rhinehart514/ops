#!/usr/bin/env node
// Parse product verdict logs into one table of judged screens: date, title, the owner's label folded to
// accept | mixed | reject, shots on disk, his words, and what he reacted to. Then choose a held-out third,
// deterministically: sort screenable verdicts by date and take every third, so labels and products spread.
//
// Usage: node verdicts.mjs --log=<product>:<path to log.md> [--log=…] --out=verdicts.json
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

const logs = process.argv.filter((a) => a.startsWith("--log=")).map((a) => { const [p, ...rest] = a.slice(6).split(":"); return { product: p, path: rest.join(":") }; });
const out = (process.argv.find((a) => a.startsWith("--out=")) ?? "--out=verdicts.json").slice(6);
// Fold a heading's label to three classes. "direction" alone is a redirect at sketch stage: mixed.
const fold = (l) => /reject/.test(l) && !/accept/.test(l) ? "reject" : /mixed|direction|picks|partial/.test(l) && !/^accept/.test(l) ? "mixed" : /accept/.test(l) ? "accept" : "mixed";
const rows = [];
for (const { product, path } of logs) {
  const text = readFileSync(path, "utf8");
  const parts = text.split(/^## /m).slice(1);
  for (const p of parts) {
    const [head, ...body] = p.split("\n");
    const m = head.match(/^(\d{4}-\d{2}-\d{2}) · (.+) · ([^·]+?)(?: · .+)?$/) ?? head.match(/^(\d{4}-\d{2}-\d{2}) · (.+) · (.+)$/);
    if (!m) continue;
    const b = body.join("\n");
    const shots = [...b.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((x) => resolve(dirname(path), x[1])).filter((f) => existsSync(f));
    rows.push({ id: `${product}:${m[1]}:${m[2].slice(0, 48)}`, product, date: m[1], title: m[2].trim(), label_raw: m[3].trim(), label: fold(m[3].trim().toLowerCase()),
      shots, quote: [...b.matchAll(/^> (.+)$/gm)].map((x) => x[1]).join(" · "), reacted: (b.match(/What he reacted to: ([\s\S]+?)(\n\n|$)/)?.[1] ?? b.replace(/!\[.*\n|^> .*$/gm, "").trim()).trim() });
  }
}
rows.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
const screenable = rows.filter((r) => r.shots.length);
screenable.forEach((r, i) => { r.split = i % 3 === 1 ? "heldout" : "dev"; });
writeFileSync(out, JSON.stringify({ all: rows.length, screenable: screenable.length, rows: screenable, no_shot: rows.filter((r) => !r.shots.length).map((r) => r.id) }, null, 1));
const c = (xs, k) => xs.reduce((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {});
console.log(`${rows.length} verdicts, ${screenable.length} with shots on disk`);
console.log("held-out:", JSON.stringify(c(screenable.filter((r) => r.split === "heldout"), "label")), JSON.stringify(c(screenable.filter((r) => r.split === "heldout"), "product")));
console.log("dev:", JSON.stringify(c(screenable.filter((r) => r.split === "dev"), "label")));
for (const r of screenable) console.log(r.split.padEnd(8), r.label.padEnd(7), r.date, r.product.slice(0, 7), r.title.slice(0, 70), `(${r.shots.length} shots)`);
