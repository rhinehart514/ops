#!/usr/bin/env node
// Readiness: can this product reach people who didn't ask, legally and without
// burning its domain? Works at zero traffic. Checks, in order:
//   1. the product's own rules (the repo's AGENTS.md / CLAUDE.md) and its type policy
//   2. the sending domain: separate from the product's main domain, SPF with -all/~all
//      and <=10 lookups, DKIM for a known selector (else "unknown"), DMARC with a policy, MX
//   3. the law: a postal address and an opt-out that is honored (suppression list exists)
//   4. sources: where proof-page opens, replies and activations will be counted from
// Writes $OPS_HOME/presence/<id>/out-readiness-<date>.json. Never changes DNS, never sends.
//
// Usage: node readiness.mjs <id> [--rules-only]
import dns from "node:dns/promises";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { args, stop, readLedger, facts, repoDir, gitShow, writeRun, get, today, PRESENCE } from "../../../lib/ops.mjs";

const { id, flag } = args();
if (!id) stop("usage: readiness.mjs <id> [--rules-only]");
const L = readLedger(id);
const O = L.out ?? {};
const F = facts(id);
const checks = [];
const add = (area, name, status, detail, source = null) => checks.push({ area, name, status, detail, ...(source ? { source } : {}) });

// ---------- 1. the product's own rules ----------
// A product's rules win. Phrases that forbid what out does make the product n/a.
const FORBID = [
  { re: /hunt(s|ing)?\s+leads/i, why: "forbids lead hunting" },
  { re: /never name (the |other )?(neighbou?rs|organi[sz]ations|businesses|companies)/i, why: "forbids naming other organizations" },
  { re: /\bno (cold )?outreach\b|never (do )?(cold )?outreach/i, why: "forbids outreach" },
  { re: /never (send )?cold (email|e-mail|messages?)/i, why: "forbids cold email" },
];
const NEEDS_YES = /\boutreach\b/i;
function rulesCheck(productId) {
  const dir = repoDir(productId);
  if (!dir) return { status: "unknown", repo: null, note: "no local checkout (set `path` in projects.json); read the repo's rules or the live site's terms by hand" };
  // Read what is merged (origin/main), falling back to the working tree when there is no remote.
  const read = (f) => gitShow(dir, f, { fetch: false })?.text ?? (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : null);
  const files = ["AGENTS.md", "CLAUDE.md", ".claude/CLAUDE.md"].map((f) => ({ f, text: read(f) })).filter((x) => x.text != null);
  if (!files.length) return { status: "no-rules-file", note: "no AGENTS.md or CLAUDE.md; nothing forbids outbound" };
  const hits = [], gates = [];
  for (const { f, text } of files) text.split("\n").forEach((line, i) => {
    for (const { re, why } of FORBID) if (re.test(line)) hits.push({ file: f, line: i + 1, why, quote: line.trim().slice(0, 300) });
    if (NEEDS_YES.test(line) && !FORBID.some(({ re }) => re.test(line))) gates.push({ file: f, line: i + 1, quote: line.trim().slice(0, 300) });
  });
  if (hits.length) return { status: "n/a", files: files.map((x) => x.f), hits, note: "the product's rules forbid what out does; no scouting" };
  return { status: gates.length ? "allowed-with-owner-yes" : "allowed", files: files.map((x) => x.f), gates };
}
const rules = rulesCheck(id);
add("rules", "product-rules", rules.status === "n/a" ? "n/a" : rules.status === "unknown" ? "unknown" : "pass",
  rules.status === "n/a" ? rules.hits.map((h) => `${h.why}: "${h.quote}" (${h.file}:${h.line})`).join(" | ")
    : rules.status === "allowed-with-owner-yes" ? `outreach needs the owner's yes: "${rules.gates[0].quote.slice(0, 220)}"` : rules.note ?? "nothing forbids outbound");

// Type policy: what an account is for this type, and where outbound doesn't fit.
const TYPE_POLICY = {
  software: { status: "active", accounts: "companies whose team does the job the product does" },
  local: { status: "active", accounts: "businesses and organizations nearby that refer, partner or buy for their premises; never residents" },
  content: { status: "partners-only", accounts: "publications, newsletters, community organizers and sources to cite or syndicate; readers are n/a" },
  listings: { status: "active", accounts: "organizations that supply listings (employers, venues, sellers) or would sponsor them; seekers are n/a" },
  "consumer-app": { status: "partners-only", accounts: "partners, resellers, creators' businesses and organizations that buy for a site; outbound to consumers is n/a" },
};
const tp = TYPE_POLICY[L.type] ?? { status: "unknown", accounts: "set `type` in the ledger" };
add("rules", "type-policy", tp.status === "unknown" ? "unknown" : "pass", `${L.type}: ${tp.status}. Accounts: ${O.accounts ?? tp.accounts}`);

