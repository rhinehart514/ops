// Helpers only the use skill needs, on top of the family's lib/ops.mjs: the use block,
// reading the product repo, parsing the design verdicts log, running a CLI, finding which
// taste is in effect (yours in $OPS_HOME/taste/, else this skill's default), and the 2x
// close-ups the material step shoots.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { OPS_HOME, readLedger, project, home, runFiles, DAY } from "../../../lib/ops.mjs";
import { DEVICES } from "../../../lib/browser.mjs";

export const SKILL_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
export const TASTE_DIR = process.env.OPS_TASTE ? home(process.env.OPS_TASTE) : join(OPS_HOME, "taste");
export const VERDICTS_DEFAULT = "design/verdicts/log.md";

export const useBlock = (id) => readLedger(id).use ?? {};

// The product repo: use.repo, with its path falling back to projects.json.
export function repoOf(id, U) {
  const r = { ...(U.repo ?? {}) };
  if (!r.path) r.path = project(id)?.path ?? null;
  r.verdicts = r.verdicts ?? VERDICTS_DEFAULT;
  return r;
}

// Read a file from the product repo: from a git ref when the checkout is shared, else from disk.
export function repoRead(repo, path) {
  const dir = home(repo.path);
  if (!dir || !existsSync(dir)) return null;
  if (repo.ref) {
    try { return execFileSync("git", ["show", `${repo.ref}:${path}`], { cwd: dir, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); }
    catch { return null; }
  }
  const p = join(dir, path);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}

// Verdict log entries: "## <date> · <screen> · <accept|reject|mixed|direction>[ · sketch|material]",
// then a "> quote" line. No stage means sketch: a reaction to a direction, not a built screen.
export function verdicts(text) {
  if (!text) return [];
  return text.split(/\n(?=## )/).filter((s) => s.startsWith("## ")).map((s) => {
    const head = s.split("\n")[0].slice(3).trim();
    const parts = head.split(" · ");
    const low = parts.slice(1).map((p) => p.trim().toLowerCase());
    const label = low.find((p) => /^(accept|reject|mixed|direction)/.test(p)) ?? (low.at(-1) ?? "");
    const kind = /^accept/.test(label) ? "accept" : /^reject/.test(label) ? "reject" : /^mixed/.test(label) ? "mixed" : "direction";
    // "· material" or "· direction (material)" both mark a built screen; the screen's own words (parts[1]) never do.
    const stage = low.slice(1).some((p) => p === "material" || /\(material\)/.test(p)) ? "material" : "sketch";
    const quote = (s.match(/^> (.*)$/m) ?? [])[1] ?? null;
    return { heading: head, date: parts[0], kind, stage, label, quote };
  });
}

// One status vocabulary for every script: pass | fail | incomplete | n/a.
// Missing input, evidence or configuration is "incomplete", never "pass".
export const STATUS = ["pass", "fail", "incomplete", "n/a"];
// Overall from parts: fail if any fail; incomplete if any incomplete; n/a if all n/a; else pass.
export function overall(statuses) {
  const s = statuses.filter(Boolean);
  if (s.includes("fail")) return "fail";
  if (s.includes("incomplete") || !s.length) return "incomplete";
  if (s.every((x) => x === "n/a")) return "n/a";
  return "pass";
}

// A verdict heading, normalised for exact matching: no leading "## ", trimmed, spaces collapsed,
// and every separator dot (· • ・ ⋅ ∙ and a spaced " - " or " | ") written as " · ".
export function normHeading(h) {
  return String(h ?? "").replace(/^\s*#+\s*/, "").replace(/\s*[\u00b7\u2022\u30fb\u22c5\u2219]\s*/g, " · ").replace(/\s+(?:-|\|)\s+/g, " · ")
    .replace(/\s+/g, " ").trim().toLowerCase();
}
// The log entry with exactly this heading (after normalising), or null.
export function findVerdict(log, heading) {
  if (!heading) return null;
  const n = normHeading(heading);
  return log.find((v) => normHeading(v.heading) === n) ?? null;
}

// The verdict log's text: from repo.ref, else (an uncommitted log in a shared checkout) from disk, read-only.
export function verdictLogText(repo, id = null) {
  const log = repo.path ? (repoRead(repo, repo.verdicts) ?? (repo.ref ? repoRead({ ...repo, ref: null }, repo.verdicts) : null)) : null;
  return withPending(id, log);
}

// Verdicts given while the repo checkout was shared wait in presence/<id>/use-verdicts-pending.md
// (references/verdicts.md). They are the owner's own words, so they count as precedent now;
// they're put ahead of the log because they're newer.
export function pendingVerdictsText(id) {
  if (!id) return null;
  const p = join(OPS_HOME, "presence", id, "use-verdicts-pending.md");
  if (!existsSync(p)) return null;
  const t = readFileSync(p, "utf8");
  const i = t.indexOf("\n## ");
  return i >= 0 ? t.slice(i + 1) : (t.startsWith("## ") ? t : null);
}
export function withPending(id, logText) {
  const pend = pendingVerdictsText(id);
  if (!pend) return logText;
  return logText ? `${pend.trim()}\n\n${logText}` : pend;
}

// A blind run's own status: the new `status` when present, else the old boolean `pass`.
export const blindStatus = (r) => r?.status ?? (r?.pass === true ? "pass" : r?.pass === false ? "fail" : "incomplete");
// Which ledger screen a free-text screen id (a blind or cold run's --screen) belongs to: exact id, else the
// longest core screen id it starts with ("home-after-2" -> home). Null when none.
export function ledgerScreen(U, screenId) {
  const cs = U.core_screens ?? [];
  if (!screenId) return null;
  return cs.find((s) => s.id === screenId) ?? cs.filter((s) => String(screenId).startsWith(`${s.id}-`)).sort((a, b) => b.id.length - a.id.length)[0] ?? null;
}
// Does a verdict heading's screen words name this ledger screen (its id or its path)?
export function headingNamesScreen(v, screen) {
  const words = String(v.heading.split(" · ")[1] ?? "").toLowerCase().replace(/[-_]/g, " ");
  const id = screen.id.toLowerCase().replace(/[-_]/g, " ");
  const path = String(screen.path ?? "").split("?")[0].toLowerCase();
  const re = (t) => new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
  return re(id).test(words) || (path.length > 1 && !path.includes("<") && re(path).test(words));
}

// Is the blind gate calibrated? It has earned trust only if screens the owner accepted as built
// (verdict stage material) also passed a blind run near that date. Rule:
//   uncalibrated  under 20% of 5 or more blind runs pass, or an accepted screen's nearby run failed
//   calibrated    at least 2 accepted screens have a nearby run, and every one passed
//   unknown       anything else
// Uncalibrated or unknown: a blind result is low confidence and goes to the owner with the result.
export function blindCalibration(id, U, log, { windowDays = 3 } = {}) {
  const runs = runFiles(id, "use", "blind").map((f) => { let d = null; try { d = f.read(); } catch {} return { file: f.file, date: f.date, screen: d?.screen ?? null, status: blindStatus(d) }; });
  const passing = runs.filter((r) => r.status === "pass").length;
  const share = runs.length ? Math.round((passing / runs.length) * 100) : null;
  // Accepted built screens: shown entries whose heading is a material accept, plus material accepts
  // in the log whose screen words name a ledger screen.
  const acc = [];
  for (const s of U.shown ?? []) { const v = findVerdict(log, s.verdict_heading); if (v?.kind === "accept" && v.stage === "material" && s.screen) acc.push({ screen: s.screen, heading: v.heading, date: v.date }); }
  for (const v of log.filter((x) => x.kind === "accept" && x.stage === "material")) {
    if (acc.some((a) => a.heading === v.heading)) continue;
    const sc = (U.core_screens ?? []).filter((s) => headingNamesScreen(v, s));
    if (sc.length === 1) acc.push({ screen: sc[0].id, heading: v.heading, date: v.date });
  }
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
  const accepted = acc.map((a) => {
    const near = runs.filter((r) => r.screen && (r.screen === a.screen || r.screen.startsWith(`${a.screen}-`)) && !Number.isNaN(Date.parse(a.date)) && days(r.date, a.date) <= windowDays)
      .sort((x, y) => days(x.date, a.date) - days(y.date, a.date) || y.date.localeCompare(x.date));
    return { ...a, blind_run: near[0]?.file ?? null, blind_status: near[0]?.status ?? null, passed: near[0] ? near[0].status === "pass" : null };
  });
  const withRun = accepted.filter((a) => a.blind_run);
  let gate = "unknown";
  if ((runs.length >= 5 && share < 20) || withRun.some((a) => !a.passed)) gate = "uncalibrated";
  else if (withRun.length >= 2 && withRun.every((a) => a.passed)) gate = "calibrated";
  const meaning = gate === "calibrated"
    ? "The gate passed screens the owner later accepted as built: a blind result carries medium confidence."
    : `The gate is ${gate}: a blind result is low confidence. Show it to the owner with the result; don't treat it as a pass or a block.`;
  return { blind_runs: runs.length, passing, share_passing: share, window_days: windowDays, accepted_screens: accepted, accepted_with_blind_run: withRun.length, gate, meaning,
    rule: "calibrated: 2+ material-accepted screens with a blind run within the window, all passed. uncalibrated: under 20% of 5+ runs pass, or an accepted screen's run failed. Else unknown." };
}

export function run(cmd, argv, { cwd, input = "", timeout = 300000, env = process.env } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, argv, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    p.on("error", (e) => { err += String(e.message); });
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    const timer = setTimeout(() => p.kill("SIGKILL"), timeout);
    p.on("close", (code) => { clearTimeout(timer); resolve({ code, out, err, ms: Date.now() - t0 }); });
    p.stdin.end(input);
  });
}

