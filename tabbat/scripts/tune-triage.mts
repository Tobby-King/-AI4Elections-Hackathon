/**
 * Tunes the triage ranker on the DEVELOPMENT set only
 * (scripts/eval-sets/triage-dev.jsonl). Never opens the sealed set.
 *   npx tsx scripts/tune-triage.mts            grouped cross-validation report
 *   npx tsx scripts/tune-triage.mts --fit      also prints the FITTED model for src/lib/triage.ts
 * Cross-validation keeps each burst family in one fold, so near-copies cannot
 * leak between training and scoring.
 */
import type { FeatureKey, TriageModel } from "../src/lib/triage";
import type { TriageCase } from "./triage-eval-lib";
const { refuseSealed } = await import("./sealed");
const { FEATURE_KEYS, extractFeatures, fold, score, trainTriage, BASELINE_KEYWORDS } = await import("../src/lib/triage");
const before = await import("./triage-before");
const { loadTriage, meanReads, nearCopies } = await import("./triage-eval-lib");

const DEV = "scripts/eval-sets/triage-dev.jsonl";
refuseSealed("triage-dev.jsonl");
const all = loadTriage(DEV);
const rows = all.filter((r) => !r.ambiguous);
const copies = nearCopies(rows.map((r) => fold(r.text)));
const data = rows.map((r, i) => ({ ...r, copies: copies[i] }));

// How well does the near-copy count find the writer's bursts? (family is used here only to check, never to rank)
const famSize = new Map<string, number>();
for (const r of rows) famSize.set(r.family, (famSize.get(r.family) ?? 0) + 1);
const burst = data.filter((r) => famSize.get(r.family)! > 1);
console.log(`near-copies: ${burst.filter((r) => r.copies > 1).length}/${burst.length} burst rows found; ${data.filter((r) => famSize.get(r.family) === 1 && r.copies > 1).length} single rows wrongly given copies`);

const FOLDS = 5;
const fams = [...new Set(data.map((r) => r.family))];
const foldOf = new Map(fams.map((f, i) => [f, i % FOLDS]));

function oof(keys: readonly FeatureKey[], l2?: number): number[] {
  const out = new Array(data.length).fill(0);
  for (let k = 0; k < FOLDS; k++) {
    const train = data.filter((r) => foldOf.get(r.family) !== k);
    const m = trainTriage(train, keys, undefined, undefined, l2);
    data.forEach((r, i) => { if (foldOf.get(r.family) === k) out[i] = score(extractFeatures(r.text, [r.channel], r.copies), m).score; });
  }
  return out;
}
const show = (name: string, s: number[], subset: (r: TriageCase) => boolean = () => true) => {
  const rs = data.map((r, i) => ({ r, s: s[i], y: r.harmful })).filter((x) => subset(x.r));
  console.log(`${name.padEnd(34)} reads to 50/80/90%: ${[0.5, 0.8, 0.9].map((p) => meanReads(rs, p).toFixed(1)).join(" / ")}  (n=${rs.length}, harmful ${rs.filter((x) => x.y).length})`);
};

const kw = data.map((r) => (BASELINE_KEYWORDS.test(r.text) ? 1 : 0));
const old = data.map((r) => before.score(before.extractFeatures(r.text, [r.channel], r.copies)).score);
show("random", data.map(() => 0));
show("keyword baseline", kw);
show("before (shipped ranker)", old);
const full = oof(FEATURE_KEYS);
show("after, all features (CV)", full);
for (const drop of FEATURE_KEYS) show(`  without ${drop}`, oof(FEATURE_KEYS.filter((k) => k !== drop)));
for (const l2 of [0.001, 0.01, 0.03]) show(`  l2=${l2}`, oof(FEATURE_KEYS, l2));
for (const l of ["en", "pcm", "ha", "yo", "ig"]) { show(`kw ${l}`, kw, (r) => r.lang === l); show(`after ${l}`, full, (r) => r.lang === l); }

if (process.argv.includes("--fit")) {
  const m: TriageModel = trainTriage(data);
  console.log("\nexport const FITTED: TriageModel = " + JSON.stringify(m) + ";");
}