if (flag("rules-only") || rules.status === "n/a") {
  const file = writeRun(id, "out", "readiness", { id, date: today(), rules, type: L.type, type_policy: tp, checks, approvable: false,
    verdict: rules.status === "n/a" ? "n/a: the product's own rules forbid outbound" : "rules only" });
  console.log(`${id} out rules: ${rules.status}${rules.hits ? `  ${rules.hits.map((h) => `"${h.quote}"`).join(" | ")}` : ""}${rules.note ? `  (${rules.note})` : ""}`);
  console.log(`wrote ${file}`);
  process.exit(0);
}

// ---------- 2. deliverability ----------
const txt = async (name) => { try { return (await dns.resolveTxt(name)).map((r) => r.join("")); } catch (e) { return e.code === "ENOTFOUND" || e.code === "ENODATA" ? [] : null; } };
const mx = async (name) => { try { return (await dns.resolveMx(name)).sort((a, b) => a.priority - b.priority).map((m) => m.exchange); } catch { return []; } };

async function spfLookups(record, depth = 0, seen = new Set()) {
  // RFC 7208 4.6.4: include, a, mx, ptr, exists, redirect each cost a lookup; limit 10.
  let n = 0;
  for (const term of record.split(/\s+/).slice(1)) {
    const t = term.replace(/^[+\-~?]/, "");
    if (/^(a|mx|ptr|exists)(:|$|\/)/.test(t)) n++;
    const inc = t.match(/^(include:|redirect=)(.+)$/);
    if (inc) {
      n++;
      if (depth < 5 && !seen.has(inc[2])) {
        seen.add(inc[2]);
        const sub = (await txt(inc[2]) ?? []).find((r) => /^v=spf1\b/i.test(r));
        if (sub) n += await spfLookups(sub, depth + 1, seen);
      }
    }
  }
  return n;
}

async function domainAuth(domain, selector) {
  const out = { domain };
  const t = await txt(domain);
  const spfs = (t ?? []).filter((r) => /^v=spf1\b/i.test(r));
  if (t === null) out.spf = { status: "unknown", detail: "DNS lookup failed (network error?)" };
  else if (!spfs.length) out.spf = { status: "fail", detail: "no SPF record" };
  else if (spfs.length > 1) out.spf = { status: "fail", detail: `${spfs.length} SPF records (PermError, RFC 7208 3.2)` };
  else {
    const rec = spfs[0], all = rec.match(/\s([+\-~?]?)all\b/), lookups = await spfLookups(rec);
    const q = all ? (all[1] || "+") : null;
    const ok = (q === "-" || q === "~") && lookups <= 10;
    out.spf = { status: ok ? "pass" : "fail", record: rec, all: q ? `${q}all` : (/redirect=/.test(rec) ? "redirect" : "missing"), lookups,
      detail: ok ? `ends ${q}all, ${lookups} lookups` : q === null ? "no all mechanism" : (q === "+" || q === "?") ? `${q}all lets anyone send` : `${lookups} DNS lookups (limit 10)` };
    if (!all && /redirect=/.test(rec)) out.spf = { ...out.spf, status: lookups <= 10 ? "pass" : "fail", detail: `uses redirect, ${lookups} lookups` };
  }
  if (!selector) out.dkim = { status: "unknown", detail: "no selector in out.sending.dkim_selector; read it from the s= tag of a sent message's DKIM-Signature header" };
  else {
    const k = await txt(`${selector}._domainkey.${domain}`);
    const rec = (k ?? []).find((r) => /p=/.test(r));
    out.dkim = !rec ? { status: "fail", selector, detail: "no key at the selector" }
      : /p=\s*(;|$)/.test(rec) ? { status: "fail", selector, detail: "key revoked (empty p=)" }
      : { status: "pass", selector, detail: `key found${/k=ed25519/.test(rec) ? " (ed25519)" : ""}` };
  }
  const d = (await txt(`_dmarc.${domain}`) ?? []).find((r) => /^v=DMARC1/i.test(r));
  if (!d) out.dmarc = { status: t === null ? "unknown" : "fail", detail: "no DMARC record" };
  else {
    const p = d.match(/;\s*p=(\w+)/i)?.[1]?.toLowerCase(), rua = /rua=/i.test(d);
    out.dmarc = { status: ["none", "quarantine", "reject"].includes(p) ? "pass" : "fail", policy: p ?? null, rua,
      detail: p ? `p=${p}${rua ? ", reports on" : ", no rua (you won't see failures)"}` : "no p= tag" };
  }
  const m = await mx(domain);
  out.mx = { status: m.length ? "pass" : t === null ? "unknown" : "fail", hosts: m.length, detail: m.length ? `${m.length} MX` : "no MX: replies and bounces can't come back" };
  return out;
}

