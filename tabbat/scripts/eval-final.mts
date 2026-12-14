/**
 * One-time test on the sealed final set. Prints and writes totals only.
 *   npx tsx scripts/eval-final.mts
 * Options:
 *   --set=final2    the second sealed set; its results are kept apart from the first
 *   --set=real1     real rumours quoted in published fact-check articles (see eval-sets/real1.README.md)
 *   --file=<path>   another set (used to develop this program)
 *   --out=<folder>  where the results go (default docs)
 *   --again         allow replacing an earlier result; the run count is kept
 *   --show-errors   also print the wrong texts on screen; never written to a file
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import path from "node:path";
import type { Case } from "./eval-stats";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-eval-final-"));
delete process.env.TABBAT_EMBEDDINGS_URL;
const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SET = opt("set") ?? "final";
if (!["final", "final2", "final3", "final4", "real1"].includes(SET)) throw new Error("--set must be final, final2, final3, final4 or real1");
const REAL = SET.startsWith("real");
const FINAL = path.resolve(`scripts/eval-sets/${SET}.jsonl`);
const file = path.resolve(opt("file") ?? FINAL);
const out = path.resolve(opt("out") ?? "docs");
const isFinal = file === FINAL;
if (!isFinal && out === path.resolve("docs")) throw new Error("a development run must not write into docs; give --out=<folder>");
const jsonFile = path.join(out, `evaluation-${SET}.json`);
const earlier = existsSync(jsonFile) ? (JSON.parse(readFileSync(jsonFile, "utf8")) as { runs?: number; firstRunAt?: string }) : null;
if (earlier && !process.argv.includes("--again")) throw new Error(`${jsonFile} exists. The final set is meant to be run once. Use --again to run it again; the run count will say so.`);

/** Refuse unless the set is the one that was sealed. The meta file is searched for SHA-256 values only. */
const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
const metaFile = file.replace(/\.jsonl$/, ".meta.json");
if (isFinal || existsSync(metaFile)) {
  if (!existsSync(metaFile)) throw new Error("the meta file is missing, so the set cannot be checked");
  const sealed: string[] = readFileSync(metaFile, "utf8").toLowerCase().match(/\b[0-9a-f]{64}\b/g) ?? [];
  if (!sealed.length) throw new Error("the meta file holds no SHA-256 value, so the set cannot be checked");
  if (!sealed.includes(digest)) throw new Error("SHA-256 of the set does not match the meta file. Not scored.");
}

const { LANGS, errorLines, evaluateMatching, matchingMarkdown } = await import("./eval-stats");
const T = await import("../src/lib/tabbat");
const { ClaimMatcher, MATCH_THRESHOLD } = await import("../src/lib/matcher");
const { normalize } = await import("../src/lib/normalize");
const { CLAIM_CASES } = await import("./eval-data");

const sha = (f: string) => createHash("sha256").update(readFileSync(path.resolve(f))).digest("hex");
/** The exact code and archive this run scored. Recorded from this change on; earlier results do not have it. */
const gitHead = (() => {
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain", "--", "src", "scripts"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() !== "";
    return { head, uncommittedChanges: dirty };
  } catch {
    return { head: null, uncommittedChanges: null };
  }
})();
const codeFiles = ["src/lib/normalize.ts", "src/lib/similarity.ts", "src/lib/seed-data.ts", "src/lib/factchecks-public.ts"];
const codeSha = Object.fromEntries(codeFiles.map((f) => [path.basename(f, ".ts"), existsSync(f) ? sha(f) : null]));
const load = (f: string): Case[] => readFileSync(f, "utf8").split("\n").filter((l) => l.trim()).map((l, i) => {
  try { return JSON.parse(l) as Case; } catch { throw new Error(`line ${i + 1} is not valid JSON`); }
});
const fcs = T.db().state.factChecks;
const archive = fcs.flatMap((f) => [f.claim, ...f.variants.map((v) => v.text)].map((text) => ({ id: f.id, text })));
const cases = load(file);
const known = new Set(fcs.map((f) => f.id)), ids = new Set<string>();
// Error messages give the line number only, so a sealed text is never printed.
cases.forEach((c, i) => {
  const bad = (why: string) => { throw new Error(`line ${i + 1}: ${why}`); };
  if (typeof c.text !== "string" || !c.text.trim()) bad("no text");
  if (!LANGS.includes(c.lang)) bad("unknown language");
  if (typeof c.kind !== "string") bad("no kind");
  if (c.expect !== null && !known.has(c.expect)) bad("expects an unknown fact-check");
  if (typeof c.id !== "string" || ids.has(c.id)) bad("missing or repeated id");
  ids.add(c.id);
});