// The taste in effect, file by file: your own model overrides this skill's default.
export function tasteInEffect() {
  return ["taste.md", "voice.md"].map((f) => {
    const own = join(TASTE_DIR, f);
    return existsSync(own) ? { file: f, source: "own", path: own } : { file: f, source: "default", path: join(SKILL_DIR, "references", f) };
  });
}

// Your private prediction log, one line per prediction:
// date | product | id | predicted=accept|reject | conf=high|medium|low | rests_on=… | shown=… | outcome=accept|reject|mixed|none
// Free text after the fields (the owner's words) stays in the file and is never copied out.
export function predictionLog(productId) {
  const p = join(TASTE_DIR, "predictions.log");
  if (!existsSync(p)) return { path: p, exists: false, lines: [] };
  const lines = readFileSync(p, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const f = l.split(" | ").map((x) => x.trim());
    const kv = Object.fromEntries(f.slice(3).map((x) => x.match(/^([a-z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
    return { date: f[0], product: f[1], id: f[2], predicted: kv.predicted ?? null, conf: kv.conf ?? null, outcome: kv.outcome ?? null };
  });
  return { path: p, exists: true, lines: lines.filter((x) => !productId || x.product === productId) };
}

// ---------- close-ups for the material step (system Chrome only) ----------
// Hide what isn't the product before any shot: cookie and consent banners (never clicked, since
// accepting would set a cookie on a real product) and dev-only overlays a reader counts as tells.
export const PREPARE = `() => {
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el), t = el.innerText || "";
    if ((cs.position === "fixed" || cs.position === "sticky") && /cookie|consent|privacy choices/i.test(t) && t.length < 600) el.style.setProperty("display", "none", "important");
  }
  const st = document.createElement("style");
  st.textContent = "nextjs-portal,vite-error-overlay,vercel-live-feedback,#__vercel_toolbar{display:none!important}";
  document.head.appendChild(st);
  return true;
}`;

// Render at `scale` device pixels per CSS pixel so a crop holds up at 2x. Chrome engine only.
export async function hiDpi(b, device, scale = 2) {
  if (b.engine !== "chrome") return false;
  const d = DEVICES[device];
  await b.send("Emulation.setDeviceMetricsOverride", { width: d.width, height: d.height, deviceScaleFactor: Math.max(scale, d.scale), mobile: d.mobile });
  return true;
}

// A PNG of one region, in document CSS pixels. Chrome engine only; returns false elsewhere.
export async function shootClip(b, file, clip) {
  if (b.engine !== "chrome") return false;
  const r = await b.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 }, captureBeyondViewport: false });
  if (!r.result?.data) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(r.result.data, "base64"));
  return true;
}

// Value flags take `--name=value`. A bare `--url /projects` would read as `true` plus a stray id
// and fail quietly, so say so and stop.
export function requireValues(flag, names) {
  for (const n of names) if (flag(n) === true) {
    console.error(`--${n} needs a value: write --${n}=<value>, with "=" and no space`);
    process.exit(1);
  }
}
