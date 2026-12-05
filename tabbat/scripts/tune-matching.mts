/**
 * Scores fact-check matching on the tuning sets and on the organisers' claims.
 *   npx tsx scripts/tune-matching.mts                  print scores for the current code
 *   npx tsx scripts/tune-matching.mts --before <dir>   also compare with an older copy of the code
 *   npx tsx scripts/tune-matching.mts --json <file>    save the details
 * Reads only scripts/eval-data.ts and scripts/eval-sets/validation.jsonl (tuning)
 * and the organisers' 300 claims (already studied: a regression check, not a
 * test). It never reads the held-out sets.
 *
 * It never prints a validation message, with or without typos: only totals and
 * counts of reasons. Texts are printed only for the old development set and the
 * organisers' claims.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { FactCheck } from "../src/lib/types";

const { CLAIM_CASES } = await import("./eval-data");
const arg = (f: string) => (process.argv.includes(f) ? process.argv[process.argv.indexOf(f) + 1] : undefined);
interface Case { set: string; lang: string; kind: string; expect: string | null; text: string }
const lines = (f: string) => readFileSync(path.resolve(f), "utf8").trim().split("\n").map((l) => JSON.parse(l));

let seed = 20261203;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
/** Same scripted typos as scripts/eval-claims.mts: about one per 25 characters. */
const typo = (s: string) => {
  const c = s.split("");
  for (let k = 0; k < Math.max(1, Math.floor(s.length / 25)); k++) {
    const i = Math.floor(rand() * (c.length - 1));
    const op = rand();
    if (op < 0.33) c.splice(i, 1);
    else if (op < 0.66) [c[i], c[i + 1]] = [c[i + 1], c[i]];
    else c.splice(i, 0, c[i]);
  }
  return c.join("");
};
const old: Case[] = CLAIM_CASES.map((c) => ({ ...c, set: "old-dev", kind: c.expect ? "paraphrase" : "related" }));
const val: Case[] = lines("scripts/eval-sets/validation.jsonl").map((c) => ({ ...c, set: "validation" }));
const typos: Case[] = [...old, ...val].map((c) => ({ ...c, set: "typos (old-dev + validation)", text: typo(c.text) }));
// Judged as in scripts/eval-claims.mts: none of the organisers' patterns states an archived claim in full.
const organisers: Case[] = lines("../data/synthetic/misinformation_claims_synthetic.jsonl").map((c) => ({
  set: "organisers", lang: c.language, kind: /^Voting has been moved/.test(c.text) ? "moved in one LGA" : /cancelled, stay at home/.test(c.text) ? "cancelled" : "other", expect: null, text: c.text,
}));
const cases = [...old, ...val, ...typos, ...organisers];

