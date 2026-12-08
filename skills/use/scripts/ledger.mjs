#!/usr/bin/env node
// Writes the `use` block (and use openings) into the shared ledger through the family's
// lib/ops.mjs, which changes only that key and refuses if any other key would change.
//
// Usage: node ledger.mjs <id> --block=<use-block.json>         replace the use block
//        node ledger.mjs <id> --merge=<partial.json>           shallow-merge keys into it
//        node ledger.mjs <id> --opportunities=<openings.json>  add or update use openings
import { args, stop, readJSON, readLedger, writeBlock, upsertOpportunities } from "../../../lib/ops.mjs";

const { id, flag } = args();
if (!id || !(flag("block") || flag("merge") || flag("opportunities"))) stop("usage: ledger.mjs <id> --block=<file> | --merge=<file> | --opportunities=<file>");
readLedger(id);
if (flag("block")) { const b = readJSON(flag("block")); writeBlock(id, "use", () => b); console.log("use block written"); }
if (flag("merge")) { const p = readJSON(flag("merge")); writeBlock(id, "use", (b) => ({ ...b, ...p })); console.log(`use keys merged: ${Object.keys(p).join(", ")}`); }
if (flag("opportunities")) {
  const all = upsertOpportunities(id, "use", readJSON(flag("opportunities")));
  console.log(`opportunities: ${all.filter((x) => x.skill === "use").length} use entries of ${all.length}`);
}
