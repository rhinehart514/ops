#!/usr/bin/env node
// Stranger run: a browser agent with no context lands on a real entry page and
// tries to do one of the product's core jobs, the way a first-time visitor would.
// The agent is the installed `claude` CLI on the owner's own sign-in, driving an
// isolated, headless browser of its own through the pinned Playwright MCP (never
// the owner's Chrome). It records whether it finished, clicks, fields typed,
// seconds, dead ends, and every console and network error, on desktop and a phone.
//
// Usage: node stranger.mjs <id> [--devices=desktop,phone] [--runs=1] [--only=a,b] [--origin=http://localhost:3000]
//                          [--judge=on|off] [--model=sonnet] [--parallel=2]
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, existsSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { args, stop, readLedger, originOf, writeRun, get, runId, PRESENCE, today, readJSON, MARK } from "../../../lib/ops.mjs";
import { playwrightMcpServer, writeInitScript, DEVICES } from "../../../lib/browser.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: stranger.mjs <id> [--devices=desktop,phone] [--runs=N] [--only=a,b] [--origin=URL] [--judge=on|off] [--model=sonnet]");
const L = readLedger(id);
const C = L.conversion ?? {};
const tasksPath = join(PRESENCE, id, C.jobs_file ?? "stranger-tasks.json");
if (!existsSync(tasksPath)) stop(`not configured: no task file at ${tasksPath}; write one first (see the cro skill)`, 0);
const T = readJSON(tasksPath);
// --origin runs the same jobs against a preview or a local production build: the "after" run before a merge.
const originFlag = String(flag("origin", "") || "");
const origin = originFlag ? new URL(originFlag).origin : originOf(L);

const devices = String(flag("devices", "desktop,phone")).split(",").map((s) => s.trim()).filter((d) => DEVICES[d]);
const runs = Number(flag("runs", "1"));
const only = list("only");
const judgeOn = flag("judge", "on") !== "off";
const model = String(flag("model", "sonnet"));
const parallel = Number(flag("parallel", "2"));
const tasks = (T.tasks ?? []).filter((t) => !only || only.has(t.id));
const TIMEOUT = 600_000;
// The product's own error page, so a crash behind a click counts as one.
const CRASH = new RegExp(C.crash_pattern ?? "error boundary|Application error|Something went wrong|Unhandled Runtime Error|Minified React error", "i");

// A call or email link is the conversion on a services site: stop there, mark the goal,
// and show the placeholder page, the same way a counted outbound link stops.
const CONTACT_STOP = `
(() => {
  if (location.protocol === "about:") return;
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a) return;
    let url; try { url = new URL(a.getAttribute("href"), location.href); } catch { return; }
    if (url.protocol !== "tel:" && url.protocol !== "mailto:") return;
    e.preventDefault(); e.stopImmediatePropagation();
    const dest = url.protocol + url.pathname;
    console.warn("[ops-goal] contact " + dest);
    location.href = "about:blank#ops-reached=" + encodeURIComponent(dest);
  }, true);
})();
`;

// Preflight: no agent runs against a site that doesn't answer, or without the agent CLI.
try { execFileSync("claude", ["--version"], { stdio: "ignore", timeout: 20000 }); } catch { stop("not configured: the claude CLI isn't installed or signed in; the stranger run uses it", 0); }
const probe = await get(origin + "/", { timeout: 15000 });
if (!probe.status) stop(`network error: ${origin} did not answer (${probe.error}); nothing was run`, 0);

const SYSTEM = [
  "You are a person visiting this website for the first time. You have only a web browser (the browser tools) and know nothing about the site beyond what you see on it.",
  "Act like a regular visitor: read the page, scroll, click and type into the page. Don't type any web address into the address bar except the starting page you are given.",
  "Stop at any sign-in, account-creation or payment page. Never enter an email, password, name, phone number or payment details, and never submit a form that sends a message or creates an account.",
  "When you finish or give up, say in one or two sentences what you did, the address of the page you ended on, and whether you got what you needed.",
].join(" ");

const PAGE_URL = /Page URL:\s*(\S+)/g;
// Console files look like: "[  1119ms] [WARNING] message @ source:line"
const CONSOLE_LINE = /^\[\s*(\d+)ms\]\s*\[(ERROR|WARNING)\]\s*(.*?)(?: @ \S+)?$/gm;
// OAuth state and codes in sign-in URLs are one-time values; never write them.
const redact = (u) => u.replace(/([?&%](?:26|3F)?(?:state|code)(?:=|%3D))[^&%\s]+/gi, "$1…");

