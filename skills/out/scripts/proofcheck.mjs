#!/usr/bin/env node
// Cold-browser check of proof URLs: the family's browser of its own (lib/browser.mjs,
// a throwaway profile, never the owner's windows), on desktop (1440x900) and an emulated
// phone. A proof passes only when it answers 200, shows its content without a sign-in
// wall, and logs no JavaScript errors.
//
// Usage: node proofcheck.mjs <id> <url> [<url> ...]   (or --from=<accounts run file> to check every target's proof_url)
// Writes $OPS_HOME/presence/<id>/out-proofcheck-<date>.json.
import { readFileSync } from "node:fs";
import { args, stop, writeRun, get, today, readJSON } from "../../../lib/ops.mjs";
import { openBrowser, PAGE_STATE } from "../../../lib/browser.mjs";

const { id, flag, positional } = args();
const urls = positional.slice(1);
if (flag("from")) for (const p of readJSON(String(flag("from"))).plays ?? []) for (const t of p.targets ?? [p]) if (t.proof_url) urls.push(t.proof_url);
if (!id || !urls.length) stop("usage: proofcheck.mjs <id> <url> [...] | --from=<file>");

const NOISE = /favicon|google-analytics|googletagmanager|posthog|gtag|plausible|segment/i;
const WALL = /you need to sign in|please (log|sign) in to continue|requires an account|sign in to (view|see|continue)/i;
const results = [];
for (const device of ["desktop", "phone"]) {
  let b = null;
  try { b = await openBrowser({ device }); }
  catch (e) { for (const url of urls) results.push({ url, device, pass: false, why: `browser did not start: ${String(e.message ?? e).slice(0, 160)}` }); continue; }
  try {
    for (const url of urls) {
      const head = await get(url, { timeout: 20000 });
      if (!head.status) { results.push({ url, device, status: head.error, pass: false, why: `network error: ${head.error}` }); continue; }
      const nav = await b.goto(url, { settleMs: 2000 });
      const s = nav.ok ? (await b.eval(PAGE_STATE)) ?? {} : {};
      const errors = (s.errors ?? []).filter((e) => e.kind !== "resource" && !NOISE.test(e.text));
      const words = String(s.body_text ?? "").split(/\s+/).filter(Boolean).length;
      const wall = WALL.test(s.body_text ?? "") || /\/(sign-?in|log-?in)(\/|\?|$)/i.test(s.url ?? "");
      const pass = head.status === 200 && nav.ok && !wall && !errors.length && words > 80;
      results.push({ url, device, status: head.status, final_url: s.url ?? head.url, ttfb_ms: head.ms, sign_in_wall: wall, js_errors: errors.slice(0, 5), words, pass,
        why: pass ? "loads cold with content, no wall, no JS errors" : [head.status !== 200 && `status ${head.status}`, !nav.ok && nav.error, wall && "sign-in wall", errors.length && `${errors.length} JS errors`, words <= 80 && "almost no content"].filter(Boolean).join("; ") });
    }
  } finally { b.stop(); }
}
const file = writeRun(id, "out", "proofcheck", { id, date: today(), results, all_pass: results.every((r) => r.pass) });
for (const r of results) console.log(`  ${r.pass ? "pass" : "FAIL"} ${r.device.padEnd(7)} ${r.url}  ${r.why}`);
console.log(`wrote ${file}`);
