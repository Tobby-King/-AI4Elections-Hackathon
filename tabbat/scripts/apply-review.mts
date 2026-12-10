/**
 * Writes a native speaker's corrections from a filled review sheet back into
 * the app's wording.
 *
 *   npx tsx scripts/apply-review.mts /path/outside/project/review-hausa.csv           show the changes only (dry run)
 *   npx tsx scripts/apply-review.mts /path/outside/project/review-hausa.csv --write   make the changes
 *
 * It reads only the "Row id", "Current wording" and "Correction" columns. It
 * never reads or copies the reviewer's name or consent answers.
 * It refuses a correction that drops or adds a {placeholder}, a row whose
 * wording changed since the sheet was made, and a row it cannot find exactly
 * once. After --write it loads the app's wording again and checks that every
 * corrected row now shows the correction; if not, it puts the files back.
 *
 * It does not mark a language as reviewed. A person does that in
 * src/lib/language-review.ts, after two reviewers agree.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

for (const k of ["ANTHROPIC_API_KEY", "TABBAT_LLM_URL"]) delete process.env[k];
globalThis.fetch = () => Promise.reject(new Error("apply-review never uses the network"));

const { SHEETS, rowsFor, readSheet, plan, diff, wordingVersion } = await import("./review-sheets");
type ReviewLang = (typeof SHEETS)[number]["lang"];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

// Every exit goes through here, so the output is not cut off when it goes to a pipe.
async function main(): Promise<number> {
  // Internal: print the current rows, so a fresh process can check the result.
  if (args[0] === "--rows") {
    const rows = await rowsFor(args[1] as ReviewLang, ROOT);
    process.stdout.write(JSON.stringify(rows.map((r) => ({ id: r.id, now: r.now }))));
    return 0;
  }

  const file = args.find((a) => !a.startsWith("--"));
  const write = args.includes("--write");
  const langArg = args.find((a) => a.startsWith("--lang="))?.slice(7);
  if (!file) {
    console.error("Usage: npx tsx scripts/apply-review.mts <filled sheet.csv> [--write] [--lang=pcm|ha|yo|ig]");
    return 2;
  }
  const path = resolve(file);
  const project = resolve(ROOT, "..");
  if (!relative(project, path).startsWith("..")) console.warn("Warning: this sheet is inside the project folder. A filled sheet holds personal data; keep it outside and never commit it.\n");

  const sheet = readSheet(readFileSync(path, "utf8"));
  const lang = (langArg ?? sheet.lang) as ReviewLang | undefined;
  if (!lang || !SHEETS.some((s) => s.lang === lang)) {
    console.error("Cannot tell the sheet's language. Add --lang=pcm, --lang=ha, --lang=yo or --lang=ig.");
    return 2;
  }
  const name = SHEETS.find((s) => s.lang === lang)!.name;
  const current = await rowsFor(lang, ROOT);
  const version = wordingVersion(current);
  console.log(`${name} sheet: ${sheet.rows.length} rows with a correction.`);
  if (sheet.version && sheet.version !== version) console.log(`The wording changed since this sheet was made (sheet ${sheet.version}, app ${version}). Rows whose wording changed are skipped.`);

  const p = plan(sheet.rows, current, lang, (f) => readFileSync(join(ROOT, f), "utf8"));
  console.log(`\n${diff(p)}\n`);
  console.log(`${p.edits.length} to change, ${p.skipped.length} skipped.`);
  if (!write) {
    console.log(p.edits.length ? "Dry run: nothing was written. Add --write to make these changes." : "Nothing to change.");
    return 0;
  }
  if (!p.edits.length) return 0;

  const before = new Map<string, string>();
  for (const [f, text] of p.files) {
    before.set(f, readFileSync(join(ROOT, f), "utf8"));
    writeFileSync(join(ROOT, f), text);
  }

  // Check in a fresh process: every corrected row must now show its correction, and nothing else may change.
  const run = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(import.meta.url), "--rows", lang], { cwd: ROOT, encoding: "utf8" });
  const changed = new Map(p.edits.map((e) => [e.id, e.after]));
  const problems: string[] = [];
  if (run.status !== 0) problems.push(`the app's wording no longer loads: ${run.stderr.trim().split("\n").slice(-3).join(" ")}`);
  else {
    const after = new Map((JSON.parse(run.stdout) as { id: string; now: string }[]).map((r) => [r.id, r.now]));
    for (const r of current) {
      if (!r.src) continue;
      const want = changed.get(r.id) ?? r.now;
      if ((after.get(r.id) ?? "").normalize("NFC") !== want.normalize("NFC")) problems.push(`${r.id}: expected ${JSON.stringify(want)}, got ${JSON.stringify(after.get(r.id))}`);
    }
  }
  if (problems.length) {
    for (const [f, text] of before) writeFileSync(join(ROOT, f), text);
    console.error(`Check failed, so the files were put back:\n${problems.join("\n")}`);
    return 1;
  }
  console.log(`Written and checked: ${p.edits.length} changes in ${[...p.files.keys()].join(", ")}.`);
  console.log("Next: run npm test, make the blank sheets again (npx tsx docs/kits/make-sheets.mts), and record the review in docs/language-review.md.");
  return 0;
}
process.exitCode = await main();
