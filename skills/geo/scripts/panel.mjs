#!/usr/bin/env node
// Prompt panel: asks Gemini (grounded in Google Search) each ledger prompt and records
// whether the product is named, who is named instead, and which pages were cited.
// Reads $OPS_HOME/presence/<id>.json (OPS_HOME defaults to ~/.ops) and writes $OPS_HOME/presence/<id>/panel-<date>.json.
// Usage: node panel.mjs <id> [--runs=1] [--model=gemini-3.8-flash]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const OPS_HOME = process.env.OPS_HOME ?? join(homedir(), ".ops");
const ROOT = join(OPS_HOME, "presence");
const ENV = join(OPS_HOME, ".env");

const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--"));
const flag = (n, d) => (args.find((a) => a.startsWith(`--${n}=`)) || "").split("=")[1] || d;
const runs = Number(flag("runs", "1"));
const models = flag("model", process.env.SEO_GEMINI_MODELS || "gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash").split(",").map((m) => m.trim()).filter(Boolean);
let model = models[0];
if (!id) { console.error("usage: panel.mjs <id> [--runs=N] [--model=…]"); process.exit(1); }

const ledgerPath = join(ROOT, `${id}.json`);
if (!existsSync(ledgerPath)) { console.error(`no ledger at ${ledgerPath}`); process.exit(1); }
const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));

const key = (() => {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) return process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const line = existsSync(ENV) && readFileSync(ENV, "utf8").split("\n").find((l) => l.startsWith("GOOGLE_GENERATIVE_AI_API_KEY="));
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : null;
})();
if (!key) { console.error(`GOOGLE_GENERATIVE_AI_API_KEY missing: set it in the environment or in ${ENV}`); process.exit(1); }

const lower = (s) => s.toLowerCase();
const mentions = (text, names) => names.filter((n) => n && lower(text).includes(lower(n)));

async function resolve(uri) {
  try {
    const r = await fetch(uri, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
    return r.headers.get("location") || uri;
  } catch { return uri; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Walk down the model list on 429/503 (overloaded or out of quota), with one backoff pass.
async function call(prompt) {
  let last;
  for (let pass = 0; pass < 2; pass++) {
    for (const m of models) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
        signal: AbortSignal.timeout(90000),
      });
      if (r.ok) { model = m; return r; }
      const body = (await r.text()).split(key).join("***");
      const msg = (() => { try { return JSON.parse(body).error?.message || body; } catch { return body; } })();
      last = `${r.status} ${m}: ${msg.slice(0, 300)}`;
      if (r.status !== 429 && r.status !== 503) throw new Error(last);
    }
    await sleep(20000);
  }
  throw new Error(last);
}

async function ask(prompt) {
  const r = await call(prompt);
  const j = await r.json();
  const c = j.candidates?.[0] || {};
  const text = (c.content?.parts || []).map((p) => p.text || "").join("");
  const gm = c.groundingMetadata || {};
  const sources = await Promise.all((gm.groundingChunks || []).map(async (ch) => ({
    title: ch.web?.title || null,
    url: ch.web?.uri ? await resolve(ch.web.uri) : null,
  })));
  return { text, queries: gm.webSearchQueries || [], sources };
}

const results = [];
for (const prompt of ledger.prompts || []) {
  for (let i = 0; i < runs; i++) {
    try {
      const { text, queries, sources } = await ask(prompt);
      const ownCited = sources.filter((s) => [s.title, s.url].some((v) => v && lower(v).includes(lower(ledger.domain))));
      results.push({
        prompt, run: i + 1,
        named: mentions(text, ledger.brand || []).length > 0,
        cited: ownCited.length > 0,
        competitorsNamed: mentions(text, ledger.competitors || []),
        queries, sources,
        answer: text.slice(0, 4000),
      });
      process.stdout.write(".");
    } catch (e) {
      results.push({ prompt, run: i + 1, error: String(e.message || e) });
      process.stdout.write("x");
    }
  }
}
process.stdout.write("\n");

const ok = results.filter((r) => !r.error);
const byDomain = {};
for (const r of ok.filter((r) => !r.named)) for (const s of r.sources) {
  const d = s.title || (s.url && new URL(s.url).hostname) || "?";
  byDomain[d] = (byDomain[d] || 0) + 1;
}
const summary = {
  id, model, runs, date: new Date().toISOString().slice(0, 10),
  prompts: (ledger.prompts || []).length,
  answered: ok.length, errors: results.length - ok.length,
  namedRate: ok.length ? +(ok.filter((r) => r.named).length / ok.length).toFixed(2) : null,
  citedRate: ok.length ? +(ok.filter((r) => r.cited).length / ok.length).toFixed(2) : null,
  topSourcesWhereMissing: Object.entries(byDomain).sort((a, b) => b[1] - a[1]).slice(0, 15),
};

mkdirSync(join(ROOT, id), { recursive: true });
const out = join(ROOT, id, `panel-${summary.date}.json`);
writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary, null, 2));
for (const r of ok) console.log(`${r.named ? "NAMED " : "missing"} ${r.cited ? "cited" : "     "}  ${r.prompt}${r.competitorsNamed.length ? `  (named instead: ${r.competitorsNamed.join(", ")})` : ""}`);
for (const r of results.filter((r) => r.error)) console.log(`ERROR  ${r.prompt}: ${r.error}`);
console.log(`\nwrote ${out}`);
