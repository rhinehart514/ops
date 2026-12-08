#!/usr/bin/env node
// Surface: what an agent gets from a product's live MCP endpoints and discovery files.
// Reads the ledger's `agent.endpoints`, speaks MCP over HTTP (initialize, tools/list),
// and measures what every agent loads before its first call.
// Usage: node surface.mjs <id>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const OPS_HOME = process.env.OPS_HOME ?? join(homedir(), ".ops");
const ROOT = join(OPS_HOME, "presence");
const id = process.argv[2];
if (!id) { console.error("usage: surface.mjs <id>"); process.exit(1); }
const ledgerPath = join(ROOT, `${id}.json`);
if (!existsSync(ledgerPath)) { console.error(`no ledger at ${ledgerPath}`); process.exit(1); }
const L = JSON.parse(readFileSync(ledgerPath, "utf8"));
const endpoints = L.agent?.endpoints ?? [];
if (!endpoints.length) { console.error(`ledger has no agent.endpoints; add them first`); process.exit(1); }

const tok = (chars) => Math.round(chars / 4); // rough estimate; label it as one
const len = (v) => (v === undefined ? 0 : JSON.stringify(v).length);

// MCP over streamable HTTP: replies come back as JSON or as SSE `data:` lines.
function parseBody(text) {
  const t = text.trim();
  if (t.startsWith("{")) return JSON.parse(t);
  const data = t.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean);
  return JSON.parse(data[data.length - 1]);
}
async function rpc(url, method, params, session, idn = 1) {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (session) headers["mcp-session-id"] = session;
  const body = { jsonrpc: "2.0", method, ...(params ? { params } : {}), ...(idn ? { id: idn } : {}) };
  const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const sid = r.headers.get("mcp-session-id") || session;
  if (!idn) return { sid };
  const text = await r.text();
  if (!r.ok) throw new Error(`${method}: HTTP ${r.status} ${text.slice(0, 120)}`);
  return { sid, msg: parseBody(text) };
}

async function listTools(url) {
  const init = await rpc(url, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "aao-surface", version: "1" } });
  const sid = init.sid;
  await rpc(url, "notifications/initialized", undefined, sid, 0).catch(() => {});
  const tools = [];
  let cursor;
  for (let i = 0; i < 20; i++) {
    const { msg } = await rpc(url, "tools/list", cursor ? { cursor } : {}, sid, 2 + i);
    if (msg.error) throw new Error(`tools/list: ${msg.error.message}`);
    tools.push(...(msg.result?.tools ?? []));
    cursor = msg.result?.nextCursor;
    if (!cursor) break;
  }
  return { server: init.msg?.result?.serverInfo ?? null, instructions: init.msg?.result?.instructions ?? null, tools };
}

function lintTool(t) {
  const issues = [];
  const props = t.inputSchema?.properties ?? {};
  if (!t.title && !t.annotations?.title) issues.push("no title");
  if (t.annotations?.readOnlyHint === undefined && t.annotations?.destructiveHint === undefined) issues.push("no readOnly/destructive hint");
  const d = t.description ?? "";
  if (!d) issues.push("no description");
  else if (d.length > 600) issues.push(`description ${d.length} chars`);
  const undescribed = Object.entries(props).filter(([, p]) => !p?.description).map(([k]) => k);
  if (undescribed.length) issues.push(`params without description: ${undescribed.join(", ")}`);
  return issues;
}

async function status(url) {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    return { status: r.status, type: r.headers.get("content-type"), bytes: (await r.text()).length };
  } catch (e) { return { status: `error (${e.name})` }; }
}

const origin = `https://${L.domain.replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`;
const out = { id, date: new Date().toISOString().slice(0, 10), discovery: {}, endpoints: [] };
for (const p of ["/llms.txt", "/llms-full.txt", "/.well-known/mcp.json", "/.well-known/mcp/server-card.json", "/openapi.json", "/.well-known/oauth-protected-resource"]) {
  out.discovery[p] = await status(origin + p);
}

for (const ep of endpoints) {
  const row = { name: ep.name, url: ep.url };
  try {
    const { server, instructions, tools } = await listTools(ep.url);
    const per = tools.map((t) => ({
      name: t.name,
      desc_chars: (t.description ?? "").length,
      input_chars: len(t.inputSchema),
      output_chars: len(t.outputSchema),
      meta_chars: len(t._meta),
      read_only: t.annotations?.readOnlyHint ?? null,
      issues: lintTool(t),
    }));
    const total = len(tools);
    const output = per.reduce((s, t) => s + t.output_chars, 0);
    Object.assign(row, {
      server, instructions_chars: (instructions ?? "").length,
      tools: tools.length,
      list_chars: total, list_tokens_est: tok(total),
      output_schema_share: total ? Math.round((output / total) * 100) : 0,
      writes: per.filter((t) => t.read_only === false).map((t) => t.name),
      issues: per.filter((t) => t.issues.length).map((t) => ({ tool: t.name, issues: t.issues })),
      per_tool: per,
    });
  } catch (e) { row.error = String(e.message ?? e); }
  out.endpoints.push(row);
}

const dir = join(ROOT, id);
mkdirSync(dir, { recursive: true });
const file = join(dir, `surface-${out.date}.json`);
writeFileSync(file, JSON.stringify(out, null, 2) + "\n");

console.log(`${id} surface ${out.date}`);
for (const [p, s] of Object.entries(out.discovery)) console.log(`  ${p.padEnd(40)} ${s.status}${s.type ? ` ${s.type.split(";")[0]}` : ""}`);
for (const r of out.endpoints) {
  if (r.error) { console.log(`  [${r.name}] ${r.url}  ERROR ${r.error}`); continue; }
  console.log(`  [${r.name}] ${r.url}  ${r.tools} tools, tools/list ≈${r.list_tokens_est} tokens (est.), ${r.output_schema_share}% output schemas, ${r.writes.length} write tools`);
  for (const i of r.issues) console.log(`     ${i.tool}: ${i.issues.join("; ")}`);
}
console.log(`wrote ${file}`);
