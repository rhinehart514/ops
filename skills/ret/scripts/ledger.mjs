#!/usr/bin/env node
// Writes the `ret` block (and ret openings) into the shared ledger with a minimal
// read-modify-write: every other key must come back deep-equal and byte-identical,
// and the file must not change between read and write, or nothing is written.
//
// Usage: node ledger.mjs <id> --block=<ret-block.json>            replace the ret block
//        node ledger.mjs <id> --merge=<partial.json>              shallow-merge keys into it
//        node ledger.mjs <id> --opportunities=<openings.json>     add or update ret openings
import { readFileSync } from "node:fs";
import { args, stop, readLedger, writeBlock, upsertOpportunities } from "../../../lib/ops.mjs";

const { id, flag } = args();
if (!id || !(flag("block") || flag("merge") || flag("opportunities"))) stop("usage: ledger.mjs <id> --block=<file> | --merge=<file> | --opportunities=<file>");
readLedger(id);
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
try {
  if (flag("block")) { const b = read(flag("block")); writeBlock(id, "ret", () => b); console.log("ret block written"); }
  if (flag("merge")) { const p = read(flag("merge")); writeBlock(id, "ret", (b) => ({ ...b, ...p })); console.log(`ret keys merged: ${Object.keys(p).join(", ")}`); }
  if (flag("opportunities")) { const all = upsertOpportunities(id, "ret", read(flag("opportunities"))); console.log(`opportunities: ${all.filter((x) => x.skill === "ret").length} ret entries of ${all.length}`); }
} catch (e) { stop(String(e.message ?? e)); }
