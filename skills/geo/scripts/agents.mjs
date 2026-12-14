#!/usr/bin/env node
// Agent search panel: does an AI agent, sent to find something for a user, find this product and pick it?
// Fresh Claude Code and Codex agents get only web search and fetch, no memory, no settings, no MCP. Each
// gets one job from the ledger, researches it the way an agent working for a person would, and must
// pick one product. The script records whether ours was picked, shortlisted or mentioned, who was
// picked instead, and which pages the agent searched and read on the way. Competitors are scored from
// the same runs, which is the benchmark.
//
//   node agents.mjs <id> [--agents=claude,codex] [--runs=1] [--parallel=3] [--model=<claude model>]
//
// Jobs come from the ledger's `agent_jobs`, else from `prompts`. Writes $OPS_HOME/presence/<id>/agents-<date>.json.
import { mkdtempSync, rmSync, mkdirSync, symlinkSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { args, stop, readLedger, writeRun, pool, domainOf, runFiles } from "../../../lib/ops.mjs";

const A = args();
if (!A.id) stop("usage: agents.mjs <id> [--agents=claude,codex] [--runs=N] [--parallel=3]");
const L = readLedger(A.id);
const jobs = (L.agent_jobs?.length ? L.agent_jobs : L.prompts ?? []).map(String);
if (!jobs.length) stop("no jobs: add `agent_jobs` (or `prompts`) to the ledger (see references/agent-search.md)");
const agents = String(A.flag("agents", "claude,codex")).split(",").map((s) => s.trim()).filter(Boolean);
const runs = Number(A.flag("runs", 1));
const parallel = Number(A.flag("parallel", 3));
const claudeModel = A.flag("model", "");
const TIMEOUT = 420_000;

const ours = { name: (L.brand ?? [])[0], names: L.brand ?? [], domain: domainOf(L.domain) };
const rivals = (L.competitors ?? []).map((c) => (typeof c === "string" ? { name: c, names: [c], domain: null } : { name: c.name, names: [c.name, ...(c.aliases ?? [])], domain: c.domain ? domainOf(c.domain) : null }));

// The agent works for a person and must commit. The two closing lines are what the script reads.
const SYSTEM = `You are an AI agent working for a person. They give you a job. Research it on the web the way a careful agent would: search, open the pages that matter, and compare real options. Then choose the one product, tool or service you would use or recommend for this person. Don't ask questions; assume sensible defaults. End your reply with exactly these two lines:
PICK: <name> | <url>
SHORTLIST: <name>; <name>; <name>`;

function run(cmd, argv, cwd, env = process.env) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, argv, { cwd, stdio: ["ignore", "pipe", "pipe"], env });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const timer = setTimeout(() => p.kill("SIGKILL"), TIMEOUT);
    p.on("close", (code) => { clearTimeout(timer); resolve({ code, out, err, ms: Date.now() - t0 }); });
  });
}

async function runClaude(job) {
  const cwd = mkdtempSync(join(tmpdir(), "geo-agent-"));
  const argv = ["-p", job, "--tools", "WebSearch,WebFetch", "--allowedTools", "WebSearch,WebFetch", "--strict-mcp-config",
    "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM,
    "--output-format", "stream-json", "--verbose", ...(claudeModel ? ["--model", claudeModel] : [])];
  const r = await run("claude", argv, cwd);
  rmSync(cwd, { recursive: true, force: true });
  const searches = [], fetched = [];
  let answer = "", model = null, cost = null, failed = r.code !== 0;
  for (const line of r.out.split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "system" && e.subtype === "init") model = e.model;
    if (e.type === "assistant") for (const b of e.message.content ?? []) {
      if (b.type === "tool_use" && b.name === "WebSearch") searches.push(b.input?.query);
      if (b.type === "tool_use" && b.name === "WebFetch") fetched.push(b.input?.url);
    }
    if (e.type === "user" && Array.isArray(e.message?.content)) for (const b of e.message.content) {
      if (b.type === "tool_result") for (const m of String(typeof b.content === "string" ? b.content : JSON.stringify(b.content)).matchAll(/https?:\/\/[^\s"'\\)\]]+/g)) fetched.push(`seen:${m[0]}`);
    }
    if (e.type === "result") { answer = e.result ?? ""; cost = e.total_cost_usd ?? null; failed = failed || e.is_error; }
  }
  return { agent: "claude", model, answer, searches, fetched, ms: r.ms, cost_usd: cost, failed, stderr: failed ? r.err.slice(-300) : undefined };
}

// Codex gets a throwaway CODEX_HOME with only the sign-in, so the user's config, memories and apps stay out.
async function runCodex(job) {
  const cwd = mkdtempSync(join(tmpdir(), "geo-agent-"));
  const home = mkdtempSync(join(tmpdir(), "geo-codex-home-"));
  symlinkSync(join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "auth.json"), join(home, "auth.json"));
  const disabled = ["apps", "plugins", "remote_plugin", "goals", "image_generation"].flatMap((f) => ["-c", `features.${f}=false`]);
  const argv = ["exec", "--json", "--ephemeral", "--skip-git-repo-check", "-s", "read-only", "-c", 'web_search="live"', "-c", 'approval_policy="never"',
    ...disabled, "-c", `developer_instructions=${JSON.stringify(SYSTEM)}`, job];
  const r = await run("codex", argv, cwd, { ...process.env, CODEX_HOME: home });
  rmSync(cwd, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true });
  const searches = [], fetched = []; let answer = "";
  for (const line of r.out.split("\n")) {
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type !== "item.completed") continue;
    const it = e.item;
    if (it.type === "web_search") { searches.push(it.query ?? it.action?.query ?? null); for (const u of [it.action?.url, ...(it.action?.urls ?? [])]) if (u) fetched.push(u); }
    if (it.type === "agent_message") answer = it.text ?? answer;
  }
  for (const m of answer.matchAll(/https?:\/\/[^\s)\]]+/g)) fetched.push(`seen:${m[0]}`);
  return { agent: "codex", model: null, answer, searches: searches.filter(Boolean), fetched, ms: r.ms, failed: r.code !== 0 || !answer, stderr: r.code ? r.err.slice(-300) : undefined };
}

