#!/usr/bin/env node
// Readiness: is the product built to bring existing users and their agents back?
// Works at zero traffic, from outside the product:
//   1. re-entry surfaces render in a cold browser (public ones), or need a test login
//   2. each return loop (work while away, delta trigger, agent wake) shows it fired,
//      from the log or job record that proves it, with a dated receipt
//   3. agent wake surface: what the live MCP server offers an agent that comes back
//   4. lifecycle email, if used: SPF, DKIM (or unknown), DMARC, one-click unsubscribe
// Lists mechanical fixes (broken re-entry links, missing unsubscribe headers, dead
// scheduled calls) apart from everything that needs a person. Writes
// $OPS_HOME/presence/<id>/ret-readiness-<date>.json. Never signs in as anyone, never sends.
//
// Usage: node readiness.mjs <id> [--no-browser] [--only=surfaces,loops,agent,email]
import dns from "node:dns/promises";
import { existsSync, readFileSync } from "node:fs";
import { args, stop, readLedger, originOf, abs, writeRun, get, quote, scrub, today, home, DAY, configFile, marked, marker, runId, runFiles, readJSON } from "../../../lib/ops.mjs";
import { context, measure, countLogFile } from "../../../lib/sources.mjs";
import { coldRender, looksLikeLoginWall } from "./retlib.mjs";

const { id, flag, list } = args();
if (!id) stop("usage: readiness.mjs <id> [--no-browser] [--only=surfaces,loops,agent,email]");
const L = readLedger(id);
const R = L.ret;
if (!R) stop("not configured: the ledger has no ret block; create it first (see the ret skill)", 0);
const only = list("only");
const want = (k) => !only || only.has(k);
const now = Date.now();
const origin = originOf(L);
const res = { id, date: today(), origin, type: L.type, surfaces: [], loops: [], agent: null, email: null, mechanical: [], needs_owner: [] };

// A test account the owner made for this check, never the owner's own session:
// $OPS_HOME/presence/<id>/config/test-login.json = { "storage_state": "<path>", "made_by": "owner", "date": "YYYY-MM-DD" }
const loginFile = configFile(id, "test-login.json");
const login = loginFile ? readJSON(loginFile) : null;
const statePath = home(login?.storage_state);
const storageState = statePath && existsSync(statePath) ? readJSON(statePath) : null;

// ---------- 1. re-entry surfaces ----------
const run = runId("ret");
const surfaces = want("surfaces") ? R.surfaces ?? [] : [];
if (surfaces.length) {
  // Preflight: one request to the origin, so a dead network reads as one line, not a list of "broken".
  const pre = await get(origin, { timeout: 15000 });
  if (!pre.status) { res.surfaces.push({ id: "*", status: "unknown", note: `network error: ${origin} did not answer (${pre.error}); nothing was loaded` }); surfaces.length = 0; }
  else await marker(origin, run, "start");
}
for (const s of surfaces) {
  const row = { id: s.id, kind: s.kind, url: s.url ? scrub(s.url) : s.shape ?? null };
  if (s.kind === "signed-in" && !storageState) { res.surfaces.push({ ...row, status: "needs test login", note: "no owner-made test account in config/test-login.json; checked nothing behind sign-in" }); continue; }
  if (!s.url) { res.surfaces.push({ ...row, status: "unknown", note: s.note ?? "no public URL to load" }); continue; }
  // Marked so counts never read our own loads as people coming back.
  const url = marked(abs(L, s.url));
  const h = await get(url);
  if (h.status === 403 || h.status === 429) { res.surfaces.push({ ...row, status: "unknown", http: h.status, note: `${h.status} from a bot-blocking edge; not dead` }); continue; }
  const okStatus = new RegExp(s.ok_status ?? "^2\\d\\d$");
  if (!h.status || !okStatus.test(String(h.status))) {
    res.surfaces.push({ ...row, status: "broken", http: h.status || h.error });
    if (s.kind !== "signed-in") res.mechanical.push({ kind: "broken-reentry-link", surface: s.id, url: scrub(url), http: h.status || h.error });
    continue;
  }
  if (flag("no-browser")) { res.surfaces.push({ ...row, status: "unverified", http: h.status, note: "--no-browser: it answered, but nothing was rendered, so this proves it exists, not what it shows" }); continue; }
  const r = await coldRender(url, { storageState: s.kind === "signed-in" ? storageState : null, waitS: s.wait_s ?? 3 });
  if (!r.ok) { res.surfaces.push({ ...row, status: "unknown", http: h.status, note: `browser: ${r.error}` }); continue; }
  const expect = s.expect ? new RegExp(s.expect, "i") : null;
  const hit = expect ? expect.exec(r.text) : null;
  const wall = looksLikeLoginWall(r.finalUrl, r.text) && !hit;
  const status = wall ? (s.kind === "signed-in" ? "login wall with test account" : "login wall") : expect ? (hit ? "pass" : "fail") : "rendered";
  const at = hit ? Math.max(0, hit.index - 60) : 0;
  res.surfaces.push({ ...row, status, http: h.status, final_url: scrub(r.finalUrl), title: r.title, quote: scrub(quote(r.text.slice(at, at + 220))), page_errors: r.errors.length || undefined, seen: today(), expect: s.expect ?? null });
  if (status === "fail" && s.kind !== "signed-in") res.needs_owner.push(`surface ${s.id}: rendered but "${s.expect}" not found`);
}
if (surfaces.length) await marker(origin, run, "end");

