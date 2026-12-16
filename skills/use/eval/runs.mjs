#!/usr/bin/env node
// Mine every past /use run from Claude Code session logs (~/.claude/projects/**/*.jsonl).
// A run starts where /use was invoked (the slash command, or the Skill tool with skill "use" / "ops:use")
// and ends at the next message the person typed. For each run it records what the run did (scripts,
// references read, browser and phone evidence, subagents), what it said it did, what it showed, the
// person's next message, tokens and wall time. Reads only; writes one JSON file.
//
// Usage: node runs.mjs [--root=~/.claude/projects] [--out=runs.json] [--since=2026-11-01]
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { createHash } from "node:crypto";
import { homedir } from "node:os";

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const root = arg("root", join(homedir(), ".claude/projects")).replace(/^~/, homedir());
const out = arg("out", "runs.json");
const since = arg("since", "2000-01-01");

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); const s = statSync(p); return s.isDirectory() ? walk(p) : n.endsWith(".jsonl") ? [p] : []; });
const files = walk(root).filter((f) => { try { return readFileSync(f, "utf8").match(/<command-name>\/(ops:)?use<\/command-name>|"skill":"(ops:)?use"/); } catch { return false; } });

const SCRIPTS = ["context", "compose", "look", "material", "coldread", "copycheck", "floor", "move", "eval-use", "taste", "ledger"];
const textOf = (c) => typeof c === "string" ? c : Array.isArray(c) ? c.filter((b) => b.type === "text").map((b) => b.text).join("\n") : "";
const isHuman = (r) => r.type === "user" && !r.isMeta && !r.isSidechain && !(Array.isArray(r.message?.content) && r.message.content.some((b) => b.type === "tool_result"))
  && !/^\s*<(local-command|command-message|system-reminder|task-notification|bash-|user-memory)/.test(textOf(r.message?.content)) && textOf(r.message?.content).trim().length > 0
  && !/^(Base directory for this skill|Caveat:)/.test(textOf(r.message?.content));
const invocation = (r) => {
  if (r.type === "user") {
    const t = textOf(r.message?.content);
    const m = t.match(/<command-name>\/(ops:)?use<\/command-name>/);
    if (m) return { how: "slash", args: (t.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? "").trim() };
  }
  if (r.type === "assistant" && Array.isArray(r.message?.content)) {
    const b = r.message.content.find((x) => x.type === "tool_use" && x.name === "Skill" && /^(ops:)?use$/.test(x.input?.skill ?? ""));
    if (b) return { how: "skill-tool", args: String(b.input?.args ?? "").trim() };
  }
  return null;
};

