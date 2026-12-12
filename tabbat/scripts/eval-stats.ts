/**
 * Statistics, baselines and report tables used by eval-claims.mts and
 * eval-final.mts. Nothing here reads files or contacts anything.
 */
import { normalize } from "../src/lib/normalize";
import type { Lang } from "../src/lib/types";

// ---------------------------------------------------------------------------
// Basics

export interface Interval { lo: number; hi: number }
export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
export const pct = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "n/a");
export const range = (i: Interval | null) => (i ? `${(i.lo * 100).toFixed(0)} to ${(i.hi * 100).toFixed(0)}%` : "n/a");
/** A difference, in percentage points, with its interval. */
export const points = (d: { diff: number; ci: Interval | null }) => {
  const f = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}`;
  return Number.isFinite(d.diff) ? `${f(d.diff)}${d.ci ? ` (${f(d.ci.lo)} to ${f(d.ci.hi)})` : ""}` : "n/a";
};
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Repeatable random numbers in [0, 1) (mulberry32). */
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wilson 95% interval for k successes out of n. */
export function wilson(k: number, n: number, z = 1.959964): Interval | null {
  if (!n) return null;
  const p = k / n, d = 1 + (z * z) / n;
  const m = (p + (z * z) / (2 * n)) / d;
  const w = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { lo: k === 0 ? 0 : Math.max(0, m - w), hi: k === n ? 1 : Math.min(1, m + w) };
}

/** Quantile with linear interpolation between neighbours. */
export function quantile(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  const i = (a.length - 1) * q, lo = Math.floor(i);
  return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo);
}

/**
 * Bootstrap over clusters, not rows: texts that share a template stand or fall
 * together. Draws in which the statistic is undefined are left out and counted.
 */
export function clusterBootstrap<R>(rows: R[], key: (r: R) => string, stat: (rs: R[]) => number, reps = 2000, seed = 7): { ci: Interval | null; clusters: number; used: number; reps: number } {
  const groups = new Map<string, R[]>();
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  const g = [...groups.values()];
  const rand = makeRandom(seed);
  const vals: number[] = [];
  if (g.length > 1) for (let i = 0; i < reps; i++) {
    const v = stat(Array.from({ length: g.length }, () => g[Math.floor(rand() * g.length)]).flat());
    if (Number.isFinite(v)) vals.push(v);
  }
  // Too few usable draws would give a falsely tight range.
  const ci = vals.length >= reps / 2 && vals.length ? { lo: quantile(vals, 0.025), hi: quantile(vals, 0.975) } : null;
  return { ci, clusters: g.length, used: vals.length, reps };
}

/** Exact two-sided McNemar test on the cases where only one system is right. */
export function mcnemar(onlyA: number, onlyB: number): number {
  const n = onlyA + onlyB;
  if (!n) return 1;
  let term = Math.pow(0.5, n), cum = term;
  for (let i = 1; i <= Math.min(onlyA, onlyB); i++) { term *= (n - i + 1) / i; cum += term; }
  return Math.min(1, 2 * cum);
}

// ---------------------------------------------------------------------------
// Scores as probabilities

/** Brier score, expected calibration error (ten equal bins) and the bin table. */
export function calibration(rows: { p: number; y: number }[]) {
  const n = rows.length;
  const bins = Array.from({ length: 10 }, (_, i) => rows.filter((r) => Math.max(0, Math.min(9, Math.floor(r.p * 10))) === i));
  const ece = bins.reduce((a, b) => a + (b.length / Math.max(1, n)) * Math.abs(mean(b.map((r) => r.p)) - mean(b.map((r) => r.y))), 0);
  const base = mean(rows.map((r) => r.y));
  return {
    n, ece, brier: mean(rows.map((r) => (r.p - r.y) ** 2)),
    /** Brier score of always saying the base rate. A useful score must be lower. */
    baseBrier: base * (1 - base),
    bins: bins.map((b, i) => ({ bin: `${i / 10} to ${(i + 1) / 10}`, n: b.length, p: mean(b.map((r) => r.p)), y: mean(b.map((r) => r.y)) })).filter((b) => b.n),
  };
}

/** One-variable logistic fit: score in, chance of being right out. */
export function fitLogistic(rows: { s: number; y: number }[], steps = 20000): { slope: number; offset: number } {
  let slope = 1, offset = 0;
  for (let i = 0; i < steps; i++) {
    let ga = 0, gb = 0;
    for (const r of rows) { const e = sigmoid(slope * r.s + offset) - r.y; ga += e * r.s; gb += e; }
    slope -= (2 * ga) / rows.length; offset -= (2 * gb) / rows.length;
  }
  return { slope, offset };
}

// ---------------------------------------------------------------------------
// Coverage, ranking

/** If only the top-scored share is answered, how often is the answer wrong? Ties count against the system. */
export function coverageError(rows: { s: number; right: boolean }[], at = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1]) {
  const a = [...rows].sort((x, y) => y.s - x.s || Number(x.right) - Number(y.right));
  return at.map((c) => {
    const k = Math.max(1, Math.round(c * a.length)), top = a.slice(0, k);
    const wrong = top.filter((r) => !r.right).length;
    return { coverage: c, n: k, wrong, error: wrong / k, minScore: top[top.length - 1]?.s ?? NaN };
  });
}

/** Expected share of targets found in the first k messages, with ties in random order. */
export function recallAtK(rows: { s: number; y: boolean }[], k: number): number {
  const total = rows.filter((r) => r.y).length;
  const groups = new Map<number, { n: number; y: number }>();
  for (const r of rows) { const g = groups.get(r.s) ?? { n: 0, y: 0 }; g.n++; if (r.y) g.y++; groups.set(r.s, g); }
  let left = k, found = 0;
  for (const [, g] of [...groups].sort((a, b) => b[0] - a[0])) {
    if (left <= 0) break;
    found += g.y * Math.min(1, left / g.n);
    left -= g.n;
  }
  return found / total;
}

export interface Binary { flag: boolean; target: boolean }
export function binaryMetrics(rs: Binary[]) {
  const tp = rs.filter((r) => r.flag && r.target).length, fp = rs.filter((r) => r.flag && !r.target).length, fn = rs.filter((r) => !r.flag && r.target).length;
  return { n: rs.length, tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn), f1: (2 * tp) / (2 * tp + fp + fn) };
}

// ---------------------------------------------------------------------------
// Claim matching

export interface Case { id: string; lang: Lang; expect: string | null; kind: string; text: string; ambiguous?: boolean; template?: string; detail?: string; accents?: boolean | string }
export interface Pred { top: string | null; s: number; answer: string | null }
export type Row = Case & Pred;

/** A wrong match counts twice: it is a wrong answer and a missed claim. */
export function matchMetrics(rs: { expect: string | null; answer: string | null }[]) {
  let tp = 0, fp = 0, fn = 0, abstained = 0;
  for (const r of rs) {
    if (!r.answer) abstained++;
    if (r.expect !== null && r.answer === r.expect) tp++;
    else { if (r.answer) fp++; if (r.expect !== null) fn++; }
  }
  return { n: rs.length, tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn), f1: (2 * tp) / (2 * tp + fp + fn), abstention: abstained / rs.length };
}

/**
 * Texts about one fact-check share wording, so they are one cluster. Texts that
 * should match nothing have no shared claim recorded and each stand alone,
 * unless the file gives a "template".
 */
export const clusterOf = (c: Case) => c.template ?? (c.expect ? `claim:${c.expect}` : `own:${c.id}`);

/** Same rule for every system: lowest threshold with 90% precision on tuning data, else the best F1. */
export function pickThreshold(rs: (Case & { top: string | null; s: number })[], grid = Array.from({ length: 81 }, (_, i) => Math.round((0.1 + i / 100) * 100) / 100)): { th: number; met: boolean } {
  let best = { th: grid[0], f1: -1 };
  for (const th of grid) {
    const m = matchMetrics(rs.map((r) => ({ expect: r.expect, answer: r.s >= th ? r.top : null })));
    if (m.tp && m.precision >= 0.9) return { th, met: true };
    if (m.f1 > best.f1) best = { th, f1: m.f1 };
  }
  return { th: best.th, met: false };
}

/** System a against b on the same texts: difference with a clustered, paired interval. */
export function paired(a: Row[], b: Row[], reps = 2000) {
  const rows = a.map((x, i) => { if (b[i].id !== x.id) throw new Error("rows are not paired"); return { a: x, b: b[i] }; });
  const right = (r: Row) => r.answer === r.expect;
  const diff = (f: (rs: Row[]) => number) => (ps: typeof rows) => f(ps.map((p) => p.a)) - f(ps.map((p) => p.b));
  const go = (f: (rs: Row[]) => number) => ({ diff: diff(f)(rows), ci: clusterBootstrap(rows, (p) => clusterOf(p.a), diff(f), reps).ci });
  const onlyA = rows.filter((p) => right(p.a) && !right(p.b)).length, onlyB = rows.filter((p) => right(p.b) && !right(p.a)).length;
  return { recall: go((rs) => matchMetrics(rs).recall), precision: go((rs) => matchMetrics(rs).precision), f1: go((rs) => matchMetrics(rs).f1), rightDecisions: go((rs) => mean(rs.map((r) => (right(r) ? 1 : 0)))), onlyA, onlyB, mcnemarP: mcnemar(onlyA, onlyB) };
}

/** Yorùbá spelling group: the "accents" field (true/false or a word), else the text itself. */
export function accentGroup(c: Pick<Case, "accents" | "text">): string {
  const v = c.accents;
  if (v === undefined || v === null || v === "") return unaccent(c.text) === c.text.normalize("NFD") ? "unaccented" : "accented";
  const s = String(v).trim().toLowerCase();
  if (/^(false|un|no|without|plain|0)/.test(s)) return "unaccented";
  return /^(true|accent|yes|with|full|1)/.test(s) ? "accented" : s.slice(0, 30);
}
/** Subtypes are shown only if they look like labels, so a text in that field cannot leak. */
const isLabel = (s: unknown): s is string => typeof s === "string" && /^[\w ./:+-]{1,40}$/.test(s);

// ---------------------------------------------------------------------------
// Text changes

export function typo(s: string, rand: () => number): string {
  const c = [...s];
  for (let k = 0; k < Math.max(1, Math.floor(s.length / 25)); k++) {
    const i = Math.floor(rand() * (c.length - 1)), op = rand();
    if (op < 0.33) c.splice(i, 1);
    else if (op < 0.66) [c[i], c[i + 1]] = [c[i + 1], c[i]];
    else c.splice(i, 0, c[i]);
  }
  return c.join("");
}
/** Remove tone marks and under-dots, as on a plain phone keyboard. */
export const unaccent = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");

// ---------------------------------------------------------------------------
// Baselines. All are built from the fact-check archive only, never from the test texts.

export interface ArchiveText { id: string; text: string }
type Ranker = (text: string) => { top: string | null; s: number };
const words = (t: string) => normalize(t).split(" ").filter(Boolean);
const none = { top: null, s: 0 };

export function exactBaseline(archive: ArchiveText[]): Ranker {
  const m = new Map(archive.map((a) => [normalize(a.text), a.id]));
  return (t) => { const id = m.get(normalize(t)); return id ? { top: id, s: 1 } : none; };
}

/** Keyword list: words found under one fact-check and no other. Score is how many appear. */
export function keywordBaseline(archive: ArchiveText[]): Ranker {
  const owners = new Map<string, Set<string>>();
  for (const a of archive) for (const w of words(a.text)) if (w.length > 2) owners.set(w, (owners.get(w) ?? new Set()).add(a.id));
  return (t) => {
    const hits = new Map<string, number>();
    for (const w of new Set(words(t))) { const o = owners.get(w); if (o?.size === 1) { const id = [...o][0]; hits.set(id, (hits.get(id) ?? 0) + 1); } }
    const b = [...hits].sort((x, y) => y[1] - x[1])[0];
    return b ? { top: b[0], s: b[1] } : none;
  };
}

/** Word overlap: shared words divided by all words in either text. */
export function overlapBaseline(archive: ArchiveText[]): Ranker {
  const docs = archive.map((a) => ({ id: a.id, w: new Set(words(a.text)) }));
  return (t) => {
    const w = new Set(words(t));
    let best = { top: null as string | null, s: 0 };
    for (const d of docs) { const i = [...w].filter((x) => d.w.has(x)).length, s = i / (w.size + d.w.size - i); if (s > best.s) best = { top: d.id, s }; }
    return best;
  };
}

/** Plain TF-IDF on whole words with cosine similarity. No letter pieces, no extra rules. */
export function tfidfBaseline(archive: ArchiveText[]): Ranker {
  const df = new Map<string, number>();
  for (const a of archive) for (const w of new Set(words(a.text))) df.set(w, (df.get(w) ?? 0) + 1);
  const vec = (t: string) => {
    const v = new Map<string, number>();
    for (const w of words(t)) v.set(w, (v.get(w) ?? 0) + 1);
    for (const [w, n] of v) v.set(w, n * (Math.log((1 + archive.length) / (1 + (df.get(w) ?? 0))) + 1));
    return { v, n: Math.sqrt([...v.values()].reduce((a, b) => a + b * b, 0)) || 1 };
  };
  const docs = archive.map((a) => ({ id: a.id, ...vec(a.text) }));
  return (t) => {
    const q = vec(t);
    let best = { top: null as string | null, s: 0 };
    for (const d of docs) { let dot = 0; for (const [w, x] of q.v) dot += x * (d.v.get(w) ?? 0); const s = dot / (q.n * d.n); if (s > best.s) best = { top: d.id, s }; }
    return best;
  };
}

// ---------------------------------------------------------------------------
// The whole matching evaluation

export interface MatchDeps {
  /** The app's matching answer: the fact-check it matched, if any, including AI-drafted entries that no person has reviewed. */
  answer: (text: string) => Promise<string | null>;
  /** What the voter actually sees: a fact-check shown as a verdict. Unreviewed drafts are withheld. Optional. */
  verdict?: (text: string) => Promise<string | null>;
  /** The matcher's best guess and score, before the threshold. */
  rank: Ranker;
  threshold: number;
  archive: ArchiveText[];
  /** For the latency report. */
  machine: string;
}

export const LANGS: Lang[] = ["en", "pcm", "ha", "yo", "ig"];
/** Kinds that hold reworded versions of a claim, in the older and newer test sets. */
const REWORD_KINDS = ["paraphrase", "informal", "code-switch", "reworded", "chat"];
const DENIAL_DETAILS = ["denial", "doubt", "question"];
/** A text written to deny, doubt or ask about a claim. Matching it can make a true correction look false. */
export const isWrittenDenial = (c: { kind: string; detail?: unknown }) =>
  c.kind === "negated" || (c.kind === "hard-negative" && typeof c.detail === "string" && DENIAL_DETAILS.includes(c.detail));
const KIND_ORDER = ["paraphrase", "informal", "code-switch", "unaccented", "negated", "related", "other"];
const DENIAL: Partial<Record<Lang, (t: string) => string>> = { en: (t) => `It is not true that ${t}`, pcm: (t) => `No be true say ${t}` };

export async function evaluateMatching(d: MatchDeps, tune: Case[], all: Case[], seed = 20261203) {
  const test = all.filter((c) => !c.ambiguous);
  const rand = makeRandom(seed);
  const app = async (c: Case): Promise<Row> => ({ ...c, ...d.rank(c.text), answer: await d.answer(c.text) });
  const tabbat: Row[] = [];
  for (const c of test) tabbat.push(await app(c));
  const shown: Row[] = [];
  if (d.verdict) for (const c of test) shown.push({ ...c, ...d.rank(c.text), answer: await d.verdict(c.text) });
  const tuneScored = tune.map((c) => ({ ...c, ...d.rank(c.text) }));

  const withBar = (f: Ranker, th: number): Row[] => test.map((c) => { const r = f(c.text); return { ...c, ...r, answer: r.s >= th ? r.top : null }; });
  const tuned = (name: string, f: Ranker, grid?: number[]) => {
    const { th, met } = pickThreshold(tune.map((c) => ({ ...c, ...f(c.text) })), grid);
    return { name: `${name} (bar ${th}${met ? "" : ", never reached 90% precision in tuning"})`, short: name, th: th as number | null, rows: withBar(f, th) };
  };
  const ids = [...new Set(d.archive.map((a) => a.id))];
  const retuned = pickThreshold(tuneScored);
  const systems = [
    { name: `Tabbat, as the app answers (bar ${d.threshold})`, short: "Tabbat", th: d.threshold as number | null, rows: tabbat },
    ...(d.verdict ? [{ name: "What the voter sees: verdicts only (unreviewed AI drafts withheld)", short: "Voter sees", th: d.threshold as number | null, rows: shown }] : []),
    { name: `Tabbat score only, bar re-chosen on tuning data (${retuned.th}${retuned.met ? "" : ", never reached 90% precision in tuning"})`, short: "Tabbat re-tuned", th: retuned.th as number | null, rows: withBar(d.rank, retuned.th) },
    { name: "Exact match", short: "Exact match", th: null, rows: withBar(exactBaseline(d.archive), 0.5) },
    tuned("Keyword list", keywordBaseline(d.archive), [1, 2, 3, 4, 5, 6]),
    tuned("Word overlap", overlapBaseline(d.archive)),
    tuned("Plain TF-IDF", tfidfBaseline(d.archive)),
    { name: "Random guess (one draw)", short: "Random", th: null, rows: test.map((c) => { const i = Math.floor(rand() * (ids.length + 1)); return { ...c, top: ids[i] ?? null, s: 0, answer: ids[i] ?? null }; }) },
    { name: "Always \"unverified\"", short: "Always unverified", th: null, rows: test.map((c) => ({ ...c, top: null, s: 0, answer: null })) },
  ];
  const describe = (rows: Row[]) => {
    const m = matchMetrics(rows);
    const boot = (k: "precision" | "recall" | "f1") => clusterBootstrap(rows, clusterOf, (rs) => matchMetrics(rs)[k]);
    return { ...m, precisionWilson: wilson(m.tp, m.tp + m.fp), recallWilson: wilson(m.tp, m.tp + m.fn), precisionCluster: boot("precision").ci, recallCluster: boot("recall").ci, f1Cluster: boot("f1").ci, clusters: boot("f1").clusters };
  };
  const group = (key: (c: Row) => string, keys: string[]) => keys.map((k) => ({ k, rows: tabbat.filter((r) => key(r) === k) })).filter((x) => x.rows.length);
  const kinds = [...KIND_ORDER, ...new Set(test.map((c) => c.kind).filter((k) => !KIND_ORDER.includes(k)))];

  // Robustness: same texts, before and after a scripted change.
  const variants: { name: string; pick: (c: Case) => boolean; change: (c: Case) => string }[] = [
    { name: "typos, 1 per 25 letters", pick: (c) => c.expect !== null, change: (c) => typo(c.text, rand) },
    { name: "ALL CAPITALS", pick: (c) => c.expect !== null, change: (c) => c.text.toUpperCase() },
    { name: "Yorùbá typed without marks", pick: (c) => c.lang === "yo" && c.expect !== null && unaccent(c.text) !== c.text.normalize("NFD"), change: (c) => unaccent(c.text) },
    { name: "all languages, marks removed", pick: (c) => c.expect !== null && unaccent(c.text) !== c.text.normalize("NFD"), change: (c) => unaccent(c.text) },
  ];
  const robust = [];
  for (const v of variants) {
    const before = tabbat.filter(v.pick), after: Row[] = [];
    for (const r of before) after.push(await app({ ...r, text: v.change(r) }));
    robust.push({ name: v.name, n: before.length, before: matchMetrics(before).recall, after: matchMetrics(after).recall, same: mean(before.map((r, i) => (r.answer === after[i].answer ? 1 : 0))), wrongAfter: matchMetrics(after).fp, afterWilson: wilson(matchMetrics(after).tp, before.length) });
  }
  // Scripted denials: the true answer becomes "no match", because the message now denies the claim.
  const deniable = tabbat.filter((r) => r.expect !== null && DENIAL[r.lang]);
  let deniedMatched = 0;
  for (const r of deniable) if (await d.answer(DENIAL[r.lang]!(r.text))) deniedMatched++;
  // Written denials: the older sets call them "negated"; newer sets mark them as hard negatives with a denial, doubt or question detail.
  const written = tabbat.filter(isWrittenDenial);
  const denials = { scripted: { n: deniable.length, matched: deniedMatched, originalsMatched: deniable.filter((r) => r.answer).length }, written: { n: written.length, matched: written.filter((r) => r.answer).length } };

  // Scores as probabilities.
  const ok = (r: { expect: string | null; top: string | null }) => (r.expect !== null && r.top === r.expect ? 1 : 0);
  const fit = fitLogistic(tuneScored.map((r) => ({ s: r.s, y: ok(r) })));
  const calibrationRaw = calibration(tabbat.map((r) => ({ p: Math.min(1, Math.max(0, r.s)), y: ok(r) })));
  const calibrationFitted = calibration(tabbat.map((r) => ({ p: sigmoid(fit.slope * r.s + fit.offset), y: ok(r) })));

  // Real computer time, in this process. One unmeasured pass first.
  for (const c of test) await d.answer(c.text);
  const ms: number[] = [];
  for (let k = 0; k < 3; k++) for (const c of test) { const t0 = performance.now(); await d.answer(c.text); ms.push(performance.now() - t0); }

  return {
    n: test.length, excludedAmbiguous: all.length - test.length, threshold: d.threshold, tunedThreshold: retuned,
    systems: systems.map(({ name, short, th, rows }) => ({ name, short, th, ...describe(rows) })),
    paired: systems.filter((s) => !["Tabbat", "Voter sees", "Tabbat re-tuned"].includes(s.short)).map((s) => ({ name: s.short, ...paired(tabbat, s.rows) })),
    perLang: group((r) => r.lang, LANGS).map((g) => ({ l: g.k as Lang, ...describe(g.rows) })),
    perKind: group((r) => r.kind, kinds).map((g) => { const m = matchMetrics(g.rows); return { k: g.k, n: m.n, positives: m.tp + m.fn, right: m.tp, wrong: m.fp, abstention: m.abstention, rightWilson: wilson(m.tp, m.tp + m.fn), wrongWilson: wilson(m.fp, m.n) }; }),
    perClaim: group((r) => r.expect ?? "(none)", [...ids, "(none)"]).map((g) => ({ k: g.k, ...matchMetrics(g.rows) })),
    perDetail: group((r) => `${r.kind}: ${isLabel(r.detail) ? r.detail : "(no label)"}`, [...new Set(tabbat.filter((r) => r.detail !== undefined).map((r) => `${r.kind}: ${isLabel(r.detail) ? r.detail : "(no label)"}`))].sort()).map((g) => ({ k: g.k, ...matchMetrics(g.rows) })),
    yorubaAccents: group((r) => (r.lang === "yo" ? accentGroup(r) : ""), [...new Set(tabbat.filter((r) => r.lang === "yo").map(accentGroup))].sort()).map((g) => ({ k: g.k, ...describe(g.rows) })),
    yoruba: group((r) => r.kind, kinds).map((g) => ({ k: g.k, rows: g.rows.filter((r) => r.lang === "yo" && r.expect) })).filter((g) => g.rows.length).map((g) => ({ k: g.k, n: g.rows.length, right: g.rows.filter((r) => r.answer === r.expect).length })),
    coverage: coverageError(tabbat.map((r) => ({ s: r.s, right: ok(r) === 1 }))),
    robust, denials, calibrationRaw, calibrationFitted, fit,
    latency: { calls: ms.length, p50: quantile(ms, 0.5), p95: quantile(ms, 0.95), max: Math.max(...ms), machine: d.machine },
    rows: tabbat,
  };
}
export type MatchReport = Awaited<ReturnType<typeof evaluateMatching>>;

export const errorLines = (rs: Row[]) => rs.filter((r) => r.answer !== r.expect).map((r) => `- [${r.lang}, ${r.kind}] expected ${r.expect ?? "no match"}, got ${r.answer ?? "no answer"} (${r.s.toFixed(2)}): “${r.text}”`);

/** Tables with totals only. Never prints a test text. */
/** Names the reworded kinds this set really has, so the report never cites kinds it does not contain. */
function rewordNote(perKind: { k: string; positives: number }[]): string {
  const present = REWORD_KINDS.filter((k) => perKind.some((r) => r.k === k && r.positives > 0));
  if (!present.length) return "No kind in this set tests rewording.";
  const list = present.length === 1 ? present[0] : `${present.slice(0, -1).join(", ")} and ${present[present.length - 1]}`;
  return `Rewording is tested by the kind${present.length === 1 ? "" : "s"} ${list} above.`;
}

export function matchingMarkdown(m: MatchReport): string {
  const t = m.systems[0];
  return `### Results