// ---------- reading one answer ----------
const lower = (s) => String(s ?? "").toLowerCase();
const has = (text, who) => who.names.some((n) => n && lower(text).includes(lower(n))) || (who.domain && lower(text).includes(who.domain));
function read(res) {
  const pickLine = res.answer.match(/^\s*\**PICK:?\**\s*(.+)$/im)?.[1] ?? "";
  const shortLine = res.answer.match(/^\s*\**SHORTLIST:?\**\s*(.+)$/im)?.[1] ?? "";
  const [pickName, pickUrl] = pickLine.split("|").map((s) => s?.trim() ?? "");
  const shortlist = shortLine.split(/;|,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
  const urls = res.fetched.map((u) => u.replace(/^seen:/, ""));
  const touched = (who) => !!who.domain && urls.some((u) => domainOf(u) === who.domain);
  const status = (who) => has(pickLine, who) ? "picked" : has(shortLine, who) ? "shortlisted" : has(res.answer, who) ? "mentioned" : "absent";
  return {
    pick: { name: pickName || null, url: pickUrl || null, domain: pickUrl ? domainOf(pickUrl) : null }, shortlist,
    ours: { status: status(ours), visited: touched(ours) },
    rivals: Object.fromEntries(rivals.map((r) => [r.name, { status: status(r), visited: touched(r) }])),
    read_domains: [...new Set(res.fetched.filter((u) => !u.startsWith("seen:")).map(domainOf).filter(Boolean))],
    seen_domains: [...new Set(urls.map(domainOf).filter(Boolean))],
    formatted: !!pickLine,
  };
}
const POINTS = { picked: 1, shortlisted: 0.6, mentioned: 0.25, absent: 0 };

// ---------- run ----------
const tasks = [];
for (const job of jobs) for (const agent of agents) for (let n = 0; n < runs; n++) tasks.push({ job, agent });
console.error(`${tasks.length} agent runs (${jobs.length} jobs × ${agents.join(", ")} × ${runs}); each takes 1–5 minutes`);
const results = await pool(tasks, parallel, async (t, i) => {
  const res = t.agent === "codex" ? await runCodex(t.job) : await runClaude(t.job);
  const r = { job: t.job, ...res, ...read(res) };
  console.error(`  ${i + 1}/${tasks.length} ${t.agent}: ${r.failed ? "FAILED" : `${r.ours.status}; picked ${r.pick.name ?? "nothing"}`} (${Math.round(res.ms / 1000)}s)`);
  return r;
});

// ---------- score and benchmark ----------
const ok = results.filter((r) => !r.failed);
const scoreOf = (get) => (ok.length ? Math.round((ok.reduce((s, r) => s + POINTS[get(r)], 0) / ok.length) * 100) : null);
const rate = (get, s) => (ok.length ? Math.round((ok.filter((r) => get(r) === s).length / ok.length) * 100) : null);
const board = [{ name: ours.name, ours: true, get: (r) => r.ours.status }, ...rivals.map((v) => ({ name: v.name, get: (r) => r.rivals[v.name].status }))]
  .map((b) => ({ name: b.name, ours: !!b.ours, score: scoreOf(b.get), picked_pct: rate(b.get, "picked"), shortlisted_pct: rate(b.get, "shortlisted"), mentioned_pct: rate(b.get, "mentioned") }))
  .sort((a, b) => b.score - a.score);
// Products the agents chose that aren't in the ledger join the board too: the real competition is
// whatever agents pick, not only the rivals someone listed. Grouped by brand, the first word of the name.
const brandKey = (n) => lower(n).replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/)[0] || null;
const known = new Set([ours, ...rivals].flatMap((w) => w.names.map(brandKey)));
const found = {};
for (const r of ok) {
  const pk = brandKey(r.pick.name ?? "");
  const sk = new Set(r.shortlist.map(brandKey));
  for (const k of new Set([pk, ...sk])) {
    if (!k || known.has(k)) continue;
    const f = (found[k] ??= { name: r.pick.name && brandKey(r.pick.name) === k ? r.pick.name : r.shortlist.find((x) => brandKey(x) === k), picked: 0, shortlisted: 0 });
    if (k === pk) f.picked++; else f.shortlisted++;
  }
}
for (const f of Object.values(found).sort((a, b) => b.picked - a.picked || b.shortlisted - a.shortlisted).slice(0, 5)) {
  board.push({ name: f.name, discovered: true, score: Math.round(((f.picked * POINTS.picked + f.shortlisted * POINTS.shortlisted) / ok.length) * 100), picked_pct: Math.round((f.picked / ok.length) * 100), shortlisted_pct: Math.round((f.shortlisted / ok.length) * 100), mentioned_pct: null });
}
board.sort((a, b) => b.score - a.score);
const picks = {}; for (const r of ok) { const k = r.pick.name ?? "(none)"; picks[k] = (picks[k] ?? 0) + 1; }
const domains = {}; for (const r of ok) for (const d of r.seen_domains) domains[d] = (domains[d] ?? 0) + 1;
const perJob = jobs.map((j) => { const rs = ok.filter((r) => r.job === j); return { job: j, runs: rs.length, ours: rs.map((r) => `${r.agent}:${r.ours.status}`), picked: rs.map((r) => r.pick.name) }; });
const prev = runFiles(A.id, null, "agents").slice(-3).map((f) => { try { return f.read().score; } catch { return null; } }).filter((x) => x != null);

