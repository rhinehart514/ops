#!/usr/bin/env node
// Copy check: flags AI copywriting tells (sentence structures, word choices, tone habits)
// and optionally runs the out-loud coffee test through `claude` CLI in an isolated folder.
//
// Usage: node copycheck.mjs --url=<url> [--coffee] [--json]
//        node copycheck.mjs --file=<path> [--coffee] [--json]
//        node copycheck.mjs --text="<copy>" [--coffee] [--json]
//        node copycheck.mjs <id> [--screen=<id>] [--coffee] [--json]
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { args, stop, writeRun, today, home, marked } from "../../../lib/ops.mjs";
import { openBrowser } from "../../../lib/browser.mjs";
import { useBlock, run, requireValues } from "./uselib.mjs";

const { id, flag } = args();
requireValues(flag, ["url", "screen", "file", "text"]);
const urlArg = flag("url");
const fileArg = flag("file");
const textArg = flag("text");
const screenArg = flag("screen");
const withCoffee = !!flag("coffee");
const asJson = !!flag("json");

if (!id && !urlArg && !fileArg && !textArg) {
  stop("usage: copycheck.mjs (<id> [--screen=<id>] | --url=<url> | --file=<path> | --text=<copy>) [--coffee] [--json]");
}

const RULES = [
  // Sentence structures
  { group: "structure", id: "not-x-y", label: '"Not X. Y." or "Stop X. Start Y." pivot',
    re: /(?:^|[.?!]\s+)(?:(?:it'?s|this is|we'?re|you'?re)\s+)?not\s+(?:just\s+)?[^.?!]{2,55}[.?!]\s+(?:it'?s|that'?s|they'?re|we'?re)\s+[^.?!]{2,60}[.?!]|\bstop\s+[a-z]+ing\b[^.?!]{1,65}(?:[.;]\s*|\s+and\s+)\bstart\s+[a-z]+ing\b[^.?!]{1,65}[.?!]?/gi },
  { group: "structure", id: "staccato-fragments", label: "Staccato fragments stacked for punchiness",
    re: /(?:^|[.!?\n]\s*)(?:[A-Z][A-Za-z0-9'’,-]*(?:\s+[A-Za-z0-9'’,-]+){1,5}\.\s+){2,}[A-Z][A-Za-z0-9'’,-]*(?:\s+[A-Za-z0-9'’,-]+){1,5}\./g },
  { group: "structure", id: "rule-of-three", label: "Rule of Three parallel clauses",
    re: /\b[A-Za-z0-9'’-]+(?:\s+(?!\d{4}\b)[A-Za-z0-9'’-]+){0,3},\s+(?!\d{4}\b)[A-Za-z0-9'’-]+(?:\s+[A-Za-z0-9'’-]+){0,3},\s+and\s+(?:built for\s+)?[A-Za-z0-9'’-]+(?:\s+[A-Za-z0-9'’-]+){0,4}\b/gi },
  { group: "structure", id: "rhetorical-qa", label: "Rhetorical question + one-line answer",
    re: /(?:^|[.!?\n]\s*)(?:The result|Sound familiar|The catch|Why|How|The secret|What changed)\?\s+[A-Z0-9][^?!.\n]{2,70}[.!]/gi },
  { group: "structure", id: "so-you-can", label: '"So you can..." generic benefit tail',
    re: /\bso you can\s+(?:focus|spend|get back|do|build|ship|grow|scale|stop|keep|move)\b[^.!?\n]{0,60}/gi },
  { group: "structure", id: "built-for-opener", label: '"Built for..." / "Designed for..." opener',
    re: /(?:^|[.!?\n]\s*)(?:Built|Designed|Crafted|Engineered)\s+for\s+[a-z0-9 ,'-]{3,55}[.?!]?/gi },
  { group: "structure", id: "em-dash-punchline", label: "Em-dash dramatic punchline / 'Until now.'",
    re: /[^.!?\n]{4,80}\s—\s[^.!?\n]{2,55}[.!]|(?:^|[.!?\s])Until now\./gi },

  // Word choices
  { group: "word", id: "zero-adjective", label: '"Zero" as an adjective',
    re: /\bzero\s+(?:friction|setup|headaches?|guesswork|config|configuration|effort|downtime|maintenance|learning curve|code|surprises|lock-in)\b/gi },
  { group: "word", id: "power-verbs", label: "Empty power verb",
    re: /\b(?:unlock|unlocks|unlocked|unlocking|supercharge|supercharges|supercharged|elevate|elevates|elevated|streamline|streamlines|streamlined|empower|empowers|empowered|transform|transforms|transformed|harness|harnesses|harnessed|reimagine|reimagines|reimagined|leverage|leverages|leveraged)\b/gi },
  { group: "word", id: "fake-smooth", label: "Fake-smooth adjective",
    re: /\b(?:seamless|seamlessly|effortless|effortlessly|frictionless|robust|intuitive|cutting-edge|production-ready|revolutionary|next-generation|holistic)\b/gi },
  { group: "word", id: "abstract-nouns", label: "Abstract noun instead of specifics",
    re: /\b(?:velocity|clarity|visibility|alignment|insights|synergy|authority)\b/gi },
  { group: "word", id: "actually-crutch", label: '"Actually" as a crutch',
    re: /\bactually\s+(?:works?|ships?|helps?|matters?|saves?|gets?|runs?|uses?|delivers?)\b/gi },

  // Tone habits
  { group: "tone", id: "fake-contrast", label: 'Fake contrast ("Simple, yet powerful")',
    re: /\b(?:simple|lightweight|minimal|easy|fast|small|clean),?\s+yet\s+(?:powerful|comprehensive|flexible|capable|deep|complete)\b/gi },
  { group: "tone", id: "forced-casual", label: 'Forced casualness ("Yep,", "Nope,", "Spoiler:")',
    re: /(?:^|\n|[.?!]\s+)(?:Yep|Nope|Spoiler)[,:]\s+[^.!?\n]{3,80}/g },
  { group: "tone", id: "finally-opener", label: '"Finally, a..." opener',
    re: /(?:^|\n|[.?!]\s+)Finally,\s+(?:a|an|the)\s+[^.!?\n]{3,80}/gi },
];

function scan(text) {
  const clean = String(text || "").replace(/\r\n/g, "\n").trim();
  const hits = [];
  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(clean)) !== null) {
      const snippet = m[0].trim().replace(/\s+/g, " ");
      if (!snippet) continue;
      hits.push({ group: r.group, rule: r.id, label: r.label, match: snippet });
      if (m.index === r.re.lastIndex) r.re.lastIndex++;
    }
  }
  // Check headline-stacking: 4+ consecutive short standalone lines (3-9 words each, not nav/footer items)
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  let streak = [];
  for (const l of lines) {
    const words = l.split(/\s+/).length;
    if (words >= 3 && words <= 9 && /[.!]$/.test(l)) streak.push(l);
    else {
      if (streak.length >= 4) hits.push({ group: "tone", rule: "headline-stack", label: "Every sentence is a headline", match: streak.slice(0, 4).join(" / ") });
      streak = [];
    }
  }
  if (streak.length >= 4) hits.push({ group: "tone", rule: "headline-stack", label: "Every sentence is a headline", match: streak.slice(0, 4).join(" / ") });

  const words = clean ? clean.split(/\s+/).length : 0;
  return { words, tells: hits.length, pass: hits.length === 0, hits };
}

