#!/usr/bin/env node
// For each verdict, ask whether the skill's own text already encodes the owner's reaction to that screen
// (a rule, example or "learned" line that would tell a reader what he said). Cases it does are scored
// apart as leaked: the skill could be reciting the answer rather than judging.
//
// Usage: node leak.mjs --verdicts=verdicts.json --skill=<skill dir> --out=leak.json [--model=sonnet]
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawn } from "node:child_process";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const V = JSON.parse(readFileSync(arg("verdicts"), "utf8")).rows;
const dir = arg("skill");
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === "eval" ? [] : walk(p)) : n.endsWith(".md") ? [p] : []; });
const text = walk(dir).map((p) => `\n\n===== ${relative(dir, p)}\n${readFileSync(p, "utf8")}`).join("");
const SYS = `You check a design skill's text for leakage. Given the skill text and one owner verdict on one screen, answer whether the skill text contains a rule, example or "learned" line specific enough that a reader would know the owner's reaction to THIS screen (not general good-design advice). Reply JSON only: {"leaked": true|false, "quote": "the exact skill text, under 40 words, or empty", "file": "path or empty"}.`;
const call = (prompt) => new Promise((res) => {
  const p = spawn("claude", ["-p", prompt, "--model", arg("model", "sonnet"), "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYS, "--output-format", "json"], { stdio: ["ignore", "pipe", "pipe"] });
  let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => { try { const r = JSON.parse(o).result; res(JSON.parse(r.slice(r.indexOf("{"), r.lastIndexOf("}") + 1))); } catch { res({ error: o.slice(0, 200) }); } });
});
const out = {};
await Promise.all(V.map(async (v) => { out[v.id] = await call(`SKILL TEXT:${text}\n\nTHE VERDICT (${v.date}, ${v.label}): "${v.title}". The owner said: "${v.quote}". He reacted to: ${v.reacted}`); }));
writeFileSync(arg("out", "leak.json"), JSON.stringify(out, null, 1));
for (const v of V) console.log(out[v.id]?.leaked ? "LEAKED" : "clean ", v.split.padEnd(8), v.title.slice(0, 55).padEnd(55), out[v.id]?.file ?? "", "|", String(out[v.id]?.quote ?? out[v.id]?.error ?? "").slice(0, 90));
