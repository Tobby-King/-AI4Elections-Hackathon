/**
 * Near-duplicate search and word diffs for the altered-message check.
 *
 * Signed messages are indexed by MinHash signatures over character 5-shingles,
 * with locality-sensitive hashing (LSH) bands so lookups stay fast as the
 * registry grows. Candidates from LSH are confirmed with exact Jaccard and
 * containment before Tabbat ever says "altered".
 */
import { tokenize, type Token } from "./normalize";

const NUM_HASHES = 128;
const BANDS = 32;
const ROWS = NUM_HASHES / BANDS;
const SHINGLE = 5;

/** 32-bit FNV-1a hash with a seed. */
function fnv1a(str: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Final avalanche so seeds decorrelate well.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

export function shingles(normalized: string, k = SHINGLE): Set<string> {
  const s = ` ${normalized} `;
  const out = new Set<string>();
  if (s.length <= k) {
    out.add(s);
    return out;
  }
  for (let i = 0; i <= s.length - k; i++) out.add(s.slice(i, i + k));
  return out;
}

export function minhash(sh: Set<string>): Uint32Array {
  const sig = new Uint32Array(NUM_HASHES).fill(0xffffffff);
  for (const g of sh) {
    for (let i = 0; i < NUM_HASHES; i++) {
      const h = fnv1a(g, i * 0x9e3779b1);
      if (h < sig[i]) sig[i] = h;
    }
  }
  return sig;
}

export function estimateJaccard(a: Uint32Array, b: Uint32Array): number {
  let eq = 0;
  for (let i = 0; i < NUM_HASHES; i++) if (a[i] === b[i]) eq++;
  return eq / NUM_HASHES;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Share of `a` that appears in `b`; catches a forwarded excerpt of a longer notice. */
export function containment(a: Set<string>, b: Set<string>): number {
  if (a.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / a.size;
}

interface Indexed<T> {
  item: T;
  shingles: Set<string>;
  sig: Uint32Array;
}

/** MinHash LSH index. */
export class NearDuplicateIndex<T> {
  private items: Indexed<T>[] = [];
  private buckets = new Map<string, number[]>();

  add(item: T, normalized: string): void {
    const sh = shingles(normalized);
    const sig = minhash(sh);
    const idx = this.items.push({ item, shingles: sh, sig }) - 1;
    for (let b = 0; b < BANDS; b++) {
      const key = `${b}:${Array.from(sig.subarray(b * ROWS, (b + 1) * ROWS)).join(",")}`;
      const list = this.buckets.get(key);
      if (list) list.push(idx);
      else this.buckets.set(key, [idx]);
    }
  }

  get size(): number {
    return this.items.length;
  }

  /**
   * Returns candidates whose exact similarity passes the threshold, best first.
   * `score` is the larger of Jaccard and containment of the query in the candidate.
   */
  query(normalized: string, threshold: number): { item: T; jaccard: number; containment: number; score: number }[] {
    const sh = shingles(normalized);
    const sig = minhash(sh);
    const seen = new Set<number>();
    for (let b = 0; b < BANDS; b++) {
      const key = `${b}:${Array.from(sig.subarray(b * ROWS, (b + 1) * ROWS)).join(",")}`;
      for (const i of this.buckets.get(key) ?? []) seen.add(i);
    }
    // Small registries: LSH recall at low similarity is limited, so also scan
    // linearly while the registry is small enough that it costs nothing.
    if (this.items.length <= 5000) for (let i = 0; i < this.items.length; i++) seen.add(i);
    const out: { item: T; jaccard: number; containment: number; score: number }[] = [];
    for (const i of seen) {
      const cand = this.items[i];
      if (estimateJaccard(sig, cand.sig) < threshold * 0.6) continue;
      const j = jaccard(sh, cand.shingles);
      const c = containment(sh, cand.shingles);
      const score = Math.max(j, sh.size >= 40 ? c * 0.95 : 0);
      if (score >= threshold) out.push({ item: cand.item, jaccard: j, containment: c, score });
    }
    return out.sort((a, b) => b.score - a.score);
  }
}

// ---------------------------------------------------------------------------
// Word-level diff (LCS on normalised token keys)

export type DiffOp = { op: "same" | "removed" | "added"; text: string };

export function wordDiff(original: string, forwarded: string): DiffOp[] {
  const changed = (d: DiffOp[]) => d.some((x) => x.op !== "same");
  const byWord = diffTokens(tokenize(original), tokenize(forwarded));
  if (changed(byWord)) return byWord;
  // Only a mark, an emoji or a line break changed: compare the words exactly as written, so it can be seen.
  const asWritten = (s: string, lower: boolean): Token[] =>
    s.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\s*\n\s*/g, " ↵ ").trim().split(/\s+/).filter(Boolean).map((text) => ({ text, key: lower ? text.toLowerCase() : text }));
  const byMark = diffTokens(asWritten(original, true), asWritten(forwarded, true));
  return changed(byMark) ? byMark : diffTokens(asWritten(original, false), asWritten(forwarded, false));
}

function diffTokens(a: Token[], b: Token[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i].key === b[j].key ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i].key === b[j].key) {
      ops.push({ op: "same", text: b[j].text });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ op: "removed", text: a[i].text });
      i++;
    } else {
      ops.push({ op: "added", text: b[j].text });
      j++;
    }
  }
  while (i < n) ops.push({ op: "removed", text: a[i++].text });
  while (j < m) ops.push({ op: "added", text: b[j++].text });
  // Merge consecutive runs for readability.
  const merged: DiffOp[] = [];
  for (const o of ops) {
    const last = merged[merged.length - 1];
    if (last && last.op === o.op) last.text += ` ${o.text}`;
    else merged.push({ ...o });
  }
  return merged;
}

export function changedWords(diff: DiffOp[]): { removed: string[]; added: string[] } {
  return {
    removed: diff.filter((d) => d.op === "removed").map((d) => d.text),
    added: diff.filter((d) => d.op === "added").map((d) => d.text),
  };
}
