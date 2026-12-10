/**
 * Makes the blank language review sheets in docs/kits/sheets/.
 *   npx tsx docs/kits/make-sheets.mts          write the sheets
 *   npx tsx docs/kits/make-sheets.mts --check  fail if a sheet is out of date
 * It reads the app's current wording, so run it again after any wording change.
 * It never fills in an answer, a reviewer, a date or consent.
 * The rows are built in scripts/review-sheets.ts. To write a filled sheet's
 * corrections back into the app, use scripts/apply-review.mts.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The debunk template must be read as written, so no model may be called.
for (const k of ["ANTHROPIC_API_KEY", "TABBAT_LLM_URL"]) delete process.env[k];
globalThis.fetch = () => Promise.reject(new Error("make-sheets never uses the network"));

const { SHEETS, MISSING, rowsFor, csv, html, wordingVersion } = await import("../../scripts/review-sheets");

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");

const check = process.argv.includes("--check");
let stale = 0;
for (const s of SHEETS) {
  const rows = await rowsFor(s.lang, ROOT);
  const version = wordingVersion(rows);
  for (const [ext, text] of [["csv", csv(s.name, version, rows)], ["html", html(s.name, s.lang, version, rows)]]) {
    const path = join(HERE, "sheets", `review-${s.file}.${ext}`);
    if (!check) writeFileSync(path, text);
    else if (!existsSync(path) || readFileSync(path, "utf8") !== text) { stale++; console.error(`out of date: ${path}`); }
  }
  console.log(`${s.name}: ${rows.length} rows, ${rows.filter((r) => r.now === MISSING).length} with no text yet, ${rows.filter((r) => r.src).length} can be written back by script, version ${version}`);
}
if (stale) process.exit(1);
