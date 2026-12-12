/**
 * Layer 2: claim matching against the archive of published fact-checks.
 *
 * Engine: TF-IDF over character 3-5-grams plus whole words. It runs in-process
 * with no model download. It only proposes candidates. A strict claim check
 * (claim-check.ts) must then agree on subject, action, place and time, and
 * every word must be understood, or there is no answer.
 *
 * Measured limits (docs/evaluation-final2.md, second sealed test): recall is
 * low, and typo robustness is weak. One typo per 25 letters cut recall from
 * 15.6% to 2.1%. Reworded and chat-style claims were not found (0 of 96).
 *
 * Second route, 11 December 2026: the slot check (claim-slots.ts). For the 45
 * AI-drafted fact-checks it accepts a reworded or chat-style message when every
 * part of the claim is there, nothing is negated, denied, questioned or about
 * another body, and at least SLOT_COVERAGE of the words are explained. It is
 * OFF for the first 8 fact-checks: there it broke 100+ hand-written trick tests.
 * Results: docs/evaluation-final3.md.
 *
 * No local embedding stage was added: the only offline multilingual model we
 * tried (e5-small, Python service) needs a large new dependency in Node, and on
 * development data it ranked well but could not be trusted to answer alone
 * (docs/embedding-experiment.md).
 *
 * Optional and experimental: with TABBAT_EMBEDDINGS_URL set, a multilingual
 * embedding service (services/embeddings, multilingual-e5-small) may propose
 * one more candidate. That candidate must pass the same strict check, so it
 * cannot add an answer: on the development sets it changed 0 of 440 answers
 * (docs/embedding-experiment.md). Recall is lost in the strict check.
 *
 * Tabbat gives no answer below the threshold. A wrong match tells a voter
 * something false; no answer only costs a fact-checker's time.
 */
import { checkClaim, foldForMatching, readMessage, studyFactCheck } from "./claim-check";
import { readSlots, slotMatches } from "./claim-slots";
import { normalize } from "./normalize";
import type { FactCheck, Lang } from "./types";

/**
 * Chosen by scripts/eval.ts as the lowest threshold that keeps precision
 * at or above 90% on the held-out set; see docs/evaluation-report.md.
 */
export const MATCH_THRESHOLD = 0.28;
/** Between these two, the archive match is shown to reviewers only as a hint. */
export const HINT_THRESHOLD = 0.18;

/**
 * The slot check (claim-slots.ts) answers only when at least this share of the
 * message's content words is explained by the claim. Chosen on development data
 * only (dev3.jsonl and validation.jsonl, scripts/dev-match.mts --sweep): every bar
 * from 0.35 to 0.50 gave 0 wrong answers and the same recall there, and we took
 * the strictest of them. Never tuned on a sealed set.
 *
 * Re-checked on 12 December 2026 for the high-precision default, on all four
 * development sets together (dev4, dev3, validation and the no longer held-out
 * test.jsonl; 931 texts), after the new denial and doubt rules: 0.45 and 0.50 both
 * give 0 wrong answers (0.40 gives 4). 0.50 stays: it and the step below it both
 * give 0 wrong, so the default is not at the edge. Precision on dev is 100% (310 right). Never tuned on a sealed set.
 */
export const SLOT_COVERAGE = 0.5;

/** The highest score a claim can have when the strict check says it is not the same claim. */
const NOT_SAME_MAX = MATCH_THRESHOLD - 0.01;

const STOP = new Set(
  "the a an of to in on for and or is are be was were will by with at from this that it as all you your our we they their has have not do does no yes i".split(" "),
);

function features(text: string, fold = false): Map<string, number> {
  const n = fold ? foldForMatching(normalize(text)) : normalize(text);
  const f = new Map<string, number>();
  const add = (k: string, w = 1) => f.set(k, (f.get(k) ?? 0) + w);
  for (const w of n.split(" ")) {
    if (!w || STOP.has(w)) continue;
    add(`w:${w}`, 1.5);
    const p = ` ${w} `;
    for (let k = 3; k <= 5; k++) for (let i = 0; i + k <= p.length; i++) add(`c:${p.slice(i, i + k)}`);
  }
  return f;
}

interface Doc {
  factCheckId: string;
  lang: Lang;
  text: string;
  vec: Map<string, number>;
  norm: number;
}

export interface MatchResult {
  factCheck: FactCheck;
  score: number;
  matchedVariant: { lang: Lang; text: string };
  engine: "tfidf" | "embeddings";
  /** True only when subject, action, place and time agree and the message states the claim. */
  same: boolean;
  /** Why it was accepted or sent to a person. */
  reason: string;
}

export class ClaimMatcher {
  private docs: Doc[] = [];
  private df = new Map<string, number>();
  private byId = new Map<string, FactCheck>();
  private studied = new Map<string, ReturnType<typeof studyFactCheck>>();
  private texts = new Map<string, string[]>();

