#!/usr/bin/env node
// Drafter: stages finished drafts as kits plus inbox lines. Never sends anything.
// The run writes the copy and the recipient-specific finished work; this script
// enforces the rules on it before anything is staged:
//   - the target is an open play target in the latest accounts run, with >= 2 signals
//   - the account and its contact aren't on the suppression list
//   - the contact is a public business contact (a contact page, a role address, a
//     business postal address, a public thread), never a scraped personal email
//   - copy is under 100 words, leads with the proof, ends with the opt-out
//   - email and letters carry the sender's postal address (CAN-SPAM), else BLOCKED
//   - no tracking parameters in any link
//   - every proof URL passed the cold-browser check (proofcheck.mjs) today
//   - the finished-work file exists
//
// Usage: node draft.mjs <id> --copy=<file.json>
//   file: [{ key, channel, to: { label, url?, address?, role_address? }, subject?, body,
//            proof_url, finished_work: "<path to the recipient-specific file>" }]
// Writes $OPS_HOME/presence/<id>/kits/out-<date>-<slug>.md and out-inbox-<date>.md.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { args, stop, readLedger, latestRun, runFiles, PRESENCE, today } from "../../../lib/ops.mjs";

const { id, flag } = args();
if (!id || !flag("copy")) stop("usage: draft.mjs <id> --copy=<file.json>");
const L = readLedger(id);
const O = L.out;
if (!O) stop("not configured: the ledger has no out block", 0);
if (O.status === "n/a") stop(`out is n/a for ${id}`, 0);
const copy = JSON.parse(readFileSync(String(flag("copy")), "utf8"));
const acc = latestRun(id, "out", "accounts")?.data;
if (!acc) stop("not configured: no accounts run yet; run score.mjs first", 0);
const targets = new Map(acc.plays.flatMap((p) => p.targets.map((t) => [t.key, { ...t, combo: p.combo }])));
const supPath = join(PRESENCE, id, "out-suppression.json");
if (!existsSync(supPath)) stop("no out-suppression.json; run readiness.mjs first, which creates it");
const sup = JSON.parse(readFileSync(supPath, "utf8")).entries;
const pc = runFiles(id, "out", "proofcheck").filter((f) => f.date === today()).flatMap((f) => f.read().results);
const proofOk = (u) => { const r = pc.filter((x) => x.url === u); return r.length >= 2 && r.every((x) => x.pass) ? "pass" : r.length ? "fail" : "unchecked"; };
const readiness = latestRun(id, "out", "readiness")?.data;
// Role addresses are fine to stage; anything that looks like a person's mailbox is not.
const ROLE = /^(info|hello|hi|contact|office|team|sales|support|help|admin|studio|projects|work|newbusiness|new-business|inquiries|enquiries|start|biz|business|general|mail|service|customerservice|partners|press)$/i;
const isRoleAddress = (addr) => ROLE.test(String(addr).split("@")[0]);

// What each channel lets the agent do, and what a person does. Every send is a person's.
const CHANNELS = {
  email: { agent: "writes the draft; with the owner's approval puts it in the owner's mailbox drafts through the mailbox connector", person: "reads it and presses send", law: "CAN-SPAM: postal address + opt-out", postal: true },
  letter: { agent: "writes the letter and the one-page brief to print", person: "prints, signs and mails it", law: "no email law applies; still name the sender and give a way to say no", postal: true },
  visit: { agent: "writes a 30-second opener and prints the brief", person: "walks in and asks for the owner or manager", law: "no solicitation where posted", postal: false },
  "contact-form": { agent: "writes the message and the form URL", person: "pastes and submits it", law: "CAN-SPAM covers form mail too when it's commercial", postal: true },
  "github-issue": { agent: "writes the issue or PR comment text", person: "posts it from their own account", law: "the repo's CONTRIBUTING and code of conduct", postal: false },
  "github-pr": { agent: "prepares the branch and PR text, never opens it on someone else's repo", person: "opens the PR", law: "the repo's CONTRIBUTING; a real fix, not a pitch", postal: false },
  "x-reply": { agent: "writes the reply and the post URL", person: "posts it", law: "X rules on platform manipulation and spam", postal: false },
  linkedin: { agent: "writes the message and the company page URL", person: "pastes and sends it", law: "LinkedIn User Agreement 8.2: no automated messaging", postal: false },
  "hn-reply": { agent: "writes the reply", person: "posts it", law: "HN guidelines: no promotion in Who is hiring threads", postal: false },
  community: { agent: "writes the message and the thread URL", person: "posts it, with the maker disclosed", law: "the community's own rules", postal: false },
};
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const tracking = /[?&](utm_|ref=|fbclid|gclid|mc_eid|mkt_tok|_hs)/i;

