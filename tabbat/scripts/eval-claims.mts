/**
 * Evaluation on (A) the organisers' 300 synthetic claims and (B) our held-out
 * claim-matching sets. Writes docs/evaluation-claims.md and .json.
 *   npm run eval:claims
 * Test-set failures stay hidden unless --show-test-errors is passed, so that
 * matcher changes cannot be fitted to them.
 * Runs against a throwaway data directory; demo data is untouched.
 */
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Channel, Lang } from "../src/lib/types";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-eval-claims-"));
delete process.env.TABBAT_EMBEDDINGS_URL;
const SHOW_TEST = process.argv.includes("--show-test-errors");

const T = await import("../src/lib/tabbat");
const { ClaimMatcher, MATCH_THRESHOLD } = await import("../src/lib/matcher");
const { extractFeatures, score } = await import("../src/lib/triage");
const { normalize } = await import("../src/lib/normalize");
const { CLAIM_CASES } = await import("./eval-data");

let seed = 20261203;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const shuffled = <X,>(xs: X[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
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
const pct = (x: number) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "n/a");
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
function wilson(k: number, n: number): string {
  if (!n) return "n/a";
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const m = (p + (z * z) / (2 * n)) / d, w = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return `${((m - w) * 100).toFixed(0)}–${((m + w) * 100).toFixed(0)}%`;
}
/** Expected calibration error over ten equal-width bins, with the bin table. */
function calibration(rows: { p: number; y: number }[]) {
  const bins = Array.from({ length: 10 }, (_, i) => rows.filter((r) => Math.min(9, Math.floor(r.p * 10)) === i));
  const ece = bins.reduce((a, b) => a + (b.length / Math.max(1, rows.length)) * Math.abs(mean(b.map((r) => r.p)) - mean(b.map((r) => r.y))), 0);
  return { ece, brier: mean(rows.map((r) => (r.p - r.y) ** 2)), bins: bins.map((b, i) => ({ bin: `${i / 10}–${(i + 1) / 10}`, n: b.length, p: mean(b.map((r) => r.p)), y: mean(b.map((r) => r.y)) })).filter((b) => b.n) };
}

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
const rows = claims.map((c) => ({ ...c, pattern: patternOf(c.text), ch: CHANNEL[c.channel], priority: c.label === "false" || c.label === "misleading", isFalse: c.label === "false", s: 0, outcome: "", fc: "" }));
if (rows.some((r) => r.pattern < 0)) throw new Error("a claim fits none of the nine patterns");

for (const r of rows) {
  const v = await T.verify(r.text, { channel: r.ch, enqueue: false });
  r.outcome = v.outcome;
  r.fc = v.factCheck?.id ?? "";
  r.s = score(extractFeatures(r.text, [r.ch], 1)).score;
}
const outcomes = ["verified", "altered", "outdated", "factcheck", "unverified"].map((o) => ({ o, all: rows.filter((r) => r.outcome === o).length, by: (["true", "false", "misleading", "unverifiable"] as const).map((l) => rows.filter((r) => r.outcome === o && r.label === l).length) }));

// Triage as "look at this first": score >= 0.5 against two readings of the labels.
type Row = (typeof rows)[number];
type Target = "isFalse" | "priority";
function flagMetrics(rs: Row[], flagged: (r: Row) => boolean, target: Target) {
  const tp = rs.filter((r) => flagged(r) && r[target]).length, fp = rs.filter((r) => flagged(r) && !r[target]).length, fn = rs.filter((r) => !flagged(r) && r[target]).length;
  return { n: rs.length, tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn) };
}
const tabbatFlag = (r: Row) => r.s >= 0.5;
const keywordFlag = (r: Row) => /\b(breaking|urgent|share|forward|cancelled|moved|postponed)\b/i.test(r.text);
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
  return { name, label: rs[0].label, n: rs.length, flagged: rs.filter(tabbatFlag).length, fc: rs.filter((r) => r.outcome === "factcheck").length, mean: mean(rs.map((r) => r.s)) };
});

