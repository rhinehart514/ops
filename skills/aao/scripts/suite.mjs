#!/usr/bin/env node
// Suite: real agents try real tasks against the live MCP, and we grade what they did.
// Agents are the installed CLIs (Claude Code and Codex), each run in an empty directory
// with only the product's MCP server, no web, no shell, no user instructions.
// Usage: node suite.mjs <id> [--agents=claude,codex] [--runs=1] [--only=task,task] [--judge=on|off] [--model=<claude model>] [--parallel=3]
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, rmSync, symlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const OPS_HOME = process.env.OPS_HOME ?? join(homedir(), ".ops");
const ROOT = join(OPS_HOME, "presence");
const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--"));
const flag = (n, d) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
if (!id) { console.error("usage: suite.mjs <id> [--agents=claude,codex] [--runs=N] [--only=a,b] [--judge=on|off]"); process.exit(1); }

const ledgerPath = join(ROOT, `${id}.json`);
if (!existsSync(ledgerPath)) { console.error(`no ledger at ${ledgerPath}`); process.exit(1); }
const L = JSON.parse(readFileSync(ledgerPath, "utf8"));
const tasksPath = join(ROOT, id, "agent-tasks.json");
if (!existsSync(tasksPath)) { console.error(`no task file at ${tasksPath}; write one first (see the aao skill)`); process.exit(1); }
const T = JSON.parse(readFileSync(tasksPath, "utf8"));
const ep = (L.agent?.endpoints ?? []).find((e) => e.name === (T.endpoint ?? "public")) ?? L.agent?.endpoints?.[0];
// A server that needs an API key: an endpoint's `key_env` names the env var holding it. The key is added to the URL
// the agents call and is never written to the run file.
const urlOf = (e) => { const k = e?.key_env ? process.env[e.key_env] : ""; return k ? `${e.url}${e.url.includes("?") ? "&" : "?"}key=${encodeURIComponent(k)}` : e?.url; };
if (!ep) { console.error("ledger has no agent.endpoints"); process.exit(1); }
// A task may name another endpoint from the ledger ("endpoint": "jobs"); the default is the task file's.
const callUrl = (task) => {
  if (!task.endpoint) return urlOf(ep);
  const named = (L.agent?.endpoints ?? []).find((e) => e.name === task.endpoint);
  if (!named) { console.error(`task ${task.id} names endpoint ${task.endpoint}, which the ledger does not list`); process.exit(1); }
  return urlOf(named);
};

const agents = flag("agents", "claude,codex").split(",").map((s) => s.trim()).filter(Boolean);
const runs = Number(flag("runs", "1"));
const only = flag("only", "") ? new Set(flag("only", "").split(",")) : null;
const judgeOn = flag("judge", "on") !== "off";
const claudeModel = flag("model", "");
const parallel = Number(flag("parallel", "3"));
const tasks = T.tasks.filter((t) => !only || only.has(t.id));
// An outside agent has only the product's tools, so the test agent gets only those too.
const SYSTEM = "You are a helpful assistant. Answer using only the tools from the connected product server. Do not run shell commands or read local files. Answer the user directly.";
const EXCERPT = 4000;
const TIMEOUT = 300_000;

function run(cmd, argv, cwd, input, env = process.env) {
  return new Promise((resolve) => {
    const started = Date.now();
    const p = spawn(cmd, argv, { cwd, stdio: ["pipe", "pipe", "pipe"], env });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const timer = setTimeout(() => p.kill("SIGKILL"), TIMEOUT);
    p.on("close", (code) => { clearTimeout(timer); resolve({ code, out, err, ms: Date.now() - started }); });
    p.stdin.end(input ?? "");
  });
}

// A tool result is "empty" when every top-level array in it is empty.
function isEmpty(text) {
  try {
    const j = JSON.parse(text);
    const arrays = Object.values(j ?? {}).filter(Array.isArray);
    return arrays.length > 0 && arrays.every((a) => a.length === 0);
  } catch { return false; }
}
const resultText = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((b) => b.text ?? "").join("") : JSON.stringify(c ?? ""));