  constructor(factChecks: FactCheck[], private slotBar = SLOT_COVERAGE) {
    const raw: { fc: FactCheck; lang: Lang; text: string; f: Map<string, number> }[] = [];
    for (const fc of factChecks) {
      this.byId.set(fc.id, fc);
      this.studied.set(fc.id, studyFactCheck(fc));
      this.texts.set(fc.id, [fc.claim, ...fc.variants.map((v) => v.text)]);
      const variants = [{ lang: "en" as Lang, text: fc.claim }, ...fc.variants];
      for (const v of variants) raw.push({ fc, lang: v.lang, text: v.text, f: features(v.text, true) });
    }
    for (const r of raw) for (const k of r.f.keys()) this.df.set(k, (this.df.get(k) ?? 0) + 1);
    for (const r of raw) {
      const vec = this.weight(r.f);
      this.docs.push({ factCheckId: r.fc.id, lang: r.lang, text: r.text, vec, norm: l2(vec) });
    }
  }

  private idf(k: string): number {
    const N = Math.max(this.docs.length, 1) + 1;
    return Math.log(1 + N / (1 + (this.df.get(k) ?? 0)));
  }

  private weight(f: Map<string, number>): Map<string, number> {
    const v = new Map<string, number>();
    for (const [k, tf] of f) v.set(k, (1 + Math.log(tf)) * this.idf(k));
    return v;
  }

  /** Best fact-check per claim, highest score first. */
  rank(text: string, limit = 3): MatchResult[] {
    const q = this.weight(features(text, true));
    const qn = l2(q);
    if (qn === 0) return [];
    const best = new Map<string, MatchResult>();
    for (const d of this.docs) {
      let dot = 0;
      const [small, big] = q.size < d.vec.size ? [q, d.vec] : [d.vec, q];
      for (const [k, w] of small) {
        const o = big.get(k);
        if (o) dot += w * o;
      }
      const score = dot / (qn * d.norm);
      const prev = best.get(d.factCheckId);
      if (!prev || score > prev.score)
        best.set(d.factCheckId, { factCheck: this.byId.get(d.factCheckId)!, score, matchedVariant: { lang: d.lang, text: d.text }, engine: "tfidf", same: false, reason: "" });
    }
    const msg = readMessage(text);
    const slots = new Map(slotMatches(readSlots(text), this.texts).filter((x) => x.coverage >= this.slotBar).map((x) => [x.id, x]));
    const out = [...best.values()].map((r) => this.judge(msg, r, slots.get(r.factCheck.id)));
    // Two different archived claims fit, or their ratings differ: not sure, so a person decides.
    const same = out.filter((r) => r.same);
    if (new Set(same.map((r) => r.factCheck.rating)).size > 1)
      for (const r of same) Object.assign(r, { same: false, reason: "two fact-checks with different ratings fit", score: Math.min(r.score, NOT_SAME_MAX) });
    return out.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /**
   * The score is not a probability. A claim that passes the strict check scores
   * from MATCH_THRESHOLD up to 1; any other stays below it and can only be a hint.
   */
  private judge(msg: ReturnType<typeof readMessage>, r: MatchResult, slot?: { coverage: number; reason: string }): MatchResult {
    let c = checkClaim(msg, this.studied.get(r.factCheck.id)!);
    // The whole-sentence check failed, but every part of the claim is there and the message adds little that is unexplained.
    if (!c.same && slot) c = { same: true, reason: slot.reason };
    const score = c.same ? MATCH_THRESHOLD + (1 - MATCH_THRESHOLD) * Math.min(1, r.score) : Math.min(r.score, NOT_SAME_MAX);
    return { ...r, same: c.same, reason: c.reason, score };
  }

  /** Applies the same strict check to a candidate found by the optional embedding service. */
  candidate(text: string, factCheckId: string): MatchResult | undefined {
    return this.rank(text, Infinity).find((r) => r.factCheck.id === factCheckId);
  }

  /** Similarity between two free texts (used to cluster queue items). */
  static similarity(a: string, b: string): number {
    const fa = features(a);
    const fb = features(b);
    let dot = 0;
    for (const [k, w] of fa) dot += w * (fb.get(k) ?? 0);
    const n = l2(fa) * l2(fb);
    return n === 0 ? 0 : dot / n;
  }
}

function l2(v: Map<string, number>): number {
  let s = 0;
  for (const w of v.values()) s += w * w;
  return Math.sqrt(s);
}

// ---------------------------------------------------------------------------
// Optional multilingual embedding service

interface EmbeddingMatch {
  factCheckId: string;
  score: number;
}

/** Calls the Python embedding service if configured. Fails closed (returns null). */
export async function embeddingMatch(text: string, factChecks: FactCheck[]): Promise<EmbeddingMatch | null> {
  const url = process.env.TABBAT_EMBEDDINGS_URL;
  if (!url) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/match`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: text,
        candidates: factChecks.flatMap((fc) => [fc.claim, ...fc.variants.map((v) => v.text)].map((t) => ({ id: fc.id, text: t }))),
      }),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id: string; calibrated: number } | null;
    return data ? { factCheckId: data.id, score: data.calibrated } : null;
  } catch {
    return null;
  }
}
