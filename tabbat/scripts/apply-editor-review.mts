/**
 * Writes the team's editor review of the 45 AI-drafted fact-checks into
 * src/lib/factchecks-review.json.
 *
 *   npx tsx scripts/apply-editor-review.mts --csv /path/to/editor-review.csv [--date 2026-12-12] [--dry-run]
 *
 * The CSV is docs/kits/sheets/editor-review.csv filled in by two people
 * (columns id, decision, editor, approver, note). See docs/kits/editor-review.md.
 *
 * It checks every row first: unknown or repeated ids, a missing name, the same
 * person as editor and approver, a decision other than approved / rejected.
 * Any error: it says what and where, and writes nothing.
 * It never approves anything by itself. An empty row is skipped and that
 * fact-check stays an unreviewed draft (no verdict for voters).
 * --date is the review date (default: today in Lagos).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const { SYNTHETIC_FACTCHECKS } = await import("../src/lib/factchecks-synthetic");
const { fingerprint, checkReviewFile } = await import("../src/lib/editor-review");
const { planEditorReview } = await import("./editor-review-csv");
type EditorReview = import("../src/lib/editor-review").EditorReview;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "src/lib/factchecks-review.json");
const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1);
};

function main(): number {
  const csvPath = arg("--csv");
  if (!csvPath) {
    console.error("Usage: npx tsx scripts/apply-editor-review.mts --csv <filled editor-review.csv> [--date YYYY-MM-DD] [--dry-run]");
    return 2;
  }
  const date = arg("--date") ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const current = new Map(SYNTHETIC_FACTCHECKS.map((f) => [f.id, fingerprint(f)]));
  const existing = JSON.parse(readFileSync(FILE, "utf8")) as Record<string, EditorReview>;

  const plan = planEditorReview(readFileSync(resolve(csvPath), "utf8"), current, existing, date);
  for (const w of plan.warnings) console.warn(`warning: ${w}`);
  if (plan.errors.length) {
    console.error(`Nothing written. Fix ${plan.errors.length} problem(s) in ${csvPath} and run again:`);
    for (const e of plan.errors) console.error(`  - ${e}`);
    return 1;
  }

  // Ordered like the fact-checks, so the diff stays small and readable.
  const merged = { ...existing, ...plan.records };
  const out: Record<string, EditorReview> = {};
  for (const id of current.keys()) if (merged[id]) out[id] = merged[id];
  const left = checkReviewFile(out, current);
  if (left.length) {
    console.error("Nothing written. The review file would not be valid:");
    for (const e of left) console.error(`  - ${e}`);
    return 1;
  }

  const n = (d: string, recs: Record<string, EditorReview>) => Object.values(recs).filter((r) => r.decision === d).length;
  console.log(`From this sheet: ${n("approved", plan.records)} approved, ${n("rejected", plan.records)} rejected, ${plan.skipped.length} left empty (unchanged).`);
  for (const [id, r] of Object.entries(plan.records)) console.log(`  ${r.decision === "approved" ? "APPROVED" : "rejected"}  ${id}  (${r.editor} + ${r.approver})${r.note ? `  ${r.note}` : ""}`);
  const approved = n("approved", out);
  console.log(`In ${FILE.slice(ROOT.length + 1)} after this: ${approved} of ${current.size} approved (these can give voters a verdict); ${current.size - approved} stay unreviewed drafts (no verdict).`);
  if (args.includes("--dry-run")) {
    console.log("Dry run: nothing written.");
    return 0;
  }
  writeFileSync(FILE, `${JSON.stringify(out, null, 2)}\n`);
  console.log("Written. Next: npm test, then commit src/lib/factchecks-review.json in a PR (not the filled CSV unless you want it public).");
  return 0;
}

process.exitCode = main();