function spawnRun(cmd, argv, cwd) {
  return new Promise((resolve) => {
    const started = Date.now();
    const p = spawn(cmd, argv, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    const lines = []; let buf = "", err = "";
    p.stdout.on("data", (d) => {
      buf += d; let i;
      while ((i = buf.indexOf("\n")) >= 0) { lines.push({ at: Date.now() - started, text: buf.slice(0, i) }); buf = buf.slice(i + 1); }
    });
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => (err += String(e.message)));
    const timer = setTimeout(() => p.kill("SIGKILL"), TIMEOUT);
    p.on("close", (code) => { clearTimeout(timer); if (buf.trim()) lines.push({ at: Date.now() - started, text: buf }); resolve({ code, lines, err, ms: Date.now() - started }); });
    p.stdin.end("");
  });
}
const resultText = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((b) => b.text ?? "").join("") : JSON.stringify(c ?? ""));

async function runOne(task, device) {
  const cwd = mkdtempSync(join(tmpdir(), "cro-"));
  const out = mkdtempSync(join(tmpdir(), "cro-out-"));
  const cfgDir = mkdtempSync(join(tmpdir(), "cro-cfg-"));
  const initFile = writeInitScript(cfgDir, { outbound: C.outbound_path ?? null });
  appendFileSync(initFile, CONTACT_STOP);
  const cfg = join(cfgDir, "mcp.json");
  writeFileSync(cfg, JSON.stringify({ mcpServers: { browser: playwrightMcpServer({ device, initFile, outDir: out }) } }));
  const entry = new URL(task.entry, origin).toString();
  const argv = ["-p", `Start at ${entry}\n\n${task.prompt}`, "--mcp-config", cfg, "--strict-mcp-config", "--tools", "", "--allowedTools", "mcp__browser",
    "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--system-prompt", SYSTEM,
    "--output-format", "stream-json", "--verbose", "--model", model];
  const r = await spawnRun("claude", argv, cwd);
  if (process.env.CRO_DEBUG) writeFileSync(process.env.CRO_DEBUG, r.lines.map((l) => redact(l.text)).join("\n"));
  // Playwright MCP writes console entries and page snapshots to files in --output-dir, not into the tool result.
  const files = existsSync(out) ? readdirSync(out) : [];
  const fileConsole = files.filter((f) => f.startsWith("console")).sort().map((f) => readFileSync(join(out, f), "utf8")).join("\n");
  const snapshotText = files.filter((f) => f.endsWith(".yml")).map((f) => readFileSync(join(out, f), "utf8")).join("\n");
  if (process.env.CRO_DEBUG) writeFileSync(process.env.CRO_DEBUG + ".console", redact(fileConsole));
  for (const d of [cwd, out, cfgDir]) rmSync(d, { recursive: true, force: true });

  const steps = [], pending = new Map(), urls = [];
  let seenText = snapshotText, answer = "", meta = {}, firstGoalAt = null;
  const goalRes = (task.expect?.url_any ?? []).map((s) => new RegExp(s, "i"));
  for (const { at, text } of r.lines) {
    if (!text.trim()) continue;
    let e; try { e = JSON.parse(text); } catch { continue; }
    if (e.type === "assistant") for (const b of e.message.content) {
      if (b.type !== "tool_use") continue;
      const s = { tool: b.name.replace(/^mcp__browser__/, ""), args: b.input, at, error: false };
      // A navigate to an address the visitor already saw on a page is following a link, not typing one.
      if (s.tool === "browser_navigate" && steps.length) {
        let path = s.args?.url ?? "";
        try { const u = new URL(path, origin); path = u.origin === origin ? u.pathname + u.search : u.href; } catch {}
        s.followed = !!path && seenText.includes(path);
      }
      steps.push(s); pending.set(b.id, s);
    }
    if (e.type === "user" && Array.isArray(e.message?.content)) for (const b of e.message.content) {
      if (b.type !== "tool_result" || !pending.has(b.tool_use_id)) continue;
      const s = pending.get(b.tool_use_id); const t = resultText(b.content);
      seenText += t;
      s.error = !!b.is_error;
      if (s.error) s.message = t.slice(0, 300);
      for (const m of t.matchAll(PAGE_URL)) { const u = redact(m[1]); s.url = u; if (urls.at(-1) !== u) urls.push(u); }
      const hit = (s.url && goalRes.some((re) => re.test(s.url))) || /\[ops-goal\]/.test(t);
      if (hit && firstGoalAt == null) firstGoalAt = at;
    }
    if (e.type === "result") {
      answer = redact(e.result ?? "");
      meta = { turns: e.num_turns, cost_usd: e.total_cost_usd, failed: e.is_error || e.subtype !== "success" };
    }
  }
  if (!r.lines.length) meta.failed = true;
  const cons = [...fileConsole.matchAll(CONSOLE_LINE)].map((m) => ({ ms: Number(m[1]), level: m[2].toLowerCase(), text: m[3].slice(0, 300) }));
  const navs = cons.filter((c) => c.text.startsWith("[ops-nav]")).map((c) => {
    const m = /\[ops-nav\] (\S+) ttfb=(\d+)ms load=(\d+)ms (\S+)/.exec(c.text);
    return m ? { status: Number(m[1]) || m[1], ttfb_ms: Number(m[2]), load_ms: Number(m[3]), path: m[4] } : null;
  }).filter(Boolean);
  const goals = cons.filter((c) => c.text.startsWith("[ops-goal]")).map((c) => c.text.replace("[ops-goal] ", ""));
  // Group errors by message with query strings stripped, so one broken script counts once per page load.
  const errMap = new Map();
  for (const c of cons.filter((c) => c.level === "error")) { const k = c.text.replace(/\?[^\s'"]*/g, "").slice(0, 200); errMap.set(k, (errMap.get(k) ?? 0) + 1); }
  const count = (name) => steps.filter((s) => s.tool === name).length;
  const fields = count("browser_type") + steps.filter((s) => s.tool === "browser_fill_form").reduce((n, s) => n + (s.args?.fields?.length ?? 1), 0) + count("browser_select_option");
  return {
    task: task.id, device, model, entry, answer, urls, goals,
    reached_goal: firstGoalAt != null || goals.length > 0,
    seconds_to_goal: firstGoalAt != null ? Math.round(firstGoalAt / 1000) : null,
    seconds: Math.round(r.ms / 1000),
    steps: steps.length,
    clicks: count("browser_click") + steps.filter((s) => s.followed).length,
    link_navigations: steps.filter((s) => s.followed).length,
    crashes: cons.filter((c) => c.level === "error" && CRASH.test(c.text)).length + (CRASH.test(seenText) ? 1 : 0),
    fields_typed: fields,
    typed_urls: steps.filter((s, i) => i > 0 && s.tool === "browser_navigate" && !s.followed).length,
    backs: count("browser_navigate_back"),
    tool_errors: steps.filter((s) => s.error).map((s) => `${s.tool}: ${s.message}`),
    pages_4xx_5xx: navs.filter((n) => typeof n.status === "number" && n.status >= 400).map((n) => `${n.status} ${n.path}`),
    navs, errors: [...errMap].map(([text, times]) => ({ text, times })),
    trail: steps.map((s) => ({ tool: s.tool, at_s: Math.round(s.at / 1000), url: s.url ?? null, ref: s.args?.element ?? s.args?.url ?? s.args?.text ?? undefined, error: s.error || undefined, followed: s.followed })),
    exit: r.code, ...meta, stderr: r.code ? r.err.slice(-400) : undefined,
  };
}

async function judge(task, res) {
  const prompt = `You grade whether a first-time website visitor completed a task. Be strict and literal.

Task: ${task.prompt}
Pass criterion: ${task.judge}
Pages visited, in order: ${res.urls.join(" -> ") || "none"}
Outside links reached: ${res.goals.join("; ") || "none"}
(By design the test stops at an outside link and shows a placeholder page instead of loading it, so production click counts stay clean. Reaching that placeholder means the visitor reached the outside link; don't fail a run for not seeing the outside page.)
Steps: ${res.trail.map((s) => `${s.tool}${s.ref ? ` "${String(s.ref).slice(0, 60)}"` : ""}${s.error ? " ERROR" : ""}`).join(", ").slice(0, 4000)}
Visitor's final words:
"""
${res.answer.slice(0, 3000)}
"""

Reply with only JSON: {"pass": true|false, "dead_ends": ["<short description of each wrong turn or confusing moment>"], "why": "<one short sentence>"}`;
  const cwd = mkdtempSync(join(tmpdir(), "cro-j-"));
  const r = await spawnRun("claude", ["-p", prompt, "--model", "haiku", "--tools", "", "--system-prompt", "You are a strict grader. Reply with JSON only.", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--output-format", "json"], cwd);
  rmSync(cwd, { recursive: true, force: true });
  try {
    const t = JSON.parse(r.lines.map((l) => l.text).join("\n")).result;
    return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
  } catch { return { pass: null, dead_ends: [], why: "judge failed to answer" }; }
}

function grade(task, res) {
  const x = task.expect ?? {}, fails = [];
  if (res.failed) fails.push("run failed or timed out");
  if (x.url_any?.length && !res.reached_goal) fails.push(`never reached ${x.url_any.join(" or ")}`);
  for (const re of x.answer_matches ?? []) if (!new RegExp(re, "i").test(res.answer)) fails.push(`answer lacks /${re}/`);
  if (res.typed_urls) fails.push(`typed ${res.typed_urls} address(es) instead of following the site`);
  return { checks_pass: fails.length === 0, fails };
}

const RUN_ID = runId("cro");
// Marker requests let counts drop this run's traffic. The user agent carries the marker too,
// because some request records (Vercel's) drop the query string.
const uaMarker = (phase) => fetch(`${origin}/robots.txt?${MARK}=${RUN_ID}-${phase}`, { headers: { "user-agent": `${MARK}/${RUN_ID}-${phase}` }, signal: AbortSignal.timeout(15000) }).catch(() => {});
await uaMarker("start");
const jobs = [];
for (const task of tasks) for (const device of devices) for (let i = 0; i < runs; i++) jobs.push({ task, device, i });
const results = [];
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const { task, device, i } = jobs[next++];
    const res = await runOne(task, device);
    const g = grade(task, res);
    const j = judgeOn && task.judge && !res.failed ? await judge(task, res) : null;
    const pass = g.checks_pass && (j ? j.pass === true : true);
    results.push({ pass, ...g, judge: j, run: i + 1, ...res });
    process.stderr.write(`${pass ? "PASS" : "FAIL"} ${device.padEnd(7)} ${task.id}  ${res.clicks} clicks, ${res.fields_typed} fields, ${res.seconds}s${res.errors.length ? `, ${res.errors.length} errors` : ""}${pass ? "" : `  ${[...g.fails, j && j.pass === false ? `judge: ${j.why}` : null].filter(Boolean).join("; ")}`}\n`);
  }
}
await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));
await uaMarker("end");

const median = (a) => { const s = a.filter((n) => n != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const summarize = (rows) => ({
  runs: rows.length,
  pass_rate: rows.length ? Math.round((rows.filter((r) => r.pass).length / rows.length) * 100) : null,
  median_clicks: median(rows.map((r) => r.clicks)),
  median_fields: median(rows.map((r) => r.fields_typed)),
  median_seconds_to_goal: median(rows.map((r) => r.seconds_to_goal)),
  median_seconds: median(rows.map((r) => r.seconds)),
  dead_ends: rows.reduce((s, r) => s + r.backs + r.pages_4xx_5xx.length + (r.judge?.dead_ends?.length ?? 0), 0),
  errors: rows.reduce((s, r) => s + r.errors.reduce((n, e) => n + e.times, 0), 0),
  crashes: rows.reduce((s, r) => s + r.crashes, 0),
  median_ttfb_ms: median(rows.flatMap((r) => r.navs.map((n) => n.ttfb_ms))),
});
const out = {
  id, date: today(), run_id: RUN_ID, origin, model, devices, runs, judge: judgeOn,
  summary: Object.fromEntries(devices.map((d) => [d, summarize(results.filter((r) => r.device === d))])),
  tasks: Object.fromEntries(tasks.map((t) => [t.id, Object.fromEntries(devices.map((d) => [d, summarize(results.filter((r) => r.device === d && r.task === t.id))]))])),
  results,
};
const file = writeRun(id, "", "stranger", out);
console.log(`\n${id} stranger run ${out.date}  (${tasks.length} jobs × ${devices.join("+")} × ${runs} run${runs > 1 ? "s" : ""}, ${model})`);
for (const d of devices) {
  const s = out.summary[d];
  console.log(`  ${d.padEnd(7)} finished ${s.pass_rate ?? "?"}%  median ${s.median_clicks} clicks, ${s.median_fields} fields, ${s.median_seconds_to_goal ?? "?"}s to goal  ${s.dead_ends} dead ends  ${s.errors} errors  ${s.crashes} crashes  median TTFB ${s.median_ttfb_ms ?? "?"}ms`);
}
for (const t of tasks) console.log(`  ${t.id.padEnd(28)}${devices.map((d) => `${out.tasks[t.id][d].pass_rate ?? "?"}%`.padEnd(9)).join("")}`);
console.log(`wrote ${file}`);