const tune: Case[] = [...CLAIM_CASES.map((c, i) => ({ ...c, id: `old-${i}`, kind: c.expect ? "paraphrase" : "related" })), ...load(path.resolve("scripts/eval-sets/validation.jsonl"))];
const seen = new Set([...archive.map((a) => a.text), ...tune.map((c) => c.text)].map(normalize));
const copies = cases.filter((c) => seen.has(normalize(c.text))).length;

const matcher = new ClaimMatcher(fcs);
const report = await evaluateMatching({
  rank: (text) => { const r = matcher.rank(text, 1)[0]; return { top: r?.factCheck.id ?? null, s: r?.score ?? 0 }; },
  // Matching: the fact-check the app matched. Since 12 December 2026 an unreviewed AI-drafted entry is matched but not shown
  // as a verdict, so it is read back from the matcher; `verdict` below is what the voter sees.
  answer: async (text) => {
    const shown = (await T.verify(text, { channel: "web", enqueue: false })).factCheck?.id;
    if (shown) return shown;
    const r = matcher.rank(text, 1)[0];
    return r?.same && T.isUnreviewedDraft(r.factCheck) ? r.factCheck.id : null;
  },
  verdict: async (text) => (await T.verify(text, { channel: "web", enqueue: false })).factCheck?.id ?? null,
  threshold: MATCH_THRESHOLD, archive, machine: `${cpus()[0]?.model ?? "unknown"}, Node ${process.version}`,
}, tune, cases);

const now = new Date().toISOString();
const runs = (earlier?.runs ?? 0) + 1;
const { rows, ...totals } = report;
const md = `# ${REAL ? "Real-rumour matching test" : "Final matching test"}${isFinal ? "" : " (development run, NOT the final set)"}

Generated by \`npx tsx scripts/eval-final.mts${SET === "final" ? "" : ` --set=${SET}`}\` on ${now.slice(0, 10)}. Run number ${runs}${runs > 1 ? `, first run ${earlier?.firstRunAt ?? "unknown"}. Only the first run is a clean test.` : "."}

${REAL ? "The texts are **real rumours** as worded in published Nigerian fact-check articles (sources in `scripts/eval-sets/" + SET + ".sources.jsonl`). No voter or reviewer took part. **The expected answers were labelled by AI and have not yet been checked by a person** (see the README next to the set)." : "All texts are **synthetic**. No real users took part, and we have no record that native speakers checked them."}
${isFinal ? "" : "\n**These texts were open while the matcher was changed, so these numbers are too good to quote.**\n"}
- Set: \`${path.basename(file)}\`, SHA-256 \`${digest}\`${existsSync(metaFile) ? " (matches the sealed value)" : " (no sealed value to check)"}.
- Matcher: \`src/lib/matcher.ts\`, SHA-256 \`${sha("src/lib/matcher.ts")}\`.
- Code: git commit \`${gitHead.head ?? "unknown"}\`${gitHead.uncommittedChanges ? " **with uncommitted changes in src or scripts**" : ""}. SHA-256 of ${codeFiles.map((f) => `\`${path.basename(f)}\` \`${codeSha[path.basename(f, ".ts")] ?? "missing"}\``).join(", ")}.
- Baselines were tuned on ${tune.length} tuning texts (validation set and our old cases).
- Texts that exactly copy an archive or tuning text: ${copies} of ${cases.length}.

${matchingMarkdown(report)}`;
writeFileSync(path.join(out, `evaluation-${SET}.md`), md);
writeFileSync(jsonFile, JSON.stringify({ generatedAt: now, firstRunAt: earlier?.firstRunAt ?? now, runs, finalSet: isFinal, file: path.basename(file), copies, sha256: { set: digest, matcher: sha("src/lib/matcher.ts"), tabbat: sha("src/lib/tabbat.ts"), claimCheck: existsSync("src/lib/claim-check.ts") ? sha("src/lib/claim-check.ts") : null, ...codeSha }, git: gitHead, matching: totals }, null, 2) + "\n");
console.log(md);
if (process.argv.includes("--show-errors")) console.log(`\nWrong texts (screen only):\n\n${errorLines(rows).join("\n")}`);
