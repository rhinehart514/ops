// Helpers only the use skill needs, on top of the family's lib/ops.mjs: the use block,
// reading the product repo, parsing the design verdicts log, running a CLI, and
// finding which taste is in effect (yours in $OPS_HOME/taste/, else this skill's default).
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { OPS_HOME, readLedger, project, home } from "../../../lib/ops.mjs";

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

// Verdict log entries: "## <date> · <screen> · <accept|reject|mixed|direction>", then a "> quote" line.
export function verdicts(text) {
  if (!text) return [];
  return text.split(/\n(?=## )/).filter((s) => s.startsWith("## ")).map((s) => {
    const head = s.split("\n")[0].slice(3).trim();
    const parts = head.split(" · ");
    const label = (parts.at(-1) ?? "").toLowerCase();
    const kind = /^accept/.test(label) ? "accept" : /^reject/.test(label) ? "reject" : /^mixed/.test(label) ? "mixed" : "direction";
    const quote = (s.match(/^> (.*)$/m) ?? [])[1] ?? null;
    return { heading: head, date: parts[0], kind, label, quote };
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
