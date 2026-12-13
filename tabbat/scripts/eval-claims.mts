/**
 * Evaluation on (A) the organisers' 300 synthetic claims and (B) our held-out
 * claim-matching sets. Writes docs/evaluation-claims.md and .json.
 *   npm run eval:claims
 * Test-set failures stay hidden unless --show-test-errors is passed (screen
 * only), so that matcher changes cannot be fitted to them.
 * For development: --set=validation.jsonl --out=<folder> never opens the test
 * set and never writes into docs.
 * Sealed sets (final*, or any with a .meta.json seal) are refused: only
 * scripts/eval-final.mts scores them.
 * Runs against a throwaway data directory; demo data is untouched.
 */
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { cpus, tmpdir } from "node:os";
import path from "node:path";
import type { Channel } from "../src/lib/types";
import type { Case } from "./eval-stats";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-eval-claims-"));
delete process.env.TABBAT_EMBEDDINGS_URL;
const SHOW_TEST = process.argv.includes("--show-test-errors");
const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SET = opt("set") ?? "test.jsonl";
const OUT = path.resolve(opt("out") ?? "docs");
// Sealed sets (final*, or with a .meta.json seal) are scored only by eval-final.mts.
(await import("./sealed")).refuseSealed(SET);
if (SET !== "test.jsonl" && OUT === path.resolve("docs")) throw new Error("a development run must not write into docs; give --out=<folder>");

const { LANGS, binaryMetrics, calibration, clusterBootstrap, errorLines, evaluateMatching, makeRandom, matchingMarkdown, mean, pct, points, range, recallAtK, sigmoid, typo: typoWith } = await import("./eval-stats");
const T = await import("../src/lib/tabbat");
const { ClaimMatcher, MATCH_THRESHOLD } = await import("../src/lib/matcher");
const { extractFeatures, score } = await import("../src/lib/triage");
const { normalize } = await import("../src/lib/normalize");
const { CLAIM_CASES } = await import("./eval-data");