${m.n} texts${m.excludedAmbiguous ? ` (${m.excludedAmbiguous} marked ambiguous were left out)` : ""}. Tabbat's row uses the app's real answer, start to finish. Every other bar was chosen on tuning data by the same rule: the lowest value with at least 90% precision, or the best F1 if none gets there. The "Wilson" ranges treat texts as separate. The "grouped" ranges treat the texts about one fact-check as one group, so they are usually wider and fairer.

| System | Precision (Wilson 95%) | Recall (Wilson 95%) | F1 (grouped 95%) | No answer |
|---|---:|---:|---:|---:|
${m.systems.map((s) => `| ${s.name} | ${pct(s.precision)} (${range(s.precisionWilson)}) | ${pct(s.recall)} (${range(s.recallWilson)}) | ${pct(s.f1)} (${range(s.f1Cluster)}) | ${pct(s.abstention)} |`).join("\n")}

Tabbat grouped 95% ranges: precision ${range(t.precisionCluster)}, recall ${range(t.recallCluster)} (${t.clusters} groups; only ${m.perClaim.filter((x) => x.k !== "(none)").length} of them are fact-checks).

### Tabbat against each baseline on the same texts

Difference in percentage points, Tabbat minus baseline, with a paired and grouped 95% range. If the range includes 0, the data does not show a clear difference. "Right" includes rightly giving no answer. The p value ignores grouping.

