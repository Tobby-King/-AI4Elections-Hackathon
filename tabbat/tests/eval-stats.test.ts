import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accentGroup, binaryMetrics, calibration, clusterBootstrap, clusterOf, coverageError, evaluateMatching, exactBaseline, fitLogistic, keywordBaseline, makeRandom,
  matchMetrics, matchingMarkdown, mcnemar, overlapBaseline, paired, pickThreshold, quantile, recallAtK, tfidfBaseline, unaccent, wilson, type Case, type Row,
} from "../scripts/eval-stats";
import { refuseSealed, SEALED_MESSAGE } from "../scripts/sealed";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const near = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not near ${b}`);
const row = (id: string, expect: string | null, answer: string | null, s = 0.5): Row => ({ id, lang: "en", kind: "paraphrase", text: id, expect, answer, top: answer, s });

test("Wilson interval matches published values and stays in range", () => {
  const i = wilson(8, 10)!;
  near(i.lo, 0.4902); near(i.hi, 0.9433);
  near(wilson(0, 10)!.hi, 0.2775); assert.equal(wilson(0, 10)!.lo, 0);
  near(wilson(10, 10)!.lo, 0.7225); assert.equal(wilson(10, 10)!.hi, 1);
  assert.equal(wilson(0, 0), null);
});

test("quantile interpolates", () => {
  assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
  assert.equal(quantile([1, 2, 3], 1), 3);
  assert.ok(Number.isNaN(quantile([], 0.5)));
});

test("McNemar is exact and symmetric", () => {
  assert.equal(mcnemar(0, 0), 1);
  near(mcnemar(0, 5), 0.0625, 1e-9);
  near(mcnemar(2, 8), 0.109375, 1e-9);
  assert.equal(mcnemar(8, 2), mcnemar(2, 8));
});

test("clustered bootstrap is repeatable and wider than treating copies as separate", () => {
  const rows = Array.from({ length: 90 }, (_, i) => ({ id: i, c: i % 9, y: i % 9 < 4 ? 1 : 0 }));
  const stat = (rs: typeof rows) => rs.reduce((a, r) => a + r.y, 0) / rs.length;
  const g = clusterBootstrap(rows, (r) => `${r.c}`, stat), solo = clusterBootstrap(rows, (r) => `${r.id}`, stat);
  assert.deepEqual(g, clusterBootstrap(rows, (r) => `${r.c}`, stat));
  assert.equal(g.clusters, 9);
  assert.ok(g.ci!.hi - g.ci!.lo > 2 * (solo.ci!.hi - solo.ci!.lo));
  assert.equal(clusterBootstrap(rows, () => "one", stat).ci, null, "one cluster gives no range");
  assert.equal(clusterBootstrap(rows, (r) => `${r.c}`, () => NaN).ci, null);
});

test("match metrics: a wrong match is both a wrong answer and a miss", () => {
  const m = matchMetrics([row("a", "x", "x"), row("b", "x", "y"), row("c", "x", null), row("d", null, "y"), row("e", null, null)]);
  assert.deepEqual([m.n, m.tp, m.fp, m.fn], [5, 1, 2, 2]);
  near(m.precision, 1 / 3); near(m.recall, 1 / 3); near(m.f1, 1 / 3); near(m.abstention, 0.4);
  assert.ok(Number.isNaN(matchMetrics([row("a", "x", null)]).precision));
});

test("binary metrics", () => {
  const m = binaryMetrics([{ flag: true, target: true }, { flag: true, target: false }, { flag: false, target: true }, { flag: false, target: true }]);
  assert.deepEqual([m.tp, m.fp, m.fn], [1, 1, 2]);
  near(m.f1, 0.4);
});

test("calibration: perfect, worst and base-rate cases", () => {
  const perfect = calibration([{ p: 1, y: 1 }, { p: 0, y: 0 }]);
  assert.equal(perfect.brier, 0); assert.equal(perfect.ece, 0);
  const worst = calibration([{ p: 1, y: 0 }, { p: 0, y: 1 }]);
  assert.equal(worst.brier, 1); assert.equal(worst.ece, 1);
  const half = calibration([{ p: 0.5, y: 0 }, { p: 0.5, y: 1 }]);
  assert.equal(half.ece, 0); assert.equal(half.brier, 0.25); assert.equal(half.baseBrier, 0.25);
});

test("logistic fit recovers the direction and the base rate", () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ s: i / 100, y: i >= 50 ? 1 : 0 }));
  const f = fitLogistic(rows, 5000);
  assert.ok(f.slope > 5);
  near(-f.offset / f.slope, 0.495, 0.02);
});

test("coverage against error counts ties against the system", () => {
  const c = coverageError([{ s: 0.9, right: true }, { s: 0.5, right: true }, { s: 0.5, right: false }, { s: 0.1, right: false }], [0.25, 0.5, 1]);
  assert.deepEqual(c.map((x) => x.wrong), [0, 1, 2]);
  assert.equal(c[2].error, 0.5);
});

test("recall in the first k reads shares out ties", () => {
  const rows = [{ s: 1, y: true }, { s: 1, y: false }, { s: 0, y: true }, { s: 0, y: false }];
  assert.equal(recallAtK(rows, 2), 0.5);
  assert.equal(recallAtK(rows, 1), 0.25);
  assert.equal(recallAtK(rows, 3), 0.75);
  assert.equal(recallAtK(rows, 99), 1);
});

test("paired comparison: same system gives zero, and unpaired rows are refused", () => {
  const a = [row("1", "x", "x"), row("2", "y", "y"), row("3", null, null), row("4", "y", null)];
  const b = [row("1", "x", null), row("2", "y", "y"), row("3", null, "x"), row("4", "y", null)];
  const same = paired(a, a, 200);
  assert.equal(same.f1.diff, 0); assert.deepEqual(same.f1.ci, { lo: 0, hi: 0 }); assert.equal(same.mcnemarP, 1);
  const d = paired(a, b, 200);
  near(d.recall.diff, 1 / 3); assert.equal(d.onlyA, 2); assert.equal(d.onlyB, 0);
  assert.throws(() => paired(a, [...b].reverse(), 10));
});

test("clusters: by claim, alone for no-match texts, or by the given template", () => {
  assert.equal(clusterOf(row("1", "x", null)), clusterOf(row("2", "x", null)));
  assert.notEqual(clusterOf(row("1", null, null)), clusterOf(row("2", null, null)));
  assert.equal(clusterOf({ ...row("1", "x", null), template: "t" }), "t");
});

test("threshold rule: lowest with 90% precision, else the best F1", () => {
  const good = [row("1", "x", "x", 0.8), row("2", null, "x", 0.3)];
  assert.deepEqual(pickThreshold(good), { th: 0.31, met: true });
  assert.equal(pickThreshold([row("1", "x", "y", 0.8)]).met, false);
});

test("baselines use the archive only", () => {
  const archive = [{ id: "bus", text: "Free bus needs your BVN" }, { id: "noon", text: "Polling closes at noon" }];
  assert.deepEqual(exactBaseline(archive)("free bus needs your BVN!"), { top: "bus", s: 1 });
  assert.equal(exactBaseline(archive)("free bus").top, null);
  for (const f of [keywordBaseline(archive), overlapBaseline(archive), tfidfBaseline(archive)]) {
    assert.equal(f("the bus is free").top, "bus");
    assert.equal(f("closes by noon").top, "noon");
    assert.equal(f("zzz qqq").top, null);
  }
});

test("removing marks, and repeatable random numbers", () => {
  assert.equal(unaccent("Wọ́n ti sún ìdìbò"), "Won ti sun idibo");
  assert.equal(makeRandom(1)(), makeRandom(1)());
});

test("Yorùbá spelling group works for true/false, words and no field", () => {
  const g = (accents: boolean | string | undefined, text = "x") => accentGroup({ accents, text });
  assert.deepEqual([g(true), g("accented"), g("yes")], ["accented", "accented", "accented"]);
  assert.deepEqual([g(false), g("unaccented"), g("false"), g("none")], ["unaccented", "unaccented", "unaccented", "unaccented"]);
  assert.equal(g("partial"), "partial");
  assert.equal(g(undefined, "ìdìbò"), "accented");
  assert.equal(g(undefined, "idibo"), "unaccented");
});

test("whole report: ambiguous texts left out, keys the app reads are kept, no text printed", async () => {
  const c = (id: string, expect: string | null, text: string, extra: Partial<Case> = {}): Case => ({ id, lang: "en", kind: expect ? "paraphrase" : "negated", expect, text, detail: "SECRET, a whole text placed in the wrong field!", ...extra });
  const cases = [c("1", "bus", "SECRET free bus"), c("2", "noon", "SECRET closes noon"), c("3", null, "SECRET hello"), c("4", "bus", "SECRET unclear", { ambiguous: true })];
  const archive = [{ id: "bus", text: "free bus" }, { id: "noon", text: "closes noon" }];
  const rank = overlapBaseline(archive);
  const r = await evaluateMatching({ rank, answer: async (t) => { const x = rank(t); return x.s >= 0.3 ? x.top : null; }, threshold: 0.3, archive, machine: "test" }, cases.slice(0, 3), cases);
  assert.equal(r.n, 3); assert.equal(r.excludedAmbiguous, 1);
  for (const k of ["n", "precision", "recall", "tp", "fp", "fn"] as const) assert.equal(typeof r.systems[0][k], "number");
  assert.equal(r.systems[0].tp, 2);
  assert.equal(r.systems.at(-1)!.recall, 0);
  assert.ok(!matchingMarkdown(r).includes("SECRET"));
});

// Sealed sets are never read here: their names are refused before any file is opened.
test("eval-claims refuses sealed sets by name, seal file or SHA-256", () => {
  const sealed = (e: Error) => e.message === SEALED_MESSAGE;
  for (const s of ["final.jsonl", "final2.jsonl", "final2", "FINAL2.jsonl", "final3.jsonl", "../eval-sets/final2.jsonl", path.resolve("scripts/eval-sets/final2.jsonl")])
    assert.throws(() => refuseSealed(s), sealed, s);
  for (const s of ["validation.jsonl", "test.jsonl"]) assert.doesNotThrow(() => refuseSealed(s), s);
  const tmp = mkdtempSync(path.join(tmpdir(), "tabbat-sealed-"));
  // A seal file beside the set: refused without reading the set (it cannot be read).
  writeFileSync(path.join(tmp, "probe.jsonl"), "{}\n");
  writeFileSync(path.join(tmp, "probe.meta.json"), "{}");
  chmodSync(path.join(tmp, "probe.jsonl"), 0o000);
  assert.throws(() => refuseSealed(path.join(tmp, "probe.jsonl")), sealed);
  // A renamed copy of a sealed set (here a made-up one) is refused by its SHA-256.
  const seals = mkdtempSync(path.join(tmpdir(), "tabbat-seals-"));
  writeFileSync(path.join(tmp, "copy.jsonl"), "made-up sealed text\n");
  writeFileSync(path.join(seals, "x.meta.json"), JSON.stringify({ sha256: createHash("sha256").update("made-up sealed text\n").digest("hex") }));
  assert.throws(() => refuseSealed(path.join(tmp, "copy.jsonl"), seals), sealed);
  writeFileSync(path.join(tmp, "other.jsonl"), "other text\n");
  assert.doesNotThrow(() => refuseSealed(path.join(tmp, "other.jsonl"), seals));
});

test("eval-claims stops on a sealed set before it reads or scores anything", () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "tabbat-sealed-run-"));
  const out = mkdtempSync(path.join(tmpdir(), "tabbat-sealed-out-"));
  writeFileSync(path.join(tmp, "probe.jsonl"), "{}\n");
  writeFileSync(path.join(tmp, "probe.meta.json"), "{}");
  chmodSync(path.join(tmp, "probe.jsonl"), 0o000);
  const r = spawnSync(process.execPath, ["--import", "tsx", "scripts/eval-claims.mts", `--set=${path.join(tmp, "probe.jsonl")}`, `--out=${out}`], { encoding: "utf8", timeout: 60_000 });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /only scripts\/eval-final\.mts may score it/);
  assert.deepEqual(readdirSync(out), [], "nothing was written");
});