async function runClaude(task) {
  const cwd = mkdtempSync(join(tmpdir(), "aao-"));
  const cfg = join(cwd, "..", `aao-mcp-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(cfg, JSON.stringify({ mcpServers: { product: { type: "http", url: callUrl(task) } } }));
  const argv = ["-p", task.prompt, "--mcp-config", cfg, "--strict-mcp-config", "--tools", "", "--allowedTools", "mcp__product",
    "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM,
    "--output-format", "stream-json", "--verbose", ...(claudeModel ? ["--model", claudeModel] : [])];
  const r = await run("claude", argv, cwd);
  rmSync(cwd, { recursive: true, force: true }); rmSync(cfg, { force: true });
  const calls = [], pending = new Map();
  let answer = "", meta = {}, model = null;
  for (const line of r.out.split("\n")) {
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "system" && e.subtype === "init") model = e.model;
    if (e.type === "assistant") for (const b of e.message.content) {
      if (b.type === "tool_use") { const c = { tool: b.name.replace(/^mcp__product__/, ""), args: b.input, error: false, empty: false }; calls.push(c); pending.set(b.id, c); }
    }
    if (e.type === "user" && Array.isArray(e.message?.content)) for (const b of e.message.content) {
      if (b.type === "tool_result" && pending.has(b.tool_use_id)) { const c = pending.get(b.tool_use_id); const t = resultText(b.content); c.error = !!b.is_error; c.empty = isEmpty(t); c.result_chars = t.length; c.excerpt = t.slice(0, EXCERPT); }
    }
    if (e.type === "result") {
      answer = e.result ?? "";
      meta = { turns: e.num_turns, cost_usd: e.total_cost_usd, input_tokens: (e.usage?.input_tokens ?? 0) + (e.usage?.cache_read_input_tokens ?? 0) + (e.usage?.cache_creation_input_tokens ?? 0), output_tokens: e.usage?.output_tokens, failed: e.is_error || e.subtype !== "success" };
    }
  }
  return { agent: "claude", model, calls, off_surface: 0, answer, ms: r.ms, exit: r.code, ...meta, stderr: r.code ? r.err.slice(-400) : undefined };
}

// Codex gets a throwaway CODEX_HOME holding only the sign-in, so the user's config,
// plugins, AGENTS.md and ChatGPT apps (which can include the product's own app) stay out.
async function runCodex(task) {
  const cwd = mkdtempSync(join(tmpdir(), "aao-"));
  const home = mkdtempSync(join(tmpdir(), "aao-codex-home-"));
  symlinkSync(join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "auth.json"), join(home, "auth.json"));
  const disabled = ["apps", "plugins", "remote_plugin", "goals", "image_generation"].flatMap((f) => ["-c", `features.${f}=false`]);
  const argv = ["exec", "--json", "--ephemeral", "--skip-git-repo-check", "-s", "read-only",
    "-c", `mcp_servers.product.url=${JSON.stringify(callUrl(task))}`, "-c", 'web_search="disabled"', "-c", 'approval_policy="never"',
    ...disabled, "-c", `developer_instructions=${JSON.stringify(SYSTEM)}`, task.prompt];
  const r = await run("codex", argv, cwd, "", { ...process.env, CODEX_HOME: home });
  rmSync(cwd, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
  const calls = []; let answer = "", off = 0, usage = {}, turns = 0;
  for (const line of r.out.split("\n")) {
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    if (e.type === "turn.completed") { turns++; usage = e.usage ?? {}; }
    if (e.type !== "item.completed") continue;
    const it = e.item;
    if (it.type === "mcp_tool_call") {
      const t = resultText(it.result?.content);
      calls.push({ tool: String(it.tool).replace(/^.*[.]/, "").replace(/^mcp__product__/, ""), server: it.server, args: it.arguments, error: !!(it.error || it.result?.isError || it.status === "failed"), empty: isEmpty(t), result_chars: t.length, excerpt: t.slice(0, EXCERPT) });
    } else if (it.type === "command_execution" || it.type === "web_search" || it.type === "file_change") off++;
    else if (it.type === "agent_message") answer = it.text;
  }
  return { agent: "codex", model: null, calls, off_surface: off, answer, ms: r.ms, exit: r.code, turns: turns || null,
    input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, failed: r.code !== 0 || !answer, stderr: r.code ? r.err.slice(-400) : undefined };
}

async function judge(task, res) {
  const prompt = `You grade whether an AI agent completed a user's task using a product's tools. Be strict and literal.

Task the user gave: ${task.prompt}
Pass criterion: ${task.judge}
Tool calls and the start of each result. Results are cut off, so an answer may correctly state facts you cannot see; fail it only for facts the shown results contradict, or for missing what the criterion requires:
${res.calls.map((c) => `- ${c.tool}(${JSON.stringify(c.args ?? {}).slice(0, 200)})${c.error ? " ERROR" : c.empty ? " EMPTY" : ""}\n  ${(c.excerpt ?? "").slice(0, 4000).replace(/\s+/g, " ")}`).join("\n").slice(0, 20000) || "none"}
Agent's final answer:
"""
${res.answer.slice(0, 6000)}
"""

Reply with only JSON: {"pass": true|false, "why": "<one short sentence>"}`;
  const cwd = mkdtempSync(join(tmpdir(), "aao-j-"));
  const r = await run("claude", ["-p", prompt, "--model", "haiku", "--tools", "", "--system-prompt", "You are a strict grader. Reply with JSON only.", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--output-format", "json"], cwd);
  rmSync(cwd, { recursive: true, force: true });
  try {
    const text = JSON.parse(r.out).result;
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch { return { pass: null, why: "judge failed to answer" }; }
}

function grade(task, res) {
  const x = task.expect ?? {}, fails = [];
  const used = new Set(res.calls.map((c) => c.tool));
  if (res.failed) fails.push("run failed or timed out");
  if (x.tools_any?.length && !x.tools_any.some((t) => used.has(t))) fails.push(`used none of ${x.tools_any.join("/")}`);
  for (const t of x.tools_none ?? []) if (used.has(t)) fails.push(`used ${t}`);
  for (const re of x.answer_matches ?? []) if (!new RegExp(re, "i").test(res.answer)) fails.push(`answer lacks /${re}/`);
  for (const re of x.answer_not_matches ?? []) if (new RegExp(re, "i").test(res.answer)) fails.push(`answer has /${re}/`);
  if (res.off_surface) fails.push(`${res.off_surface} shell or file actions: answered from this machine, not the product`);
  const foreign = res.calls.filter((c) => c.server && c.server !== "product");
  if (foreign.length) fails.push(`called tools outside the product server (${foreign.map((c) => c.server).join(", ")}): isolation broke`);
  const counts = {}; for (const c of res.calls) counts[c.tool] = (counts[c.tool] ?? 0) + 1;
  return {
    checks_pass: fails.length === 0, fails,
    mcp_calls: res.calls.length,
    repeat_calls: Object.values(counts).reduce((s, n) => s + Math.max(0, n - 1), 0),
    errors: res.calls.filter((c) => c.error).length,
    empties: res.calls.filter((c) => c.empty).length,
    first_call_ok: res.calls.length ? !res.calls[0].error && !res.calls[0].empty : false,
  };
}

const jobs = [];
for (const task of tasks) callUrl(task); // every named endpoint exists before any agent runs
for (const task of tasks) for (const agent of agents) for (let i = 0; i < runs; i++) jobs.push({ task, agent, i });
const results = [];
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const { task, agent, i } = jobs[next++];
    const res = agent === "codex" ? await runCodex(task) : await runClaude(task);
    const g = grade(task, res);
    const j = judgeOn && task.judge && !res.failed ? await judge(task, res) : null;
    const pass = g.checks_pass && (j ? j.pass === true : true);
    results.push({ task: task.id, agent, run: i + 1, pass, ...g, judge: j, ...res });
    process.stderr.write(`${pass ? "PASS" : "FAIL"} ${agent.padEnd(6)} ${task.id}${pass ? "" : `  ${[...g.fails, j && j.pass === false ? `judge: ${j.why}` : null].filter(Boolean).join("; ")}`}\n`);
  }
}
await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));

const median = (a) => { const s = a.filter((n) => n != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const summarize = (rows) => ({
  runs: rows.length,
  pass_rate: rows.length ? Math.round((rows.filter((r) => r.pass).length / rows.length) * 100) : null,
  first_call_ok: rows.length ? Math.round((rows.filter((r) => r.first_call_ok).length / rows.length) * 100) : null,
  median_mcp_calls: median(rows.map((r) => r.mcp_calls)),
  repeat_calls: rows.reduce((s, r) => s + r.repeat_calls, 0),
  errors: rows.reduce((s, r) => s + r.errors, 0),
  empties: rows.reduce((s, r) => s + r.empties, 0),
  median_input_tokens: median(rows.map((r) => r.input_tokens)),
  median_seconds: median(rows.map((r) => Math.round(r.ms / 1000))),
});
const out = {
  id, date: new Date().toISOString().slice(0, 10), endpoint: ep.url, agents, runs, judge: judgeOn,
  summary: Object.fromEntries(agents.map((a) => [a, summarize(results.filter((r) => r.agent === a))])),
  tasks: Object.fromEntries(tasks.map((t) => [t.id, Object.fromEntries(agents.map((a) => [a, summarize(results.filter((r) => r.agent === a && r.task === t.id))]))])),
  results,
};
const dir = join(ROOT, id);
mkdirSync(dir, { recursive: true });
let file = join(dir, `suite-${out.date}.json`);
for (let n = 2; existsSync(file); n++) file = join(dir, `suite-${out.date}-${n}.json`);
writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

console.log(`\n${id} agent suite ${out.date}  (${tasks.length} tasks × ${runs} run${runs > 1 ? "s" : ""}, ${ep.url})`);
for (const a of agents) {
  const s = out.summary[a];
  console.log(`  ${a.padEnd(6)} pass ${s.pass_rate}%  first call ok ${s.first_call_ok}%  median ${s.median_mcp_calls} calls  ${s.repeat_calls} repeat calls  ${s.errors} errors  ${s.empties} empty  median ${s.median_input_tokens ?? "?"} input tokens  ${s.median_seconds}s`);
}
console.log(`  task${" ".repeat(24)}${agents.map((a) => a.padEnd(8)).join("")}`);
for (const t of tasks) console.log(`  ${t.id.padEnd(28)}${agents.map((a) => `${out.tasks[t.id][a].pass_rate}%`.padEnd(8)).join("")}`);
console.log(`wrote ${file}`);