| Baseline | Recall | Precision | F1 | Right decisions | Only Tabbat right | Only baseline right | McNemar p |
|---|---:|---:|---:|---:|---:|---:|---:|
${m.paired.map((p) => `| ${p.name} | ${points(p.recall)} | ${points(p.precision)} | ${points(p.f1)} | ${points(p.rightDecisions)} | ${p.onlyA} | ${p.onlyB} | ${p.mcnemarP < 0.001 ? "<0.001" : p.mcnemarP.toFixed(3)} |`).join("\n")}

### By language

| Language | Texts | Precision (Wilson 95%) | Recall (Wilson 95%) | F1 | No answer |
|---|---:|---:|---:|---:|---:|
${m.perLang.map((r) => `| ${r.l} | ${r.n} | ${pct(r.precision)} (${range(r.precisionWilson)}) | ${pct(r.recall)} (${range(r.recallWilson)}) | ${pct(r.f1)} | ${pct(r.abstention)} |`).join("\n")}

### By kind of text

| Kind | Texts | Should match | Right match (Wilson 95%) | Wrong match (Wilson 95%) | No answer |
|---|---:|---:|---:|---:|---:|
${m.perKind.map((r) => `| ${r.k} | ${r.n} | ${r.positives} | ${r.positives ? `${r.right} (${range(r.rightWilson)})` : "n/a"} | ${r.wrong} (${range(r.wrongWilson)}) | ${pct(r.abstention)} |`).join("\n")}

