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
const m = new ClaimMatcher(SEED_FACTCHECKS);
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
    if (answer !== c.expect) errs.push(`${answer ? "WRONG" : "MISS "} [${c.lang} ${c.kind}/${c.detail ?? ""}] want ${c.expect ?? "none"} got ${answer ?? "none"} (${r?.factCheck.id}:${r?.score.toFixed(2)} ${r?.reason ?? ""}): ${c.text}`);
  }
  console.log(`\n${set}`);
  for (const [k, b] of by) console.log(`  ${k.padEnd(4)} n=${b.n} P=${b.answered ? ((b.right / b.answered) * 100).toFixed(1) : "n/a"}% R=${((b.right / Math.max(1, b.pos)) * 100).toFixed(1)}% (${b.right}/${b.pos}) wrong=${b.wrong} abstain=${(((b.n - b.answered) / b.n) * 100).toFixed(1)}%`);
  if (process.argv.includes("--errors")) console.log(errs.sort().join("\n"));
}