const rand = makeRandom(20261203);
const shuffled = <X,>(xs: X[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const typo = (s: string) => typoWith(s, rand);
/** Our assumption, not a measurement: how long a person takes to read one message. */
const SECONDS_PER_READ = 30;

// ---------------------------------------------------------------------------
// A. Organisers' 300 claims

interface Claim { claim_id: string; text: string; label: "true" | "false" | "misleading" | "unverifiable"; language: "en" | "pcm"; channel: string; spread_score: number }
const raw300 = readFileSync(path.resolve("../data/synthetic/misinformation_claims_synthetic.jsonl"), "utf8");
const claims: Claim[] = raw300.trim().split("\n").map((l) => JSON.parse(l));

// The generator (tools/generate_synthetic_data.py) uses nine sentence patterns.
const PATTERNS: [string, RegExp, string][] = [
  ["cancelled, stay at home", /^BREAKING: .* cancelled, stay at home/, "Dem don cancel am for this area, make everybody siddon for house abeg"],
  ["voting moved to next week", /^Voting has been moved/, "They've shifted voting here by seven days, abeg tell others make dem no go out"],
  ["cash for ballot photo", /^Anyone who posts a photo/, "Snap your ballot paper, post am online, dem go give you money"],
  ["low turnout proves rigging", /^Turnout was low/, "People no come out plenty here, so e clear say na rigging"],
  ["one delay, election compromised", /^One delayed delivery/, "Because one delivery come late, the whole election don spoil"],
  ["materials late (observer)", /^Materials for/, "Observer people talk say materials reach two hours late"],
  ["unit opened on time (observer)", /^Polling unit in .* opened/, "According to the observers, voting start on time for that polling unit"],
  ["cousin says problem", /^My cousin says/, "My cousin talk say something dey wrong, but nobody know wetin e be"],
  ["heard something is wrong", /^I heard something/, "I hear say e get as e be, but I no sure wetin happen"],
];
const patternOf = (t: string) => PATTERNS.findIndex(([, re]) => re.test(t));
const CHANNEL: Record<string, Channel> = { whatsapp: "whatsapp", sms: "sms", x_post: "x", facebook: "web", tiktok_caption: "web" };
const rows = claims.map((c) => ({ ...c, pattern: patternOf(c.text), ch: CHANNEL[c.channel], priority: c.label === "false" || c.label === "misleading", isFalse: c.label === "false", s: 0, outcome: "", fc: "", shown: false }));
if (rows.some((r) => r.pattern < 0)) throw new Error("a claim fits none of the nine patterns");

// Matched = the fact-check the matcher found, including AI-drafted entries no person has reviewed;
// shown = a verdict the voter actually sees (unreviewed drafts are withheld and sent to a person).
const draftMatcher = new ClaimMatcher(T.db().state.factChecks);
for (const r of rows) {
  const v = await T.verify(r.text, { channel: r.ch, enqueue: false });
  r.outcome = v.outcome;
  const d = v.factCheck ? undefined : draftMatcher.rank(r.text, 1)[0];
  r.fc = v.factCheck?.id ?? (d?.same && T.isUnreviewedDraft(d.factCheck) ? d.factCheck.id : "");
  r.shown = Boolean(v.factCheck);
  r.s = score(extractFeatures(r.text, [r.ch], 1)).score;
}
const outcomes = ["verified", "altered", "outdated", "factcheck", "unverified"].map((o) => ({ o, all: rows.filter((r) => r.outcome === o).length, by: (["true", "false", "misleading", "unverifiable"] as const).map((l) => rows.filter((r) => r.outcome === o && r.label === l).length) }));

// Triage as "look at this first": score >= 0.5 against two readings of the labels.
type Row = (typeof rows)[number];
type Target = "isFalse" | "priority";
function flagMetrics(rs: Row[], flagged: (r: Row) => boolean, target: Target) {
  const view = (xs: Row[]) => binaryMetrics(xs.map((r) => ({ flag: flagged(r), target: r[target] })));
  const ci = (k: "precision" | "recall" | "f1") => clusterBootstrap(rs, (r) => `${r.pattern}`, (xs) => view(xs)[k]).ci;
  return { ...view(rs), precisionCluster: ci("precision"), recallCluster: ci("recall"), f1Cluster: ci("f1") };
}
const tabbatFlag = (r: Row) => r.s >= 0.5;
const keywordFlag = (r: Row) => /\b(breaking|urgent|share|forward|cancelled|moved|postponed)\b/i.test(r.text);
/** Tabbat minus keyword list on the same resampled patterns. */
const triagePaired = (["isFalse", "priority"] as const).map((t) => {
  const d = (k: "precision" | "recall" | "f1") => {
    const f = (xs: Row[]) => { const v = (g: (r: Row) => boolean) => binaryMetrics(xs.map((r) => ({ flag: g(r), target: r[t] })))[k]; return v(tabbatFlag) - v(keywordFlag); };
    return { diff: f(rows), ci: clusterBootstrap(rows, (r) => `${r.pattern}`, f).ci };
  };
  return { t, precision: d("precision"), recall: d("recall"), f1: d("f1") };
});
const recallAt = (["isFalse", "priority"] as const).flatMap((t) => [50, 100, 150, 200].map((k) => {
  const at = (xs: Row[], rank: (r: Row) => number) => recallAtK(xs.map((r) => ({ s: rank(r), y: r[t] })), k);
  const kw = (r: Row) => (keywordFlag(r) ? 1 : 0);
  // Same workload share in each resample: the first k of 300.
  const diff = (xs: Row[]) => { const kk = Math.round((k / rows.length) * xs.length); const g = (rank: (r: Row) => number) => recallAtK(xs.map((r) => ({ s: rank(r), y: r[t] })), kk); return g((r) => r.s) - g(kw); };
  return { t, k, tabbat: at(rows, (r) => r.s), keyword: at(rows, kw), spread: at(rows, (r) => r.spread_score), random: at(rows, () => 0), diff: { diff: diff(rows), ci: clusterBootstrap(rows, (r) => `${r.pattern}`, diff).ci } };
}));
const triageRows = (["en", "pcm"] as const).flatMap((l) => [
  { l, sys: "Tabbat", ...flagMetrics(rows.filter((r) => r.language === l), tabbatFlag, "isFalse") },
  { l, sys: "Keyword list", ...flagMetrics(rows.filter((r) => r.language === l), keywordFlag, "isFalse") },
]);
const triageAll = (["isFalse", "priority"] as const).flatMap((t) => [
  { t, sys: "Tabbat", ...flagMetrics(rows, tabbatFlag, t) },
  { t, sys: "Keyword list", ...flagMetrics(rows, keywordFlag, t) },
  { t, sys: "Flag everything", ...flagMetrics(rows, () => true, t) },
]);

/** Items read before 80% of targets are found, averaged over 500 random tie orders. */
function readsTo80(rank: (r: Row) => number, target: Target): number {
  const need = Math.ceil(rows.filter((r) => r[target]).length * 0.8);
  return mean(Array.from({ length: 500 }, () => {
    const order = shuffled(rows).sort((a, b) => rank(b) - rank(a));
    let found = 0;
    return order.findIndex((r) => r[target] && ++found >= need) + 1;
  }));
}
const readRows = (["isFalse", "priority"] as const).map((t) => ({ t, tabbat: readsTo80((r) => r.s, t), keyword: readsTo80((r) => (keywordFlag(r) ? 1 : 0), t), spread: readsTo80((r) => r.spread_score, t), random: readsTo80(() => 0, t), need: Math.ceil(rows.filter((r) => r[t]).length * 0.8) }));
const triageCal = calibration(rows.map((r) => ({ p: r.s, y: r.isFalse ? 1 : 0 })));
const perPattern = PATTERNS.map(([name], i) => {
  const rs = rows.filter((r) => r.pattern === i);
  return { name, label: rs[0].label, n: rs.length, distinct: new Set(rs.map((r) => r.text)).size, keyword: rs.filter(keywordFlag).length, flagged: rs.filter(tabbatFlag).length, fc: rs.filter((r) => r.outcome === "factcheck").length, mean: mean(rs.map((r) => r.s)) };
});

// Which fact-check answered which pattern. Judged strictly. Five invented fact-checks were written on
// 11 December 2026 AFTER reading these patterns (src/lib/factchecks-synthetic.ts); a match to the one written
// for a pattern counts as right, but it measures archive coverage plus matching, not generalisation.
const WRITTEN_FOR: Record<number, string> = { 0: "fc-local-cancelled", 1: "fc-local-moved", 2: "fc-ballot-photo-cash", 3: "fc-low-turnout-rigged", 4: "fc-one-delay-compromised" };
const matchPairs = [...new Set(rows.filter((r) => r.fc).map((r) => `${r.pattern}|${r.fc}`))].sort().map((k) => {
  const [p, fc] = k.split("|");
  const rs = rows.filter((r) => r.pattern === +p && r.fc === fc);
  return { pattern: PATTERNS[+p][0], fc, n: rs.length, same: WRITTEN_FOR[+p] === fc ? "Yes: the fact-check written for this pattern" : +p === 1 && fc === "fc-postponed" ? "Close: says voting moved, but in one LGA" : "No: a different claim", example: rs[0].text };
});
const answered = rows.filter((r) => r.fc).length;
const shownVerdicts = rows.filter((r) => r.shown).length;
const closeMatches = matchPairs.filter((m) => m.same.startsWith("Close")).reduce((x, m) => x + m.n, 0);
const rightMatches = matchPairs.filter((m) => m.same.startsWith("Yes")).reduce((x, m) => x + m.n, 0);
/** Rightly no answer: claims labelled true or unverifiable that went to people. */
const rightAbstain = rows.filter((r) => !r.fc && (r.label === "true" || r.label === "unverifiable")).length;

// Robustness: does the "look first" decision survive messy text?
const flagText = (text: string, ch: Channel) => score(extractFeatures(text, [ch], 1)).score >= 0.5;
const VARIANTS: [string, (r: Row) => string][] = [
  ["typos (1 per 25 characters)", (r) => typo(r.text)],
  ["ALL CAPITALS", (r) => r.text.toUpperCase()],
  ["no punctuation", (r) => r.text.replace(/[.,:]/g, "")],
  ["SMS shorthand", (r) => r.text.replace(/\bto\b/g, "2").replace(/\byou\b/g, "u").replace(/\bthe\b/gi, "d").replace(/\bhas been\b/g, "av bin").replace(/\bthat\b/g, "dat").replace(/\bthis\b/g, "dis")],
  ["Pidgin/English rewording (one per pattern)", (r) => PATTERNS[r.pattern][2]],
];
const robust = VARIANTS.map(([name, fn]) => {
  const v = rows.map((r) => ({ r, f: flagText(fn(r), r.ch) }));
  const targets = v.filter((x) => x.r.isFalse);
  const tp = targets.filter((x) => x.f).length, fl = v.filter((x) => x.f).length;
  return { name, f1: binaryMetrics(v.map((x) => ({ flag: x.f, target: x.r.isFalse }))).f1, same: mean(v.map((x) => (x.f === tabbatFlag(x.r) ? 1 : 0))), recall: tp / targets.length, precision: tp / fl };
});

// Grouping: put all 300 through the real queue and count tickets.
for (const r of rows) await T.verify(r.text, { channel: r.ch, enqueue: true });
const tickets = T.queue("open");
const ticketCount = tickets.length;
const queued = rows.filter((r) => r.outcome === "unverified").length;
const seededTickets = tickets.filter((q) => patternOf(q.text) < 0).length;
const ownTickets = ticketCount - seededTickets;

// Baseline: TF-IDF + logistic regression on the four labels, as in the starter notebook.
function lrAccuracy(train: Row[], test: Row[]): number {
  const toks = (t: string) => { const w = t.toLowerCase().match(/[a-z]+/g) ?? []; return [...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)]; };
  const df = new Map<string, number>();
  for (const r of train) for (const k of new Set(toks(r.text))) df.set(k, (df.get(k) ?? 0) + 1);
  const vocab = [...df].filter(([, n]) => n >= 2).map(([k]) => k);
  const ix = new Map(vocab.map((k, i) => [k, i]));
  const vec = (t: string) => {
    const m = new Map<number, number>();
    for (const k of toks(t)) { const i = ix.get(k); if (i !== undefined) m.set(i, (m.get(i) ?? 0) + Math.log((1 + train.length) / (1 + df.get(k)!)) + 1); }
    const n = Math.sqrt([...m.values()].reduce((a, b) => a + b * b, 0)) || 1;
    return [...m].map(([i, v]) => [i, v / n] as const);
  };
  const X = train.map((r) => vec(r.text));
  const models = (["true", "false", "misleading", "unverifiable"] as const).map((l) => {
    const w = new Float64Array(vocab.length); let b = 0;
    for (let ep = 0; ep < 60; ep++) X.forEach((x, i) => {
      const e = sigmoid(x.reduce((a, [j, v]) => a + v * w[j], b)) - (train[i].label === l ? 1 : 0);
      for (const [j, v] of x) w[j] -= 0.5 * e * v;
      b -= 0.1 * e;
    });
    return { l, w, b };
  });
  return mean(test.map((r) => { const x = vec(r.text); const best = models.map((m) => ({ l: m.l, z: x.reduce((a, [j, v]) => a + v * m.w[j], m.b) })).sort((a, b) => b.z - a.z)[0]; return best.l === r.label ? 1 : 0; }));
}
const mixed = shuffled(rows);
const lrRandom = lrAccuracy(mixed.slice(75), mixed.slice(0, 75));
const lrGroup = (() => { let ok = 0; for (let p = 0; p < PATTERNS.length; p++) { const te = rows.filter((r) => r.pattern === p); ok += lrAccuracy(rows.filter((r) => r.pattern !== p), te) * te.length; } return ok / rows.length; })();
const majority = Math.max(...(["true", "false", "misleading", "unverifiable"] as const).map((l) => rows.filter((r) => r.label === l).length)) / rows.length;

// ---------------------------------------------------------------------------
// B. Claim matching: tuning data vs held-out test

const setFile = (f: string) => path.resolve("scripts/eval-sets", f);
const load = (f: string): Case[] => readFileSync(setFile(f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const sha = (f: string) => createHash("sha256").update(readFileSync(setFile(f))).digest("hex");
if (!existsSync(setFile(SET))) throw new Error(`scripts/eval-sets/${SET} is missing`);
const validation = load("validation.jsonl");
const tune: Case[] = [...CLAIM_CASES.map((c, i) => ({ ...c, id: `old-${i}`, kind: c.expect ? "paraphrase" : "related" })), ...validation];
const test = load(SET);
const DEV = SET === "validation.jsonl";

const fcs = T.db().state.factChecks;
const matcher = new ClaimMatcher(fcs);
const rank = (text: string) => { const r = matcher.rank(text, 1)[0]; return { top: r?.factCheck.id ?? null, s: r?.score ?? 0 }; };
const verdict = async (text: string) => (await T.verify(text, { channel: "web", enqueue: false })).factCheck?.id ?? null;
const answer = async (text: string) => {
  const shown = await verdict(text);
  if (shown) return shown;
  const r = matcher.rank(text, 1)[0];
  return r?.same && T.isUnreviewedDraft(r.factCheck) ? r.factCheck.id : null;
};
const { rows: testRows, ...matching } = await evaluateMatching({ rank, answer, verdict, threshold: MATCH_THRESHOLD, archive: fcs.flatMap((f) => [f.claim, ...f.variants.map((v) => v.text)].map((text) => ({ id: f.id, text }))), machine: `${cpus()[0]?.model ?? "unknown"}, Node ${process.version}` }, tune, test);

const valRows = [];
for (const c of validation) valRows.push({ ...c, ...rank(c.text), answer: await answer(c.text) });
const valErrors = errorLines(valRows);
const worst = valErrors.filter((e) => e.includes("expected no match"));
const missed = valErrors.filter((e) => !e.includes("expected no match"));

// Sealed sets: totals only, from the saved runs of eval-final.mts. final2 is the clean one (run once);
// the first set was run a second time after the matcher changed, so only its first run was clean.
type FinalRun = { generatedAt: string; firstRunAt?: string; runs: number; finalSet: boolean; matching: { systems: { name: string; n: number; precision: number | null; recall: number | null; f1: number; abstention: number }[] } };
const readFinal = (f: string) => (existsSync(path.join(OUT, f)) ? (JSON.parse(readFileSync(path.join(OUT, f), "utf8")) as FinalRun) : null);
const final = readFinal("evaluation-final.json");
const final2 = readFinal("evaluation-final2.json");
const final3 = readFinal("evaluation-final3.json");
const final4 = readFinal("evaluation-final4.json");
const runNote = (r: FinalRun) => (r.runs > 1 ? ` Run ${r.runs}; first run ${(r.firstRunAt ?? "").slice(0, 10)}. **Only the first run was a clean test:** the matcher was changed after its totals were known.` : " Run once.");
const finalTable = (r: FinalRun) => `| System | Texts | Precision | Recall | F1 | No answer |
|---|---:|---:|---:|---:|---:|
${r.matching.systems.map((x) => `| ${x.name} | ${x.n} | ${pct(x.precision)} | ${pct(x.recall)} | ${pct(x.f1)} | ${pct(x.abstention)} |`).join("\n")}`;

// ---------------------------------------------------------------------------
// Report

const label = { isFalse: "labelled false", priority: "labelled false or misleading" } as const;
const mins = (reads: number) => ((reads * SECONDS_PER_READ) / 60).toFixed(0);
const triageVerdict = (() => {
  const x = readRows[0];
  const d = Math.round(x.tabbat) - Math.round(x.keyword);
  return d > 0 ? `**Tabbat loses to the keyword list here:** it needs ${Math.round(x.tabbat)} messages to find 80% of the claims labelled false; the keyword list needs ${Math.round(x.keyword)}.` : d < 0 ? `Tabbat needs ${Math.round(x.tabbat)} messages to find 80% of the claims labelled false; the keyword list needs ${Math.round(x.keyword)}.` : `Tabbat and the keyword list tie: both need ${Math.round(x.tabbat)} messages to find 80% of the claims labelled false.`;
})();
const md = `# Evaluation on the organisers' claims and a held-out matching set

Generated by \`npm run eval:claims\` on ${new Date().toISOString().slice(0, 10)}. All data is **synthetic**.
No real users or reviewers took part. Times for people are **simulated**. Only computer time is measured.
The test wording in Part B is **AI-drafted and has not been checked by native speakers**.
${DEV ? "\n**Development run on the open validation set. Do not quote Part B.**\n" : ""}
## Summary

- **Pidgin:** the organisers' 105 texts labelled \`pcm\` are in fact **English**. They do not test Pidgin.
- **Organisers' texts:** ${rows.length} messages from ${PATTERNS.length} patterns. Tabbat matched ${answered} to the archive: ${rightMatches} right, ${closeMatches} close, ${answered - rightMatches - closeMatches} wrong. **This is coverage, not skill:** five fact-checks were written for these patterns after reading this data. Only ${shownVerdicts} were shown to the voter as a verdict; the rest matched AI-drafted fact-checks that no person has reviewed, so they went to a person. It sent ${queued} to people; ${rightAbstain} of those are labelled true or unverifiable, where no answer is right.
- **Reading order:** ${triageVerdict}
- **Claim matching (${DEV ? "validation, open" : "older test set, no longer held out: its errors have been read"}):** precision ${pct(matching.systems[0].precision)}, recall ${pct(matching.systems[0].recall)}, F1 ${pct(matching.systems[0].f1)} on ${matching.n} texts. Recall by language: ${matching.perLang.map((l) => `${l.l} ${pct(l.recall)}`).join(", ")}.
- **Denials wrongly matched:** ${matching.denials.written.matched} of ${matching.denials.written.n}.
- **Fourth sealed set (final4), what the voter sees:** ${final4?.finalSet ? `precision ${pct(final4.matching.systems[0].precision)}, recall ${pct(final4.matching.systems[0].recall)}, run ${final4.runs}${final4.runs > 1 ? ", not a clean test" : ", clean"} (see Part C).` : "not run yet (see Part C)."}
- **Third sealed set (final3), matching before the review rule:** ${final3?.finalSet ? `precision ${pct(final3.matching.systems[0].precision)}, recall ${pct(final3.matching.systems[0].recall)}, run ${final3.runs}${final3.runs > 1 ? ", not a clean test" : ", clean"} (see Part C).` : "not run yet (see Part C)."}
- **Second sealed set (final2):** ${final2?.finalSet ? `precision ${pct(final2.matching.systems[0].precision)}, recall ${pct(final2.matching.systems[0].recall)}, run ${final2.runs}${final2.runs > 1 ? ", not a clean test" : ", clean"} (see Part C).` : "not run yet (see Part C)."}
- **First sealed set:** ${final?.finalSet ? `precision ${pct(final.matching.systems[0].precision)}, recall ${pct(final.matching.systems[0].recall)}, run ${final.runs}${final.runs > 1 ? ", not a clean test" : ""} (see Part C).` : "not run yet (see Part C)."}

## Part A. The organisers' 300 claims

### What the data can and cannot show

- The file labels each claim true, false, misleading or unverifiable. **Tabbat does not give those answers.** It says whether a message is signed, matches a published fact-check, or goes to people. So we do not report "accuracy" on the four labels.
- We use the labels in three ways: (1) none of the 300 is signed, so none may be called official or altered; (2) a *true* claim must not be answered with a "false" fact-check; (3) \`false\` stands in for "people should look at this first". Use (3) is our own assumption. As a second reading we also try false + misleading.
- Triage never hides a message. It only sets the reading order.
- The 300 claims come from only **9 sentence patterns** (${new Set(rows.map((r) => r.text)).size} different texts). Treat every result as 9 examples, not 300.
- All ${rows.filter((r) => r.language === "pcm").length} claims marked \`pcm\` are written in **English**: this program checks that each one fits one of the nine English sentences. The language tag was assigned at random by the generator. So the \`pcm\` row below is **not a test of Pidgin**. Hausa, Yorùbá and Igbo are absent.
- Channels: \`facebook\` and \`tiktok_caption\` are counted as web. \`spread_score\` is random in the generator; we use it only as a baseline.

### What Tabbat answered

| Answer | All | true | false | misleading | unverifiable |
|---|---:|---:|---:|---:|---:|
${outcomes.map((x) => `| ${x.o} | ${x.all} | ${x.by.join(" | ")} |`).join("\n")}

Abstention (no answer, sent to people): **${pct(queued / rows.length)}**.

### Each sentence pattern

Each row is really one example, so no ranges are given.

| Pattern | Label | Claims | Different texts | Tabbat flags "look first" | Keyword list flags | Answered from archive | Mean score |
|---|---|---:|---:|---:|---:|---:|---:|
${perPattern.map((p) => `| ${p.name} | ${p.label} | ${p.n} | ${p.distinct} | ${p.flagged} | ${p.keyword} | ${p.fc} | ${p.mean.toFixed(2)} |`).join("\n")}

### Were the archive answers right?

| Pattern | Fact-check used | Claims | Same claim? | Example |
|---|---|---:|---|---|
${matchPairs.map((m) => `| ${m.pattern} | ${m.fc} | ${m.n} | ${m.same} | ${m.example} |`).join("\n")}

We judged this ourselves. Of ${answered} archive answers, **${rightMatches} matched the fact-check written for that pattern, ${closeMatches} were close and ${answered - rightMatches - closeMatches} were wrong**. ${outcomes[3].by[1]} of the ${answered} landed on claims the organisers label false. Match precision here is ${answered ? pct(rightMatches / answered) : "n/a"} if we are strict and ${answered ? pct((rightMatches + closeMatches) / answered) : "n/a"} if we accept close matches. **This is coverage, not skill:** those fact-checks were written after reading these patterns.${closeMatches ? `\n\nThe archive's "postponed" fact-check is about the *presidential* election. "Voting has been moved to next week in <one LGA>" is a narrower claim. A match is close in topic, but it is not proof about that LGA.` : ""}

### Triage: precision and recall (score ≥ 0.5)

The ranges redraw whole patterns, because texts from one pattern are copies. With 9 patterns they are very wide. Draws with no flag or no target are left out; "n/a" means too few draws were left. A range like "100 to 100%" only means no pattern in this small set broke the rule. It is not proof of a perfect result.

| Data | System | Precision (grouped 95%) | Recall (grouped 95%) | F1 (grouped 95%) |
|---|---|---:|---:|---:|
${triageAll.map((x) => `| All, target: ${label[x.t]} | ${x.sys} | ${pct(x.precision)} (${range(x.precisionCluster)}) | ${pct(x.recall)} (${range(x.recallCluster)}) | ${pct(x.f1)} (${range(x.f1Cluster)}) |`).join("\n")}
${triageRows.map((x) => `| tag \`${x.l}\` (${x.n} claims, all English text), target: labelled false | ${x.sys} | ${pct(x.precision)} (${range(x.precisionCluster)}) | ${pct(x.recall)} (${range(x.recallCluster)}) | ${pct(x.f1)} (${range(x.f1Cluster)}) |`).join("\n")}

Tabbat minus keyword list, in percentage points (paired, grouped 95%): ${triagePaired.map((p) => `${label[p.t]}: recall ${points(p.recall)}, precision ${points(p.precision)}, F1 ${points(p.f1)}`).join("; ")}.

The keyword list was written after seeing the patterns, so it is a generous baseline.

### Same workload: targets found in the first messages read

This is the fairest comparison, because both systems get the same reading time. Ties count as random order.

| Target | Messages read | Tabbat | Keyword list | Tabbat minus keyword (grouped 95%) | Highest spread | Random |
|---|---:|---:|---:|---:|---:|---:|
${recallAt.map((x) => `| ${label[x.t]} | ${x.k} | ${pct(x.tabbat)} | ${pct(x.keyword)} | ${points(x.diff)} | ${pct(x.spread)} | ${pct(x.random)} |`).join("\n")}

${triageVerdict}

### Reading saved (simulated)

Messages read before finding 80% of the targets. Ties are put in random order, averaged over 500 runs.

| Target | Tabbat | Keyword list | Highest spread first | Random order | Least possible |
|---|---:|---:|---:|---:|---:|
${readRows.map((r) => `| ${label[r.t]} | **${r.tabbat.toFixed(0)}** | ${r.keyword.toFixed(0)} | ${r.spread.toFixed(0)} | ${r.random.toFixed(0)} | ${r.need} |`).join("\n")}

Reading saved against random order: **${pct(1 - readRows[0].tabbat / readRows[0].random)}** (false), **${pct(1 - readRows[1].tabbat / readRows[1].random)}** (false + misleading).

**Simulated time** (we assume ${SECONDS_PER_READ} seconds per message; nobody was timed): to find 80% of claims labelled false, Tabbat ${mins(readRows[0].tabbat)} minutes, keyword list ${mins(readRows[0].keyword)}, random order ${mins(readRows[0].random)}. **Measured time for people: none.** Measured computer time is in Part B.

Grouping: the ${queued} unanswered messages became **${ownTickets} tickets** in the real queue. The data repeats itself heavily, so real traffic would group less.

### Calibration of the triage score (target: labelled false)

Expected calibration error **${triageCal.ece.toFixed(3)}**, Brier score **${triageCal.brier.toFixed(3)}** (0 is best; always giving the base rate scores ${triageCal.baseBrier.toFixed(3)}). The score comes from a logistic model (no rule lifts scores since 12 Dec 2026) trained on other data, the triage development set. **It is a ranking, not a probability.**

| Score | Claims | Mean score | Share labelled false |
|---|---:|---:|---:|
${triageCal.bins.map((b) => `| ${b.bin} | ${b.n} | ${b.p.toFixed(2)} | ${pct(b.y)} |`).join("\n")}

### Robustness of the "look first" decision (target: labelled false)

| Change to the text | Same decision | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| none | 100.0% | ${pct(triageAll[0].precision)} | ${pct(triageAll[0].recall)} | ${pct(triageAll[0].f1)} |
${robust.map((r) => `| ${r.name} | ${pct(r.same)} | ${pct(r.precision)} | ${pct(r.recall)} | ${pct(r.f1)} |`).join("\n")}

The rewordings drop the place names and were written by us, one per pattern, so that last row is 9 sentences.

### Why we did not train a true/false classifier

| Starter-notebook style classifier (TF-IDF + logistic regression, 4 labels) | Accuracy |
|---|---:|
| Always guess the biggest label | ${pct(majority)} |
| Random split (same patterns in training and test) | ${pct(lrRandom)} |
| Leave one whole pattern out | ${pct(lrGroup)} |

The gap shows that a random split measures memory of the 9 patterns, not skill.

## Part B. Claim matching with separate tuning and test data

- **Tuning data (${tune.length}):** our old ${CLAIM_CASES.length} cases, plus a validation set of ${validation.length}.
- **Test data (${test.length}${DEV ? ", here the validation set itself" : ""}):** new wording, ${LANGS.map((l) => `${test.filter((c) => c.lang === l).length} ${l}`).join(", ")}. ${DEV ? "Open while the matcher was changed." : "Nobody may fit the matcher to these texts. But the totals were published before later matcher changes, so this set is no longer perfectly fresh. Part C is the cleaner test."} An AI agent drafted both new sets from the English claims only, without seeing the matcher, archive variants or old cases.
- SHA-256: validation \`${sha("validation.jsonl")}\`, ${SET.replace(".jsonl", "")} \`${sha(SET)}\`.
- Threshold rule: lowest value with at least 90% precision on tuning data. Result: **${matching.tunedThreshold.met ? matching.tunedThreshold.th : "no threshold reaches 90%"}**. The app uses ${MATCH_THRESHOLD}.

${matchingMarkdown({ ...matching, rows: [] })}
### Failure cases

From the validation set (the test set stays unread while we improve the matcher). ${valErrors.length} errors: ${worst.length} matches that should not happen, ${missed.length} missed or mixed up.

Matches that should not happen:

${worst.slice(0, 15).join("\n") || "None."}

Missed or mixed up (first 15):

${missed.slice(0, 15).join("\n") || "None."}

## Part C. Sealed sets

### Fourth sealed set (final4)

${final4 ? `\`scripts/eval-final.mts --set=final4\`, ${final4.generatedAt.slice(0, 10)}.${runNote(final4)} Scored what the voter is shown (unreviewed AI drafts withheld). Full tables and how to read them: \`evaluation-final4.md\`.

${finalTable(final4)}` : "Not run yet. It will be run once. Results are blank on purpose."}

### Third sealed set (final3)

${final3 ? `\`scripts/eval-final.mts --set=final3\`, ${final3.generatedAt.slice(0, 10)}.${runNote(final3)}${final3.finalSet ? "" : " **Development run, not the final set.**"} Full tables and how to read them: \`evaluation-final3.md\`.

${finalTable(final3)}` : "Not run yet. It will be run once. Results are blank on purpose."}

### Second sealed set (final2)

${final2 ? `\`scripts/eval-final.mts --set=final2\`, ${final2.generatedAt.slice(0, 10)}.${runNote(final2)}${final2.finalSet ? "" : " **Development run, not the final set.**"} Full tables: \`evaluation-final2.md\`.

${finalTable(final2)}` : "Not run yet. It will be run once. Results are blank on purpose."}

### First sealed set (final)

${final ? `\`scripts/eval-final.mts\`, ${final.generatedAt.slice(0, 10)}.${runNote(final)}${final.finalSet ? "" : " **Development run, not the final set.**"} Full tables: \`evaluation-final.md\`.

${finalTable(final)}` : `Not run yet. It will be run once, after the matcher is finished. Results are blank on purpose.

| System | Texts | Precision | Recall | F1 | No answer |
|---|---:|---:|---:|---:|---:|
| Tabbat | | | | | |`}

## Not checked

- No real messages, users, reviewers or timed people.
- No native speaker has confirmed the wording (see \`language-review.md\`).
- No embedding service, web server, phone network or real election load.
`;
writeFileSync(path.join(OUT, "evaluation-claims.md"), md);
writeFileSync(path.join(OUT, "evaluation-claims.json"), JSON.stringify({ generatedAt: new Date().toISOString(), synthetic: true, developmentRun: DEV, organiserClaims: { n: rows.length, answered, close: closeMatches, patterns: PATTERNS.length, pcmTextsAreEnglish: rows.filter((r) => r.language === "pcm").length, outcomes, matchPairs, triageAll, triageRows, triagePaired, recallAt, reads: readRows, simulatedSecondsPerRead: SECONDS_PER_READ, tickets: ownTickets, queued, calibration: triageCal, robust, perPattern, classifier: { majority, randomSplit: lrRandom, leavePatternOut: lrGroup } }, matching: { ...matching, sha256: { validation: sha("validation.jsonl"), test: SET === "test.jsonl" ? sha(SET) : null } } }, null, 2) + "\n");
console.log(md);
if (SHOW_TEST) console.log(`Test-set errors (screen only):\n\n${errorLines(testRows).join("\n")}`);