${m.perDetail.length ? `| Subtype | Texts | Should match | Right | Wrong | No answer |
|---|---:|---:|---:|---:|---:|
${m.perDetail.map((r) => `| ${r.k} | ${r.n} | ${r.tp + r.fn} | ${r.tp} | ${r.fp} | ${pct(r.abstention)} |`).join("\n")}

` : ""}${m.denials.written.n ? `Written denials (${m.perKind.some((r) => r.k === "negated") ? "the \"negated\" kind" : "hard negatives marked denial, doubt or question"}) correctly deny or question a false claim. A match there is serious: it can make a true correction look false.` : "This set has no written denials."}

### Yorùbá with and without marks

These are different texts, not the same text typed two ways. The same-text test is under Robustness.

| Spelling | Texts | Precision (Wilson 95%) | Recall (Wilson 95%) | F1 | No answer |
|---|---:|---:|---:|---:|---:|
${m.yorubaAccents.map((r) => `| ${r.k} | ${r.n} | ${pct(r.precision)} (${range(r.precisionWilson)}) | ${pct(r.recall)} (${range(r.recallWilson)}) | ${pct(r.f1)} | ${pct(r.abstention)} |`).join("\n")}

### By fact-check

| Fact-check | Texts | Right | Wrong | Missed or mixed up |
|---|---:|---:|---:|---:|
${m.perClaim.map((r) => `| ${r.k} | ${r.n} | ${r.tp} | ${r.fp} | ${r.fn} |`).join("\n")}