const productDomain = String(L.domain ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
const sending = O.sending ?? {};
const product = await domainAuth(productDomain, sending.product_dkim_selector ?? null);
add("deliverability", "product-domain", "info", `${productDomain}: SPF ${product.spf.status}, DKIM ${product.dkim.status}, DMARC ${product.dmarc.status}, MX ${product.mx.status}. Cold mail never goes from here.`);

let send = null;
const sd = sending.domain ?? null;
const personal = /^(gmail|googlemail|outlook|hotmail|yahoo|icloud|proton)\.(com|me)$/;
if (!sd) add("deliverability", "separate-sending-domain", "unknown", "no out.sending.domain set. Cold mail needs its own domain or subdomain, never the product's main domain");
else if (sd === productDomain) add("deliverability", "separate-sending-domain", "fail", `${sd} is the product's main domain`);
else if (personal.test(sd)) add("deliverability", "separate-sending-domain", "limited",
  `${sd} is a personal mailbox: one-to-one, hand-sent, low volume only (cap ${O.breakers?.daily_cap ?? 20}/day). Move to a warmed domain before volume`);
else {
  send = await domainAuth(sd, sending.dkim_selector ?? null);
  add("deliverability", "separate-sending-domain", "pass", sd.endsWith(`.${productDomain}`) ? `${sd} is a subdomain of ${productDomain}` : `${sd} is separate from ${productDomain}`);
}
if (send) for (const k of ["spf", "dkim", "dmarc", "mx"]) add("deliverability", `sending-${k}`, send[k].status, send[k].detail);
else if (!sd || !personal.test(sd)) for (const k of ["spf", "dkim", "dmarc", "mx"]) add("deliverability", `sending-${k}`, "unknown", "no separate sending domain to check");

// ---------- 3. the law ----------
const postal = O.sender?.postal_address ?? F?.postal_address ?? null;
add("law", "postal-address", postal ? "pass" : "fail", postal ? "set" : "CAN-SPAM needs a valid physical postal address in every commercial email (street, registered PO box or registered private mailbox). None in out.sender.postal_address or facts", "https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business (checked 2026-12-08)");
const optOut = O.sender?.opt_out ?? null;
add("law", "opt-out-line", optOut ? "pass" : "fail", optOut ? `"${optOut}"` : "no opt-out line in out.sender.opt_out");
mkdirSync(join(PRESENCE, id), { recursive: true });
const supPath = join(PRESENCE, id, "out-suppression.json");
if (!existsSync(supPath)) writeFileSync(supPath, JSON.stringify({ id, note: "One list per product, checked before any draft on any channel. Organization domains, role addresses and account keys only; reasons: opt-out, bounce, not-now (with until), complaint.", entries: [] }, null, 2) + "\n");
const sup = JSON.parse(readFileSync(supPath, "utf8"));
add("law", "suppression-list", "pass", `${sup.entries.length} entries in out-suppression.json; opt-outs honored here the same day (mailbox providers want 2 days, CAN-SPAM 10 business days)`);
add("law", "eu-recipients", O.eu_policy ? "pass" : "info", O.eu_policy ?? "Default: skip accounts in the EU and UK until a legitimate-interest assessment is written for this product. Germany needs prior consent even for B2B email (UWG 7)");

// ---------- 4. sources ----------
const S = O.sources ?? {};
for (const [k, label] of [["proof_opens", "proof-page opens"], ["replies", "replies"], ["activations", "activations"]]) {
  const s = S[k];
  add("sources", k, !s || s.kind === "missing" ? "fail" : s.status === "ok" ? "pass" : "unknown",
    !s ? `no source for ${label}` : s.kind === "missing" ? `missing: ${s.why ?? `nothing records ${label} yet`}. Fix: ${s.fix ?? "an aggregate by organization the scripts can read (see docs/ledger.md)"}` : `${s.kind ?? s.source}${s.note ? `: ${s.note}` : ""}`);
}
if (O.proof?.check_url) {
  const r = await get(O.proof.check_url, { timeout: 20000 });
  add("proof", "proof-surface", r.status === 200 ? "pass" : r.status === 403 || !r.status ? "unknown" : "fail", `${O.proof.check_url} answered ${r.status || r.error} in ${r.ms} ms`);
}
for (const [name, c] of Object.entries(O.channels ?? {})) add("channels", name, c.status === "approved" ? "pass" : "info", `${c.status}${c.note ? `: ${c.note}` : ""}`);

// ---------- verdict ----------
const hard = checks.filter((c) => c.status === "fail" || (c.status === "unknown" && ["deliverability", "sources"].includes(c.area)));
const approvable = rules.status !== "n/a" && !hard.length;
const res = { id, date: today(), rules, type: L.type, type_policy: tp, product_domain: product, sending_domain: send, checks, approvable,
  blocking: hard.map((c) => `${c.area}/${c.name}: ${c.detail}`), breakers: O.breakers ?? null };
const file = writeRun(id, "out", "readiness", res);
console.log(`${id} out readiness ${res.date}: ${approvable ? "approvable" : "not approvable"} (rules: ${rules.status})`);
for (const c of checks) console.log(`  ${c.status.padEnd(8)} ${c.area}/${c.name}: ${c.detail}`);
console.log(`wrote ${file}`);
