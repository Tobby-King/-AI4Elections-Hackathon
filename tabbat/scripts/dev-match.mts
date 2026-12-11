/**
 * Development check of claim matching on NON-sealed sets only (default:
 * dev3.jsonl and validation.jsonl). Prints precision, recall and abstention by
 * set and language, and with --errors the wrong texts.
 *   npx tsx scripts/dev-match.mts [--set=dev3.jsonl] [--errors]
 * Refuses sealed sets (scripts/sealed.ts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
const { refuseSealed } = await import("./sealed");
import type { Case } from "./eval-stats";

const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const sets = (opt("set") ?? "dev3.jsonl,validation.jsonl").split(",");
const { ClaimMatcher } = await import("../src/lib/matcher");
const { SEED_FACTCHECKS } = await import("../src/lib/seed-data");
const { explainSlots } = await import("../src/lib/claim-slots");
const bar = opt("bar");
const m = new ClaimMatcher(SEED_FACTCHECKS, bar ? Number(bar) : undefined);
if (process.argv.includes("--organisers")) {
  // The organisers' 300 synthetic claims: which fact-check each pattern gets. Not a held-out test (see factchecks-synthetic.ts).
  const rows = readFileSync(path.resolve("../data/synthetic/misinformation_claims_synthetic.jsonl"), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as { text: string; label: string });
  const tally = new Map<string, number>();
  for (const r of rows) {
    const a = m.rank(r.text, 1)[0];
    const k = `${r.label.padEnd(12)} ${a?.same ? a.factCheck.id : "(no answer)"} | ${r.text.replace(/(?:[A-Z][a-z]+ )?(?:River )?LGA-\d/, "<LGA>").replace(/(?:in|for) [A-Z][a-z]+(?: [A-Z][a-z]+)? <LGA>/, "in <place>")}`;
    tally.set(k, (tally.get(k) ?? 0) + 1);
  }
  for (const [k, n] of [...tally].sort()) console.log(String(n).padStart(4), k);
  process.exit(0);
}
if (process.argv.includes("--sweep")) {
  // Precision and recall on all the given sets together, for each slot bar.
  const all = sets.flatMap((set) => { refuseSealed(set); return readFileSync(path.resolve("scripts/eval-sets", set), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Case).filter((c) => !c.ambiguous); });
  for (const b of [0, 0.2, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8]) {
    const mm = new ClaimMatcher(SEED_FACTCHECKS, b);
    let right = 0, wrong = 0, pos = 0, answered = 0;
    for (const c of all) {
      const r = mm.rank(c.text, 1)[0];
      const a = r?.same ? r.factCheck.id : null;
      if (c.expect) pos++;
      if (a) answered++;
      if (a && a === c.expect) right++;
      if (a && a !== c.expect) wrong++;
    }
    console.log(`bar ${b.toFixed(2)}: P=${((right / Math.max(1, answered)) * 100).toFixed(1)}% R=${((right / pos) * 100).toFixed(1)}% right=${right} wrong=${wrong} abstain=${(((all.length - answered) / all.length) * 100).toFixed(1)}%`);
  }
  process.exit(0);
}
for (const set of sets) {
  refuseSealed(set);
  const cases = readFileSync(path.resolve("scripts/eval-sets", set), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Case).filter((c) => !c.ambiguous);
  const by = new Map<string, { pos: number; right: number; wrong: number; answered: number; n: number }>();
  const errs: string[] = [];
  for (const c of cases) {
    const r = m.rank(c.text, 1)[0];
    const answer = r?.same ? r.factCheck.id : null;
    for (const k of ["all", c.lang]) {
      const b = by.get(k) ?? { pos: 0, right: 0, wrong: 0, answered: 0, n: 0 };
      b.n++;
      if (c.expect) b.pos++;
      if (answer) b.answered++;
      if (answer && answer === c.expect) b.right++;
      if (answer && answer !== c.expect) b.wrong++;
      by.set(k, b);
    }
    if (answer !== c.expect) errs.push(`${answer ? "WRONG" : "MISS "} [${c.lang} ${c.kind}/${c.detail ?? ""}] want ${c.expect ?? "none"} got ${answer ?? "none"} (${r?.factCheck.id}:${r?.score.toFixed(2)} ${r?.reason ?? ""}): ${c.text}${process.argv.includes("--why") && c.expect && !answer ? `\n      ${explainSlots(c.text, c.expect).replace(/text="[^"]*" /, "")}` : ""}`);
  }
  console.log(`\n${set}`);
  for (const [k, b] of by) console.log(`  ${k.padEnd(4)} n=${b.n} P=${b.answered ? ((b.right / b.answered) * 100).toFixed(1) : "n/a"}% R=${((b.right / Math.max(1, b.pos)) * 100).toFixed(1)}% (${b.right}/${b.pos}) wrong=${b.wrong} abstain=${(((b.n - b.answered) / b.n) * 100).toFixed(1)}%`);
  if (process.argv.includes("--errors")) console.log(errs.sort().join("\n"));
}