### Answering more means more mistakes

If Tabbat had to answer its highest-scored texts, how many answers would be wrong? This uses the score alone. ${pct((m.n - (t.tp + t.fn)) / m.n)} of the texts should get no match, so answering everything must be wrong at least that often.

| Share answered | Texts | Wrong | Error rate | Lowest score |
|---:|---:|---:|---:|---:|
${m.coverage.map((c) => `| ${(c.coverage * 100).toFixed(0)}% | ${c.n} | ${c.wrong} | ${pct(c.error)} | ${c.minScore.toFixed(2)} |`).join("\n")}

### Is the score a probability?

**No.** The raw score is a text similarity. The app shows no probability. The fitted row turns the score into a chance using tuning data only; it exists only in this report. "Base rate" is the Brier score of always giving the average, so a useful score must be below it.

| Score | Calibration error (ECE) | Brier | Brier of base rate |
|---|---:|---:|---:|
| Raw similarity | ${m.calibrationRaw.ece.toFixed(3)} | ${m.calibrationRaw.brier.toFixed(3)} | ${m.calibrationRaw.baseBrier.toFixed(3)} |
| Fitted on tuning data | ${m.calibrationFitted.ece.toFixed(3)} | ${m.calibrationFitted.brier.toFixed(3)} | ${m.calibrationFitted.baseBrier.toFixed(3)} |