// Which fact-check answered which pattern. Judged strictly: no pattern states an archived claim in full.
const matchPairs = [...new Set(rows.filter((r) => r.fc).map((r) => `${r.pattern}|${r.fc}`))].sort().map((k) => {
  const [p, fc] = k.split("|");
  const rs = rows.filter((r) => r.pattern === +p && r.fc === fc);
  return { pattern: PATTERNS[+p][0], fc, n: rs.length, same: +p === 1 && fc === "fc-postponed" ? "Close: says voting moved, but in one LGA" : "No: a different claim", example: rs[0].text };
});
const answered = rows.filter((r) => r.fc).length;
const closeMatches = matchPairs.filter((m) => m.same.startsWith("Close")).reduce((x, m) => x + m.n, 0);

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
  return { name, same: mean(v.map((x) => (x.f === tabbatFlag(x.r) ? 1 : 0))), recall: tp / targets.length, precision: tp / fl };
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

interface Case { id: string; lang: Lang; expect: string | null; kind: string; text: string }
const setFile = (f: string) => path.resolve("scripts/eval-sets", f);
const load = (f: string): Case[] => readFileSync(setFile(f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const sha = (f: string) => createHash("sha256").update(readFileSync(setFile(f))).digest("hex");
if (!existsSync(setFile("test.jsonl"))) throw new Error("scripts/eval-sets/test.jsonl is missing");
const tune: Case[] = [...CLAIM_CASES.map((c, i) => ({ ...c, id: `old-${i}`, kind: c.expect ? "paraphrase" : "related" })), ...load("validation.jsonl")];
const test = load("test.jsonl");

const matcher = new ClaimMatcher(T.db().state.factChecks);
const archive = T.db().state.factChecks.flatMap((f) => [f.claim, ...f.variants.map((v) => v.text)].map((t) => ({ id: f.id, t: normalize(t), w: new Set(normalize(t).split(" ")) })));
type Scored = Case & { top: string | null; s: number };
const viaTabbat = (c: Case): Scored => { const r = matcher.rank(c.text, 1)[0]; return { ...c, top: r?.factCheck.id ?? null, s: r?.score ?? 0 }; };
const viaExact = (c: Case): Scored => { const n = normalize(c.text); const a = archive.find((x) => x.t === n); return { ...c, top: a?.id ?? null, s: a ? 1 : 0 }; };
const viaWords = (c: Case): Scored => {
  const w = new Set(normalize(c.text).split(" "));
  const b = archive.map((a) => { const i = [...w].filter((x) => a.w.has(x)).length; return { id: a.id, s: i / (w.size + a.w.size - i) }; }).sort((x, y) => y.s - x.s)[0];
  return { ...c, top: b.id, s: b.s };
};
function match(rs: Scored[], th: number) {
  let tp = 0, fp = 0, fn = 0, abstain = 0;
  for (const c of rs) {
    const p = c.s >= th ? c.top : null;
    if (!p) abstain++;
    if (c.expect) { if (p === c.expect) tp++; else { fn++; if (p) fp++; } } else if (p) fp++;
  }
  const precision = tp / (tp + fp), recall = tp / (tp + fn);
  return { n: rs.length, tp, fp, fn, precision, recall, abstention: abstain / rs.length, f1: (2 * tp) / (2 * tp + fp + fn) };
}
/** Same rule for every system: lowest threshold with precision >= 90% on the tuning data. */
function pickThreshold(rs: Scored[]): number | null {
  for (let th = 0.1; th <= 0.9; th += 0.01) { const m = match(rs, th); if (m.tp && m.precision >= 0.9) return Math.round(th * 100) / 100; }
  return null;
}
const tuneT = tune.map(viaTabbat), testT = test.map(viaTabbat);
const tunedTh = pickThreshold(tuneT);
const wordsTh = pickThreshold(tune.map(viaWords));
const LANGS: Lang[] = ["en", "pcm", "ha", "yo", "ig"];
const systems = [
  { name: `Tabbat, threshold in the app (${MATCH_THRESHOLD})`, rs: testT, th: MATCH_THRESHOLD },
  ...(tunedTh ? [{ name: `Tabbat, threshold re-tuned on tuning data (${tunedTh})`, rs: testT, th: tunedTh }] : []),
  { name: "Baseline: exact text match", rs: test.map(viaExact), th: 0.5 },
  ...(wordsTh ? [{ name: `Baseline: word overlap (tuned, ${wordsTh})`, rs: test.map(viaWords), th: wordsTh }] : []),
].map((x) => ({ ...x, m: match(x.rs, x.th) }));
const perLang = LANGS.map((l) => ({ l, ...match(testT.filter((c) => c.lang === l), MATCH_THRESHOLD) }));
const KINDS = ["paraphrase", "informal", "code-switch", "unaccented", "negated", "related", "other"];
const perKind = KINDS.map((k) => {
  const rs = testT.filter((c) => c.kind === k);
  return { k, n: rs.length, positive: rs[0]?.expect != null, right: rs.filter((c) => c.expect && c.s >= MATCH_THRESHOLD && c.top === c.expect).length, wrong: rs.filter((c) => c.s >= MATCH_THRESHOLD && c.top !== c.expect).length };
});
const yoKinds = ["paraphrase", "informal", "code-switch", "unaccented"].map((k) => { const rs = testT.filter((c) => c.lang === "yo" && c.kind === k); return { k, n: rs.length, right: rs.filter((c) => c.s >= MATCH_THRESHOLD && c.top === c.expect).length }; });
const testTypos = match(test.map((c) => viaTabbat({ ...c, text: typo(c.text) })), MATCH_THRESHOLD);

// Cosine scores are not probabilities: fit a one-variable logistic on tuning data, check it on test data.
const ok = (c: Scored) => (c.expect !== null && c.top === c.expect ? 1 : 0);
let a = 1, b0 = 0;
for (let i = 0; i < 20000; i++) {
  let ga = 0, gb = 0;
  for (const c of tuneT) { const e = sigmoid(a * c.s + b0) - ok(c); ga += e * c.s; gb += e; }
  a -= (2 * ga) / tuneT.length; b0 -= (2 * gb) / tuneT.length;
}
const calRaw = calibration(testT.map((c) => ({ p: Math.min(1, c.s), y: ok(c) })));
const calFit = calibration(testT.map((c) => ({ p: sigmoid(a * c.s + b0), y: ok(c) })));

const errors = (rs: Scored[]) => rs.filter((c) => (c.s >= MATCH_THRESHOLD ? c.top : null) !== c.expect).map((c) => `- [${c.lang}, ${c.kind}] expected ${c.expect ?? "no match"}, got ${c.s >= MATCH_THRESHOLD ? c.top : "no answer"} (${c.s.toFixed(2)}): “${c.text}”`);
const valErrors = errors(tuneT.filter((c) => c.id.startsWith("val-")));
const worst = valErrors.filter((e) => e.includes("expected no match"));
const missed = valErrors.filter((e) => !e.includes("expected no match"));

// ---------------------------------------------------------------------------
// Report

const label = { isFalse: "labelled false", priority: "labelled false or misleading" } as const;
const md = `# Evaluation on the organisers' claims and a held-out matching set

Generated by \`npm run eval:claims\` on ${new Date().toISOString().slice(0, 10)}. All data is **synthetic**.
No real users or reviewers took part. "Time saved" counts messages read; it does not measure people.
The test wording in Part B is **AI-drafted and has not been checked by native speakers**.

## Part A. The organisers' 300 claims

### What the data can and cannot show

- The file labels each claim true, false, misleading or unverifiable. **Tabbat does not give those answers.** It says whether a message is signed, matches a published fact-check, or goes to people. So we do not report "accuracy" on the four labels.
- We use the labels in three ways: (1) none of the 300 is signed, so none may be called official or altered; (2) a *true* claim must not be answered with a "false" fact-check; (3) \`false\` stands in for "people should look at this first". Use (3) is our own assumption. As a second reading we also try false + misleading.
- Triage never hides a message. It only sets the reading order.
- The 300 claims come from only **9 sentence patterns** (${new Set(rows.map((r) => r.text)).size} different texts). Treat every result as 9 examples, not 300.
- All 105 claims marked \`pcm\` are written in **English**. The language tag was assigned at random by the generator. So the \`pcm\` row below is **not a test of Pidgin**. Hausa, Yorùbá and Igbo are absent.
- Channels: \`facebook\` and \`tiktok_caption\` are counted as web. \`spread_score\` is random in the generator; we use it only as a baseline.

### What Tabbat answered

| Answer | All | true | false | misleading | unverifiable |
|---|---:|---:|---:|---:|---:|
${outcomes.map((x) => `| ${x.o} | ${x.all} | ${x.by.join(" | ")} |`).join("\n")}

Abstention (no answer, sent to people): **${pct(queued / rows.length)}**.

### Each sentence pattern

| Pattern | Label | Claims | Flagged "look first" | Answered from archive | Mean score |
|---|---|---:|---:|---:|---:|
${perPattern.map((p) => `| ${p.name} | ${p.label} | ${p.n} | ${p.flagged} | ${p.fc} | ${p.mean.toFixed(2)} |`).join("\n")}

### Were the archive answers right?

| Pattern | Fact-check used | Claims | Same claim? | Example |
|---|---|---:|---|---|
${matchPairs.map((m) => `| ${m.pattern} | ${m.fc} | ${m.n} | ${m.same} | ${m.example} |`).join("\n")}

We judged this ourselves. Of ${answered} archive answers, **${closeMatches} were close and ${answered - closeMatches} were wrong**. All ${answered} landed on claims the organisers label false, but that does not make the explanation right. Match precision here is ${pct(closeMatches / answered)} if we accept close matches and **0%** if we are strict.

The archive's "postponed" fact-check is about the *presidential* election. "Voting has been moved to next week in <one LGA>" is a narrower claim. A match is close in topic, but it is not proof about that LGA.

### Triage: precision and recall (score ≥ 0.5)

| Data | System | Precision | Recall |
|---|---|---:|---:|
${triageAll.map((x) => `| All, target: ${label[x.t]} | ${x.sys} | ${pct(x.precision)} | ${pct(x.recall)} |`).join("\n")}
${triageRows.map((x) => `| tag \`${x.l}\` (${x.n} claims, all English text), target: labelled false | ${x.sys} | ${pct(x.precision)} | ${pct(x.recall)} |`).join("\n")}