const kitsDir = join(PRESENCE, id, "kits"); mkdirSync(kitsDir, { recursive: true });
const inbox = [], staged = [];
for (const c of copy) {
  const t = targets.get(c.key);
  const ch = CHANNELS[c.channel];
  const problems = [], blocked = [];
  if (!t) problems.push("not an open play target in the latest accounts run");
  if (!ch) problems.push(`unknown channel ${c.channel}`);
  if (t && t.signals.length < 2) problems.push("fewer than 2 signals");
  const s = sup.find((x) => x.key === c.key || (x.domain && c.to?.url?.includes(x.domain)) || (x.address && x.address === c.to?.role_address));
  if (s && (!s.until || s.until > today())) problems.push(`suppressed: ${s.reason}`);
  if (c.to?.role_address && !isRoleAddress(c.to.role_address)) problems.push("address looks like a person's mailbox; use a role address or the contact page");
  const body = String(c.body ?? "").trim();
  if (words(body) >= 100) problems.push(`${words(body)} words (must be under 100)`);
  const optOut = String(O.sender?.opt_out ?? "").trim();
  if (!optOut) problems.push("no opt-out line in out.sender.opt_out");
  else if (!body.trimEnd().endsWith(optOut)) problems.push("doesn't end with the opt-out line");
  const lead = body.split(/\n/).slice(0, 2).join(" ");
  if (!body.includes(c.proof_url) && !/brief|attached|enclosed/i.test(lead)) problems.push("doesn't lead with the proof");
  if ([body, c.proof_url].some((x) => tracking.test(x ?? ""))) problems.push("tracking parameters in a link");
  if (c.finished_work && !existsSync(c.finished_work)) problems.push(`finished work missing: ${c.finished_work}`);
  const proof = proofOk(c.proof_url);
  if (proof !== "pass") blocked.push(`proof URL ${proof === "unchecked" ? "not checked in a cold browser today" : "failed the cold-browser check"}`);
  if (ch?.postal && !O.sender?.postal_address) blocked.push("no sender postal address (out.sender.postal_address)");
  if (c.channel === "email" && readiness && !readiness.approvable) blocked.push(`readiness: ${(readiness.blocking ?? []).slice(0, 2).join("; ")}`);
  if (c.channel === "email" && O.channels?.email?.status !== "approved") blocked.push("the mailbox connector is not approved for live use yet");
  if (problems.length) { console.log(`  REJECTED ${c.key}: ${problems.join("; ")}`); continue; }

  const slug = `${today()}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}`;
  const play = (O.plays ?? []).find((p) => p.combo === t.combo);
  const finalBody = ch.postal ? `${body}\n\n${O.sender?.name ?? ""}\n${O.sender?.postal_address ?? "[POSTAL ADDRESS NEEDED: blocked until out.sender.postal_address is set]"}` : body;
  const kit = `# ${t.name}: ${c.channel} draft (out, ${today()})

Status: ${blocked.length ? "BLOCKED: " + blocked.join("; ") : "ready for a person to send"}. Nothing has been sent.

- Account: ${t.name} (${t.kind}), key \`${t.key}\`. An organization; no person is named or stored.
- Play: \`${play?.id ?? t.combo}\`, signal combination \`${t.combo}\`, rank ${t.rank}.
- Channel: ${c.channel}. Agent: ${ch.agent}. Person: ${ch.person}. Rule: ${ch.law}.
- To: ${c.to?.label ?? ""}${c.to?.address ? `, ${c.to.address}` : ""}${c.to?.url ? `, ${c.to.url}` : ""}${c.to?.role_address ? `, ${c.to.role_address}` : ""}
- Proof: ${c.proof_url} (cold browser, desktop and phone: ${proof})
- Finished work: ${c.finished_work ? `[${basename(c.finished_work)}](${basename(c.finished_work)})` : "none"}
- Words: ${words(body)}

## Signals (each with its receipt)

${t.signals.map((g) => `- ${g.type} (${g.scope}, ${g.source}, seen ${g.seen}, ${g.age_days} days old, weight ${g.weight}): ${g.quote}\n  Receipt: ${g.url}`).join("\n")}

## Why this account

${t.why}

## Draft
${c.subject ? `\nSubject: ${c.subject}\n` : ""}
\`\`\`
${finalBody}
\`\`\`

## After sending

- Add the date to the play's target in the ledger (\`status: sent\`, \`sent\`, \`channel\`).
- A reply of any kind goes into the replies file (see SKILL.md, Channels); "no" goes into out-suppression.json the same day.
`;
  const p = join(kitsDir, `out-${slug}.md`);
  writeFileSync(p, kit);
  staged.push({ key: t.key, name: t.name, kit: p, blocked });
  inbox.push(`- [ ] ${blocked.length ? "Unblock, then " : ""}send the ${c.channel} to ${t.name} (${t.combo}): read kits/out-${slug}.md${blocked.length ? `. Blocked by: ${blocked.join("; ")}` : ""} (${c.channel === "letter" ? 10 : c.channel === "visit" ? 20 : 3} min)`);
}
const ip = join(PRESENCE, id, `out-inbox-${today()}.md`);
writeFileSync(ip, `## Outbound (out): ${id}\n\n${inbox.join("\n") || "Nothing staged."}\n`);
for (const s of staged) console.log(`  staged ${s.name}${s.blocked.length ? ` (blocked: ${s.blocked.join("; ")})` : ""}: ${s.kit}`);
console.log(`wrote ${ip}`);
