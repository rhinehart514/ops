#!/usr/bin/env node
// The seo skill's hooks (see its frontmatter). Also usable as a library: handle(input).
// PreToolUse Bash: `seo audit --url=http://localhost…` silently audits the
// live site and overwrites that day's report, so it never runs.
// Stop: a reply that prints a Google API key (AIza…) or token (AQ.…) is held
// until the key is masked.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LOCAL_AUDIT = /\bseo\s+audit\b[^;&|\n]*--url[=\s]+["']?https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/iu;
const KEY = /\bAIza[0-9A-Za-z_-]{30,}|\bAQ\.[0-9A-Za-z_-]{20,}/u;

export function handle(input) {
  if (input.hook_event_name === "PreToolUse") {
    const command = String(input.tool_input?.command ?? "");
    if (LOCAL_AUDIT.test(command)) {
      return { status: 2, message: "seo audit with a localhost --url audits the live site and overwrites today's report. Grade the build through a quick tunnel (cloudflared) instead." };
    }
    return { status: 0, message: "" };
  }
  if (input.hook_event_name === "Stop" && !input.stop_hook_active && KEY.test(String(input.last_assistant_message ?? ""))) {
    return { status: 2, message: "Your reply prints an API key or token. Mask it (AIza… / AQ.…) and send the reply again." };
  }
  return { status: 0, message: "" };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let raw = "";
  process.stdin.on("data", (chunk) => (raw += chunk));
  process.stdin.on("end", () => {
    let outcome;
    try {
      outcome = handle(JSON.parse(raw || "{}"));
    } catch (error) {
      outcome = { status: 2, message: `seo-guard failed closed: ${error instanceof Error ? error.message : error}` };
    }
    if (outcome.message) process.stderr.write(`${outcome.message}\n`);
    process.exit(outcome.status);
  });
}