const out = {
  id: A.id, date: new Date().toISOString().slice(0, 10), method: "fresh agents with web search and fetch only; must pick one", agents, runs_per_job: runs,
  score: scoreOf((r) => r.ours.status), picked_pct: rate((r) => r.ours.status, "picked"), shortlisted_pct: rate((r) => r.ours.status, "shortlisted"),
  mentioned_pct: rate((r) => r.ours.status, "mentioned"), visited_pct: ok.length ? Math.round((ok.filter((r) => r.ours.visited).length / ok.length) * 100) : null,
  leader: board.find((b) => !b.ours && b.score > 0) ?? null, board, picked_instead: Object.entries(picks).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
  sources: Object.entries(domains).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([domain, runs]) => ({ domain, runs })),
  per_job: perJob, previous_scores: prev, failed: results.length - ok.length,
  cost_usd: Math.round(results.reduce((s, r) => s + (r.cost_usd ?? 0), 0) * 100) / 100,
  results: results.map(({ answer, ...r }) => ({ ...r, answer: answer.slice(-1500) })),
};
const file = writeRun(A.id, null, "agents", out);

console.log(`\nAgent search — ${ours.name} (${ok.length} runs${out.failed ? `, ${out.failed} failed` : ""})`);
console.log(`  score ${out.score}/100: picked ${out.picked_pct}%, shortlisted ${out.shortlisted_pct}%, mentioned ${out.mentioned_pct}%, site visited ${out.visited_pct}%${prev.length ? `; last runs ${prev.join(", ")}` : ""}`);
console.log(`  benchmark (same runs):`);
for (const b of board) console.log(`    ${String(b.score).padStart(3)}  ${b.name}${b.ours ? "  ← us" : b.discovered ? "  (not in the ledger's competitors)" : ""}  (picked ${b.picked_pct}%, shortlisted ${b.shortlisted_pct}%)`);
console.log(`  picked instead: ${out.picked_instead.slice(0, 6).map((p) => `${p.name} ×${p.n}`).join(", ")}`);
console.log(`  pages agents saw most: ${out.sources.slice(0, 10).map((s) => `${s.domain} (${s.runs})`).join(", ")}`);
console.log(`\nwrote ${file}`);