| Fitted chance | Texts | Mean chance | Really right |
|---|---:|---:|---:|
${m.calibrationFitted.bins.map((b) => `| ${b.bin} | ${b.n} | ${pct(b.p)} | ${pct(b.y)} |`).join("\n")}

### Robustness (scripted changes)

Same texts before and after. Only texts that should match are used here.

| Change | Texts | Recall before | Recall after (Wilson 95%) | Same answer | Wrong matches after |
|---|---:|---:|---:|---:|---:|
${m.robust.map((r) => `| ${r.name} | ${r.n} | ${pct(r.before)} | ${pct(r.after)} (${range(r.afterWilson)}) | ${pct(r.same)} | ${r.wrongAfter} |`).join("\n")}

${rewordNote(m.perKind)} Yorùbá right matches: ${m.yoruba.map((r) => `${r.k} ${r.right} of ${r.n}`).join(", ") || "no texts"}.

Denials: ${m.denials.written.matched} of ${m.denials.written.n} written denials were wrongly matched. With "It is not true that" or "No be true say" put in front of English and Pidgin claims, ${m.denials.scripted.matched} of ${m.denials.scripted.n} were still matched (${m.denials.scripted.originalsMatched} were matched before the change). Lower is better. The scripted sentences can read awkwardly.

### Measured computer time

One full check inside this program: p50 **${m.latency.p50.toFixed(2)} ms**, p95 **${m.latency.p95.toFixed(2)} ms**, longest ${m.latency.max.toFixed(1)} ms (${m.latency.calls} calls, ${m.latency.machine}). No network, web server, speech, queue writing or embedding service. Users on phones will wait longer; that was not measured here.
`;
}