The keyword list was written after seeing the patterns, so it is a generous baseline. It equals Tabbat on these flags.

### Reading saved (simulated)

Messages read before finding 80% of the targets. Ties are put in random order, averaged over 500 runs.

| Target | Tabbat | Keyword list | Highest spread first | Random order | Least possible |
|---|---:|---:|---:|---:|---:|
${readRows.map((r) => `| ${label[r.t]} | **${r.tabbat.toFixed(0)}** | ${r.keyword.toFixed(0)} | ${r.spread.toFixed(0)} | ${r.random.toFixed(0)} | ${r.need} |`).join("\n")}

Reading saved against random order: **${pct(1 - readRows[0].tabbat / readRows[0].random)}** (false), **${pct(1 - readRows[1].tabbat / readRows[1].random)}** (false + misleading).

Grouping: the ${queued} unanswered messages became **${ownTickets} tickets** in the real queue. The data repeats itself heavily, so real traffic would group less.

### Calibration of the triage score (target: labelled false)

Expected calibration error **${triageCal.ece.toFixed(3)}**, Brier score **${triageCal.brier.toFixed(3)}** (0 is best). The score is a ranking, not a probability.

| Score | Claims | Mean score | Share labelled false |
|---|---:|---:|---:|
${triageCal.bins.map((b) => `| ${b.bin} | ${b.n} | ${b.p.toFixed(2)} | ${pct(b.y)} |`).join("\n")}