const runs = [];
for (const f of files) {
  let recs = [];
  for (const l of readFileSync(f, "utf8").split("\n")) { if (!l.trim()) continue; try { const r = JSON.parse(l); if (r.type === "user" || r.type === "assistant") recs.push(r); } catch {} }
  const sub = f.includes("/subagents/") || recs.some((r) => r.isSidechain);
  for (let i = 0; i < recs.length; i++) {
    const inv = invocation(recs[i]);
    if (!inv) continue;
    if ((recs[i].timestamp ?? "") < since) continue;
    // The request: for a slash command its args; for the Skill tool, the last human message before it.
    let request = inv.args;
    if (inv.how === "skill-tool" || !request) for (let k = i - 1; k >= 0; k--) if (isHuman(recs[k])) { request = (request ? request + " || " : "") + textOf(recs[k].message.content); break; }
    // Window: to the next human message, or the next /use invocation.
    let j = i + 1;
    while (j < recs.length && !isHuman(recs[j]) && !invocation(recs[j])) j++;
    const win = recs.slice(i, j);
    const nextInv = j < recs.length ? invocation(recs[j]) : null;
    const next = j < recs.length && isHuman(recs[j]) && !(nextInv?.how === "slash") ? textOf(recs[j].message.content) : nextInv?.how === "slash" ? `/use ${nextInv.args}` : null;
    const nextIsUse = j < recs.length && !!invocation(recs[j]);
    const tools = [], bash = [], reads = [], texts = [], agents = [], seenMsg = new Set();
    let tokIn = 0, tokOut = 0, tokCacheRead = 0, tokCacheWrite = 0;
    let base = null, skillText = "";
    for (const r of win) {
      if (r.type === "user") { const t = textOf(r.message?.content); const b = t.match(/Base directory for this skill: (\S+)/); if (b && !base) { base = b[1]; skillText = t; } continue; }
      const m = r.message ?? {};
      if (m.id && !seenMsg.has(m.id) && m.usage) { seenMsg.add(m.id); const u = m.usage; tokIn += u.input_tokens ?? 0; tokOut += u.output_tokens ?? 0; tokCacheRead += u.cache_read_input_tokens ?? 0; tokCacheWrite += u.cache_creation_input_tokens ?? 0; }
      for (const b of Array.isArray(m.content) ? m.content : []) {
        if (b.type === "text") texts.push(b.text);
        if (b.type !== "tool_use") continue;
        tools.push(b.name);
        if (b.name === "Bash") bash.push(String(b.input?.command ?? ""));
        if (b.name === "Read") reads.push(String(b.input?.file_path ?? ""));
        if (b.name === "Agent" || b.name === "Task") agents.push(String(b.input?.description ?? "") + " :: " + String(b.input?.prompt ?? "").slice(0, 300));
      }
    }
    const scriptRuns = {};
    for (const c of bash) for (const s of SCRIPTS) { const re = new RegExp(`${s}\\.mjs(\\s+\\S+)?(\\s+(spec|crops|blind|reactions))?`, "g"); for (const m of c.matchAll(re)) { const k = s === "material" && m[3] ? `material:${m[3]}` : s; scriptRuns[k] = (scriptRuns[k] ?? 0) + 1; } }
    const shellReads = bash.flatMap((c) => c.match(/skills\/use\/(references|assets)\/[\w./-]+\.md/g) ?? []).map((x) => "skills/use/" + x.split("skills/use/")[1]);
    const refs = [...new Set([...reads, ...shellReads].filter((p) => /skills\/use\//.test(p)).map((p) => p.split("skills/use/")[1]))];
    const edits = win.flatMap((r) => (Array.isArray(r.message?.content) ? r.message.content : []).filter((b) => b.type === "tool_use" && /^(Edit|Write|MultiEdit)$/.test(b.name)).map((b) => String(b.input?.file_path ?? "")));
    const verdictWrites = edits.filter((p) => /verdicts\/log\.md|verdicts-pending/.test(p)).length + bash.filter((c) => /verdicts\/log\.md/.test(c) && /(>>|cat >|tee|python|node -e|perl|sed -i)/.test(c)).length;
    const toolSet = tools.reduce((a, t) => ((a[t] = (a[t] ?? 0) + 1), a), {});
    const all = texts.join("\n");
    const final = texts.slice(-3).join("\n");
    const browserTools = tools.filter((t) => /playwright|preview_|chrome|claude-in-chrome|chrome-devtools/.test(t));
    const phoneEvidence = bash.some((c) => /devices=[^ ]*phone|--device=phone|390|375|iphone/i.test(c)) || win.some((r) => (r.message?.content ?? []).some?.((b) => b.type === "tool_use" && /resize|emulate/.test(b.name) && /3[0-9]{2}|phone|mobile/i.test(JSON.stringify(b.input ?? {}))));
    const t0 = recs[i].timestamp, t1 = win[win.length - 1]?.timestamp;
    runs.push({
      uuid: recs[i].uuid, file: f.replace(root + "/", ""), session: basename(f, ".jsonl"), subagent: sub, project: f.replace(root + "/", "").split("/")[0],
      at: t0, minutes: t0 && t1 ? Math.round((Date.parse(t1) - Date.parse(t0)) / 600) / 100 : null,
      how: inv.how, skill_chars: skillText.length, skill_hash: skillText ? createHash("sha1").update(skillText.replace(/Base directory for this skill: \S+/, "")).digest("hex").slice(0, 8) : null,
      skill_links: [...new Set(skillText.match(/\((references|assets|scripts)\/[^)]+\)/g) ?? [])].map((x) => x.slice(1, -1)), request: request.slice(0, 1500), skill_base: base,
      tokens: { input: tokIn, output: tokOut, cache_read: tokCacheRead, cache_write: tokCacheWrite, total: tokIn + tokOut + tokCacheRead + tokCacheWrite },
      tool_calls: tools.length, tools: toolSet, scripts: scriptRuns, refs, agents, files_edited: [...new Set(edits)].length, verdict_writes: verdictWrites,
      reads_verdict_log: [...reads, ...bash].some((x) => /verdicts\/log\.md/.test(x)), reads_design_md: reads.some((x) => /DESIGN\.md$/.test(x)) || bash.some((c) => /cat [^|]*DESIGN\.md/.test(c)),
      evidence: {
        browser_calls: browserTools.length, phone: phoneEvidence,
        external_nav: [...new Set(win.flatMap((r) => (r.message?.content ?? []).filter?.((b) => b.type === "tool_use") ?? []).map((b) => JSON.stringify(b.input ?? {})).join(" ").match(/https?:\/\/[^\s"'\\)]+/g) ?? [])].filter((u) => !/localhost|127\.0\.0\.1|anthropic|github\.com\/rhinehart/.test(u)).slice(0, 30),
        images_shown: (all.match(/!\[[^\]]*\]\([^)]+\.(png|jpe?g|gif|webp|mp4|webm)\)/gi) ?? []).length,
        html_render: tools.filter((t) => /html_render|html_preview/.test(t)).length,
        recording: tools.filter((t) => /recording|gif_creator|screencast/.test(t)).length,
      },
      claims: {
        return_to_you: /return to you/i.test(all), not_done: /not done/i.test(all), beyond: /beyond what you asked/i.test(all),
        confidence: /\b(high|medium|low) confidence\b|confidence:/i.test(all),
        blind_read: /blind read|parity/i.test(all), cold_read: /cold read/i.test(all), peers: /\bpeers?\b/i.test(all),
        phone: /\bphone\b|mobile|390/i.test(all), situation: /situation/i.test(all), verdict_logged: /verdict log|logged (the|his|your) (verdict|reaction)/i.test(all),
      },
      final: final.slice(-2500), next, next_is_use: nextIsUse,
    });
  }
}
// Resumed and forked sessions copy records into new files: keep one run per invocation record,
// the copy whose window reached furthest (it saw the reply).
const best = new Map();
for (const r of runs) { const k = r.uuid ?? `${r.file}:${r.at}`; const o = best.get(k); if (!o || (r.next && !o.next) || (!!r.next === !!o.next && r.tool_calls > o.tool_calls)) best.set(k, r); }
runs.length = 0; runs.push(...best.values());
runs.sort((a, b) => String(a.at).localeCompare(String(b.at)));
writeFileSync(out, JSON.stringify(runs, null, 1));
console.log(`${runs.length} runs from ${files.length} files -> ${out}`);