// ---------- 2. return loops: did each one fire, and did anything reach a person? ----------
const ctx = context(L, R);
for (const lp of want("loops") ? R.loops ?? [] : []) {
  const row = { id: lp.id, shift: lp.shift, channel: lp.channel, claimed: lp.status };
  const p = lp.probe ?? { kind: "none" };
  const days = p.days ?? 7;
  const w = { from: now - days * DAY, to: now };
  try {
    if (p.kind === "requests") {
      // Any request-log source (gcloud-logging or access-log) from the ledger's sources.
      const c = await measure(ctx, { id: lp.id, source: p.source ?? "requests", needle: p.needle, path: p.path, method: p.method, status: p.status }, w, { excludeSelf: true });
      if (!c || c.count == null) { res.loops.push({ ...row, status: "unknown", evidence: { note: c?.note ?? ctx.missing.at(-1)?.why ?? "no request-log source" } }); continue; }
      const status = c.days_with_hits > 0 ? (c.errors ? "fired, with failures" : "fired") : c.errors ? "failing" : "silent";
      res.loops.push({ ...row, status, evidence: { source: p.source ?? "requests", window_days: days, ...c } });
      // A scheduled call or webhook that only fails is dead plumbing (the owner's fix when it touches a secret).
      if (status === "failing" || (status === "silent" && lp.channel === "webhook")) res.mechanical.push({ kind: "dead-scheduled-call", loop: lp.id, note: `${c.errors} failed and 0 successful calls in ${days} days${p.secret ? `; the fix touches ${p.secret}, so it is the owner's` : ""}` });
    } else if (p.kind === "log-file") {
      const c = countLogFile(ctx, p, w);
      const delivered = p.delivered_key ? c.totals[p.delivered_key] ?? 0 : null;
      const status = !c.files ? "silent" : delivered === 0 ? "dark" : "fired";
      res.loops.push({ ...row, status, evidence: { source: "job logs", window_days: days, ...c } });
      if (status === "dark") res.needs_owner.push(`loop ${lp.id}: ran on ${c.files} days and reached nobody (${Object.entries(c.flags).map(([k, v]) => `${k} on ${v} days`).join(", ") || "0 delivered"})`);
    } else if (p.kind === "feed") {
      const r = await get(abs(L, p.url));
      const dates = [...String(r.body ?? "").matchAll(/<(?:pubDate|updated|published)>([^<]+)</g), ...String(r.body ?? "").matchAll(/^DTSTAMP:(\d{8}T\d{6}Z)/gm)]
        .map((m) => Date.parse(m[1].replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, "$1-$2-$3T$4:$5:$6Z"))).filter(Boolean);
      const newest = dates.length ? Math.max(...dates) : null;
      res.loops.push({ ...row, status: !r.status ? "unknown" : r.status === 200 && newest && newest > w.from ? "fired" : r.status === 403 ? "unknown" : "silent",
        evidence: { url: p.url, http: r.status || r.error, newest_item: newest ? new Date(newest).toISOString() : null } });
    } else if (p.kind === "switch") {
      res.loops.push({ ...row, status: "off", evidence: { note: p.note } });
      res.needs_owner.push(`loop ${lp.id}: built but switched off (${p.note})`);
    } else {
      res.loops.push({ ...row, status: lp.status === "missing" ? "missing" : "unknown", evidence: { note: p.note ?? lp.note ?? "no outside proof it fires; add a probe" } });
    }
  } catch (e) {
    res.loops.push({ ...row, status: "unknown", evidence: { error: String(e.stderr || e.message).split("\n")[0].slice(0, 200) } });
  }
}

// ---------- 3. agent wake surface (aao owns the tools; ret records what a returning agent finds) ----------
if (want("agent")) {
  const eps = L.agent?.endpoints ?? [];
  const wakeRe = new RegExp(R.agent?.wake_tool_pattern ?? "(^|[._])(wait|watch(es)?|changes|since|subscribe|inbox|poll)($|[._])", "i");
  const h = { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" };
  const parse = (b) => { try { return JSON.parse(b); } catch { const d = /data:\s*(\{.*\})/.exec(b ?? ""); try { return d ? JSON.parse(d[1]) : null; } catch { return null; } } };
  const initBody = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ops-check", version: "1.0" } } });
  res.agent = { endpoints: [] };
  for (const ep of eps) {
    const url = abs(L, ep.url);
    const init = await get(url, { method: "POST", headers: h, body: initBody });
    const ij = parse(init.body);
    const sid = init.headers?.["mcp-session-id"];
    const lst = await get(url, { method: "POST", headers: { ...h, ...(sid ? { "mcp-session-id": sid } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) });
    const tools = (parse(lst.body)?.result?.tools ?? []).map((t) => t.name);
    const caps = ij?.result?.capabilities ?? null;
    res.agent.endpoints.push({ name: ep.name, url, http: init.status || init.error, protocol: ij?.result?.protocolVersion ?? null,
      resources_subscribe: !!caps?.resources?.subscribe, list_changed: !!(caps?.tools?.listChanged || caps?.resources?.listChanged),
      extensions: caps?.extensions ? Object.keys(caps.extensions) : [], tools: tools.length, wake_tools: tools.filter((t) => wakeRe.test(t)), seen: today() });
  }
  // A private agent endpoint (signed-in agents) can only be listed with an owner-made test token.
  for (const pe of R.agent?.private_endpoints ?? []) {
    const r = await get(abs(L, pe.url), { method: "POST", headers: h, body: initBody });
    res.agent.endpoints.push({ name: pe.name, url: pe.url, http: r.status || r.error, status: [401, 403].includes(r.status) ? "needs test login" : r.status === 200 ? "open" : "unknown", wake_tools: pe.wake_tools_from_code ?? [], note: pe.note ?? null, seen: today() });
  }
  if (!eps.length) res.agent.note = "no agent endpoints in the ledger (aao's agent.endpoints); an agent can only come back through email, a feed or a webhook";
}

// ---------- 4. lifecycle email ----------
const txt = async (n) => { try { return (await dns.resolveTxt(n)).map((r) => r.join("")); } catch (e) { return ["ENOTFOUND", "ENODATA"].includes(e.code) ? [] : null; } };
if (want("email")) {
  const E = R.email ?? {};
  if (!E.used) res.email = { status: "n/a", note: E.note ?? "the product sends no lifecycle or alert email" };
  else {
    const domain = E.sending_domain ?? String(L.domain).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    // Reuse out's DNS checks when out checked the same domain in the last 7 days.
    let reused = null;
    for (const f of runFiles(id, "out", "readiness").reverse()) {
      const d = f.read();
      const pd = d.product_domain?.domain === domain ? d.product_domain : d.sending_domain?.domain === domain ? d.sending_domain : null;
      if (pd && now - Date.parse(d.date) < 7 * DAY && !(pd.dkim?.status === "unknown" && E.dkim_selector)) { reused = { from: f.file, ...pd }; break; }
    }
    let auth = reused;
    if (!auth) {
      const t = await txt(domain);
      if (t === null) auth = { domain, status: "unknown", detail: "DNS lookup failed (network?)" };
      else {
        const spf = t.find((r) => /^v=spf1\b/i.test(r));
        const dm = (await txt(`_dmarc.${domain}`) ?? []).find((r) => /^v=DMARC1/i.test(r));
        const sel = E.dkim_selector ?? null;
        const dk = sel ? (await txt(`${sel}._domainkey.${domain}`) ?? []).find((r) => /p=/.test(r)) : null;
        let mx = []; try { mx = await dns.resolveMx(domain); } catch {}
        auth = { domain,
          spf: spf ? { status: /[~-]all\b/.test(spf) || /redirect=/.test(spf) ? "pass" : "fail", record: scrub(spf) } : { status: "fail", detail: "no SPF record" },
          dkim: !sel ? { status: "unknown", detail: "no selector in ret.email.dkim_selector; read s= from a sent message's DKIM-Signature" } : dk && !/p=\s*(;|$)/.test(dk) ? { status: "pass", selector: sel } : { status: "fail", selector: sel },
          dmarc: dm ? { status: /;\s*p=(none|quarantine|reject)/i.test(dm) ? "pass" : "fail", record: scrub(dm), reports: /rua=/i.test(dm) } : { status: "fail", detail: "no DMARC record" },
          mx: { status: mx.length ? "pass" : "fail", hosts: mx.length } };
      }
    }
    // One-click unsubscribe (RFC 8058) is checked on a real message the owner saved, never by sending one.
    let unsub = { status: "unknown", detail: "no sample message: save one received alert as .eml and set ret.email.sample_eml" };
    const eml = home(E.sample_eml);
    if (eml && existsSync(eml)) {
      const head = readFileSync(eml, "utf8").split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, " ");
      const lu = /^List-Unsubscribe:\s*(.+)$/im.exec(head)?.[1] ?? null;
      const lup = /^List-Unsubscribe-Post:\s*(.+)$/im.exec(head)?.[1] ?? null;
      const dkimH = /^DKIM-Signature:.*\bh=([^;]+)/im.exec(head)?.[1]?.toLowerCase() ?? "";
      const ok = lu && /<https:\/\//i.test(lu) && /List-Unsubscribe=One-Click/i.test(lup ?? "");
      unsub = { status: ok ? "pass" : "fail", list_unsubscribe: !!lu, one_click_post: !!lup, https: /<https:/i.test(lu ?? ""), signed: /list-unsubscribe/.test(dkimH) };
      if (!ok) res.mechanical.push({ kind: "missing-unsubscribe-headers", note: "List-Unsubscribe with an https URI plus List-Unsubscribe-Post: List-Unsubscribe=One-Click (RFC 8058)" });
    } else if (E.code_says) unsub.code_says = E.code_says;
    auth = JSON.parse(scrub(JSON.stringify(auth))); // DNS records can name a person's mailbox (DMARC rua)
    res.email = { status: auth.status === "unknown" ? "unknown" : [auth.spf?.status, auth.dmarc?.status].includes("fail") || unsub.status === "fail" ? "fail" : [auth.dkim?.status, unsub.status].includes("unknown") ? "partly unknown" : "pass",
      auth, reused_from_out: reused?.from ?? null, one_click_unsubscribe: unsub, preferences: E.preferences ?? "unknown" };
  }
}

res.missing = ctx.missing;
const file = writeRun(id, "ret", "readiness", res);
console.log(`${id} ret readiness ${res.date}  ${res.origin}`);
for (const s of res.surfaces) console.log(`  surface ${String(s.id).padEnd(22)} ${s.status}${s.http ? ` (${s.http})` : ""}${s.quote ? `  "${s.quote.slice(0, 90)}"` : ""}${s.note ? `  ${s.note}` : ""}`);
for (const l of res.loops) console.log(`  loop    ${String(l.id ?? "?").padEnd(22)} ${l.status}  ${JSON.stringify(l.evidence).slice(0, 160)}`);
for (const e of res.agent?.endpoints ?? []) console.log(`  agent   ${String(e.name ?? "?").padEnd(22)} ${e.status ? `${e.status} (${e.http}); wake tools per code: ${e.wake_tools.join(", ") || "none"}` : `http ${e.http}, ${e.tools} tools, wake tools: ${e.wake_tools.join(", ") || "none"}; resources.subscribe ${e.resources_subscribe}; protocol ${e.protocol}`}`);
if (res.agent?.note) console.log(`  agent   ${res.agent.note}`);
if (res.email) console.log(`  email   ${res.email.status}${res.email.auth ? `  SPF ${res.email.auth.spf?.status ?? "?"}, DKIM ${res.email.auth.dkim?.status ?? "?"}, DMARC ${res.email.auth.dmarc?.status ?? "?"}, one-click ${res.email.one_click_unsubscribe?.status}` : ` ${res.email.note}`}`);
for (const m of res.mechanical) console.log(`  mechanical: ${m.kind} ${m.surface ?? m.loop ?? ""} ${m.note ?? m.http ?? ""}`);
for (const n of res.needs_owner) console.log(`  owner: ${n}`);
for (const m of res.missing) console.log(`  not measured: ${m.source}: ${m.why}. Fix: ${m.fix}`);
console.log(`wrote ${file}`);