### Robustness of the "look first" decision (target: labelled false)

| Change to the text | Same decision | Precision | Recall |
|---|---:|---:|---:|
| none | 100.0% | ${pct(triageAll[0].precision)} | ${pct(triageAll[0].recall)} |
${robust.map((r) => `| ${r.name} | ${pct(r.same)} | ${pct(r.precision)} | ${pct(r.recall)} |`).join("\n")}

The rewordings drop the place names and were written by us, one per pattern, so that last row is 9 sentences.

### Why we did not train a true/false classifier

| Starter-notebook style classifier (TF-IDF + logistic regression, 4 labels) | Accuracy |
|---|---:|
| Always guess the biggest label | ${pct(majority)} |
| Random split (same patterns in training and test) | ${pct(lrRandom)} |
| Leave one whole pattern out | ${pct(lrGroup)} |

The gap shows that a random split measures memory of the 9 patterns, not skill.

## Part B. Claim matching with separate tuning and test data

- **Tuning data (${tune.length}):** our old ${CLAIM_CASES.length} cases, which set the 0.28 threshold, plus a new validation set of ${load("validation.jsonl").length}.
- **Test data (${test.length}):** new wording, ${LANGS.map((l) => `${test.filter((c) => c.lang === l).length} ${l}`).join(", ")}. Never used to tune. An AI agent drafted both new sets from the English claims only, without seeing the matcher, archive variants or old cases.
- SHA-256: validation \`${sha("validation.jsonl")}\`, test \`${sha("test.jsonl")}\`.
- Threshold rule: lowest value with at least 90% precision on tuning data. Result: **${tunedTh ?? "no threshold reaches 90%"}**. The app uses ${MATCH_THRESHOLD}.

### Test results

| System | Precision | Recall | F1 | No answer |
|---|---:|---:|---:|---:|
${systems.map((x) => `| ${x.name} | ${pct(x.m.precision)} | ${pct(x.m.recall)} | ${pct(x.m.f1)} | ${pct(x.m.abstention)} |`).join("\n")}
| Tabbat (${MATCH_THRESHOLD}) with scripted typos | ${pct(testTypos.precision)} | ${pct(testTypos.recall)} | ${pct(testTypos.f1)} | ${pct(testTypos.abstention)} |
${wordsTh ? "" : "\nThe word-overlap baseline never reached 90% precision on tuning data, so it has no row.\n"}
### By language (threshold ${MATCH_THRESHOLD})

| Language | Cases | Precision (95% range) | Recall (95% range) | No answer |
|---|---:|---:|---:|---:|
${perLang.map((r) => `| ${r.l} | ${r.n} | ${pct(r.precision)} (${wilson(r.tp, r.tp + r.fp)}) | ${pct(r.recall)} (${wilson(r.tp, r.tp + r.fn)}) | ${pct(r.abstention)} |`).join("\n")}

### By kind of text

| Kind | Cases | Right match | Wrong match |
|---|---:|---:|---:|
${perKind.map((r) => `| ${r.k} ${r.positive ? "(should match)" : "(should not match)"} | ${r.n} | ${r.positive ? `${r.right} (${pct(r.right / r.n)})` : "n/a"} | ${r.wrong} |`).join("\n")}

"Negated" means a message that correctly denies a false claim. A match there is serious: it can make a true correction look false.

Yorùbá recall: ${yoKinds.map((r) => `${r.k} ${r.right} of ${r.n}`).join(", ")}.

### Calibration of the match score (test data)

| Score used as a probability | Calibration error | Brier |
|---|---:|---:|
| Raw similarity | ${calRaw.ece.toFixed(3)} | ${calRaw.brier.toFixed(3)} |
| Logistic fit on tuning data (slope ${a.toFixed(2)}, offset ${b0.toFixed(2)}) | ${calFit.ece.toFixed(3)} | ${calFit.brier.toFixed(3)} |

The fitted version is evaluation only; the app shows no probability.

### Failure cases

From the validation set (the test set stays unread while we improve the matcher). ${valErrors.length} errors: ${worst.length} matches that should not happen, ${missed.length} missed or mixed up.

Matches that should not happen:

${worst.slice(0, 15).join("\n") || "None."}

Missed or mixed up (first 15):

${missed.slice(0, 15).join("\n") || "None."}
${SHOW_TEST ? `\nTest-set errors:\n\n${errors(testT).join("\n")}\n` : ""}`;
writeFileSync("docs/evaluation-claims.md", md);
writeFileSync("docs/evaluation-claims.json", JSON.stringify({ generatedAt: new Date().toISOString(), organiserClaims: { n: rows.length, answered, close: closeMatches, patterns: PATTERNS.length, outcomes, matchPairs, triageAll, triageRows, reads: readRows, tickets: ownTickets, queued, calibration: triageCal, robust, perPattern, classifier: { majority, randomSplit: lrRandom, leavePatternOut: lrGroup } }, matching: { threshold: MATCH_THRESHOLD, tunedThreshold: tunedTh, systems: systems.map(({ name, th, m }) => ({ name, th, ...m })), perLang, perKind, yoruba: yoKinds, typos: testTypos, calibrationRaw: calRaw, calibrationFitted: calFit, sha256: { validation: sha("validation.jsonl"), test: sha("test.jsonl") } } }, null, 2) + "\n");
console.log(md);