async function run(dir: string) {
  const { ClaimMatcher, MATCH_THRESHOLD } = await import(pathToFileURL(path.join(dir, "src/lib/matcher.ts")).href);
  const { SEED_FACTCHECKS } = await import(pathToFileURL(path.join(dir, "src/lib/seed-data.ts")).href);
  const m = new ClaimMatcher(SEED_FACTCHECKS as FactCheck[]);
  return cases.map((c) => {
    const all = m.rank(c.text, Infinity);
    const top = all[0];
    // The reason given for the expected claim (or for the top one when none is expected).
    const why = (c.expect ? all.find((r: { factCheck: { id: string } }) => r.factCheck.id === c.expect) : top) ?? top;
    return { ...c, got: top && top.score >= MATCH_THRESHOLD ? (top.factCheck.id as string) : null, top: top?.factCheck.id as string, reason: why?.reason as string | undefined };
  });
}
type Row = Awaited<ReturnType<typeof run>>[number];
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "n/a");
function table(rows: Row[], key: (r: Row) => string, title: string) {
  console.log(`\n${title}\n| Group | Cases | Right answers | Wrong answers | Precision | Recall |\n|---|---:|---:|---:|---:|---:|`);
  for (const k of [...new Set(rows.map(key))]) {
    const rs = rows.filter((r) => key(r) === k);
    const right = rs.filter((r) => r.got && r.got === r.expect).length, wrong = rs.filter((r) => r.got && r.got !== r.expect).length, pos = rs.filter((r) => r.expect).length;
    console.log(`| ${k} | ${rs.length} | ${right} of ${pos} | ${wrong} | ${pct(right, right + wrong)} | ${pct(right, pos)} |`);
  }
}
function report(rows: Row[], name: string) {
  table(rows, (r) => r.set, `${name}: by dataset`);
  for (const s of ["old-dev", "validation", "typos (old-dev + validation)", "organisers"]) table(rows.filter((r) => r.set === s), (r) => r.lang, `${name}: ${s} by language`);
  for (const s of ["validation", "organisers"]) table(rows.filter((r) => r.set === s), (r) => r.kind, `${name}: ${s} by kind`);
  table(rows.filter((r) => r.set === "validation" && r.lang === "yo"), (r) => r.kind, `${name}: validation Yoruba by kind`);
}
const beforeDir = arg("--before");
const before = beforeDir ? await run(path.resolve(beforeDir)) : undefined;
if (before) report(before, "Before");
const now = await run(process.cwd());
report(now, before ? "After" : "Now");
/** Validation texts are never printed, so they cannot shape the word lists. */
const hidden = (r: Row) => r.set === "validation" || r.set.startsWith("typos");
const show = (r: Row) => hidden(r) ? `[${r.set}, ${r.lang}, ${r.kind}] expected ${r.expect ?? "no match"}, got ${r.got ?? "no answer"}${r.reason ? ` (${r.reason})` : ""}` : `[${r.set}, ${r.lang}, ${r.kind}] expected ${r.expect ?? "no match"}, got ${r.got ?? "no answer"}${r.reason ? ` (${r.reason})` : ""}: ${r.text}`;
if (before) {
  const lost = now.filter((r, i) => r.expect && before[i].got === r.expect && r.got !== r.expect);
  const gained = now.filter((r, i) => r.expect && before[i].got !== r.expect && r.got === r.expect);
  const fixed = now.filter((r, i) => before[i].got && before[i].got !== before[i].expect && (!r.got || r.got === r.expect));
  const newWrong = now.filter((r, i) => r.got && r.got !== r.expect && r.got !== before[i].got);
  console.log(`\nCorrect answers gained ${gained.length}, lost ${lost.length}. Wrong answers removed ${fixed.length}, new ${newWrong.length}.`);
  for (const s of new Set(now.map((r) => r.set))) console.log(`  ${s}: gained ${gained.filter((r) => r.set === s).length}, lost ${lost.filter((r) => r.set === s).length}, wrong removed ${fixed.filter((r) => r.set === s).length}, wrong new ${newWrong.filter((r) => r.set === s).length}`);
  console.log(`\nLost:\n${lost.map(show).join("\n") || "none"}\n\nNew wrong:\n${newWrong.map(show).join("\n") || "none"}`);
}
// Why the expected claim got no answer: counts only.
const missed = now.filter((r) => r.expect && r.got !== r.expect && !r.set.startsWith("typos"));
const reasons = new Map<string, number>();
for (const r of missed) { const k = `${r.set} ${r.lang}: ${r.reason ?? "no reason"}`; reasons.set(k, (reasons.get(k) ?? 0) + 1); }
console.log(`\nWhy known claims got no answer (counts only, ${missed.length} messages):`);
for (const [k, n] of [...reasons].sort((a, b) => a[0].localeCompare(b[0]) || b[1] - a[1])) console.log(`  ${n}  ${k}`);
const errs = now.filter((r) => r.got !== r.expect);
console.log(`\nAll errors (${errs.length}), texts only where allowed:\n${errs.filter((r) => !r.set.startsWith("typos") && (r.got || !hidden(r))).map(show).join("\n")}`);
if (arg("--json")) writeFileSync(arg("--json")!, JSON.stringify({ now: now.map((r) => (hidden(r) ? { ...r, text: undefined } : r)), before: before?.map((r) => (hidden(r) ? { ...r, text: undefined } : r)) }, null, 1));
