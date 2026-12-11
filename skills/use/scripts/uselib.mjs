// Helpers only the use skill needs, on top of the family's lib/ops.mjs: the use block,
// reading the product repo, parsing the design verdicts log, running a CLI, finding which
// taste is in effect (yours in $OPS_HOME/taste/, else this skill's default), and the 2x
// close-ups the material step shoots.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { OPS_HOME, readLedger, project, home } from "../../../lib/ops.mjs";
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
    const stage = low.includes("material") ? "material" : "sketch";
    const quote = (s.match(/^> (.*)$/m) ?? [])[1] ?? null;
    return { heading: head, date: parts[0], kind, stage, label, quote };
  });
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