async function fetchUrlText(targetUrl) {
  const b = await openBrowser({ device: "desktop", blockSubmits: true });
  const local = /^(localhost|127\.|\[::1\])/.test(new URL(targetUrl).hostname);
  const nav = await b.goto(local ? targetUrl : marked(targetUrl), { settleMs: 1500 });
  if (!nav.ok || (nav.status && nav.status >= 400)) {
    b.stop();
    stop(`could not load ${targetUrl}: ${nav.error ?? `status ${nav.status ?? "unreachable"}`}`);
  }
  const data = await b.eval(`() => ({ title: document.title, text: (document.body && document.body.innerText) || "" })`);
  b.stop();
  return data ?? { title: "", text: "" };
}

async function coffeeTest(text) {
  try { execFileSync("claude", ["--version"], { stdio: "ignore", timeout: 20000 }); }
  catch { return { skipped: "claude CLI not installed or signed in" }; }
  const cwd = mkdtempSync(join(tmpdir(), "use-coffee-"));
  const prompt = `Here is product copy:\n\n"""\n${text.slice(0, 6000)}\n"""\n\nRead this out loud as if you are explaining the product to another founder over coffee. Reply with only JSON: {"flinches": [{"quote": "<exact phrase>", "why": "<why it sounds fake or AI-written>", "plain": "<what you'd actually say over coffee>"}], "verdict": "pass" | "fail", "summary": "<one plain sentence>"}`;
  const r = await run("claude", ["-p", prompt, "--model", "sonnet", "--tools", "", "--strict-mcp-config", "--setting-sources", "",
    "--disable-slash-commands", "--no-session-persistence", "--system-prompt", "You are a blunt founder reading marketing and UI copy over coffee. Reply with JSON only.", "--output-format", "json"], { cwd, timeout: 120000 });
  rmSync(cwd, { recursive: true, force: true });
  try {
    const raw = JSON.parse(r.out).result ?? "";
    return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {
    return { error: "coffee test returned unreadable output" };
  }
}

const sources = [];
if (textArg) {
  sources.push({ name: "inline", text: String(textArg) });
} else if (fileArg) {
  const p = home(String(fileArg));
  if (!existsSync(p)) stop(`no file at ${p}`);
  sources.push({ name: p, text: readFileSync(p, "utf8") });
} else if (urlArg) {
  const d = await fetchUrlText(String(urlArg));
  sources.push({ name: String(urlArg), title: d.title, text: d.text });
} else if (id) {
  const U = useBlock(id);
  const origin = U.serve?.origin;
  if (!origin) stop("no use.serve.origin in ledger");
  const screens = (U.core_screens ?? []).filter((s) => !screenArg || s.id === screenArg);
  if (!screens.length) stop("no matching screens in use.core_screens");
  for (const s of screens) {
    const u = new URL(s.path ?? "/", origin).toString();
    const d = await fetchUrlText(u);
    sources.push({ name: s.id, url: u, title: d.title, text: d.text });
  }
}

const results = [];
for (const s of sources) {
  const check = scan(s.text);
  const coffee = withCoffee ? await coffeeTest(s.text) : undefined;
  results.push({ name: s.name, url: s.url, title: s.title, ...check, ...(coffee ? { coffee } : {}) });
}

const out = { date: today(), ...(id ? { id } : {}), results };
let wrote = null;
if (id) wrote = writeRun(id, "use", "copy", out);

if (asJson) {
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const r of results) {
    console.log(`${r.name}  ${r.words} words  ${r.tells} AI tells  ${r.pass ? "PASS" : "FAIL"}`);
    for (const h of r.hits) console.log(`  [${h.group}:${h.rule}] ${h.label} -> "${h.match}"`);
    if (r.coffee) {
      if (r.coffee.skipped) console.log(`  coffee test: skipped (${r.coffee.skipped})`);
      else if (r.coffee.error) console.log(`  coffee test: ${r.coffee.error}`);
      else {
        console.log(`  coffee test: ${r.coffee.verdict?.toUpperCase() ?? "?"} — ${r.coffee.summary ?? ""}`);
        for (const f of r.coffee.flinches ?? []) console.log(`    flinch: "${f.quote}" -> "${f.plain}" (${f.why})`);
      }
    }
  }
  if (wrote) console.log(`wrote ${wrote}`);
}
