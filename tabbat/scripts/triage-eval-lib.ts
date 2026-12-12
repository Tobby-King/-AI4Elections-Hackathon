/**
 * Shared helpers for the triage evaluation (scripts/eval-triage.mts) and the
 * tuning script (scripts/tune-triage.mts). Reading order only: how many
 * messages a reviewer reads before finding a share of the harmful ones.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Channel } from "../src/lib/types";
import { makeRandom, quantile, type Interval } from "./eval-stats";

export type TriageLang = "en" | "pcm" | "ha" | "yo" | "ig";
export interface TriageCase {
  id: string;
  lang: TriageLang;
  text: string;
  channel: Channel;
  family: string;
  harmful: boolean;
  harmType?: string;
  codeSwitch?: boolean;
  noisy?: boolean;
  ambiguous?: boolean;
}
export const TRIAGE_LANGS: TriageLang[] = ["en", "pcm", "ha", "yo", "ig"];

export const loadTriage = (file: string): TriageCase[] =>
  readFileSync(path.resolve(file), "utf8").trim().split("\n").map((l) => JSON.parse(l) as TriageCase);

/** Character 3-grams of folded text, for near-duplicate counting. */
function grams(s: string): Set<string> {
  const t = ` ${s} `;
  const g = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) g.add(t.slice(i, i + 3));
  return g;
}
const jaccard = (a: Set<string>, b: Set<string>) => {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
};

/**
 * Copies of each message in the batch: itself plus every other message whose
 * folded 3-gram overlap (Jaccard) is at least `th`. Uses the text only, never
 * the set's `family` field.
 */
export function nearCopies(folded: string[], th = 0.35): number[] {
  const g = folded.map(grams);
  return g.map((a, i) => 1 + g.reduce((n, b, j) => n + (i !== j && jaccard(a, b) >= th ? 1 : 0), 0));
}

/** Messages read, in score order (ties in random order), until `share` of the harmful ones are found. */
export function readsTo(rows: { s: number; y: boolean }[], share: number, rand: () => number): number {
  const need = Math.ceil(rows.filter((r) => r.y).length * share);
  if (!need) return 0;
  const order = rows.map((r) => ({ ...r, t: rand() })).sort((a, b) => b.s - a.s || a.t - b.t);
  let found = 0;
  return order.findIndex((r) => r.y && ++found >= need) + 1;
}

/** readsTo averaged over `n` random tie orders. */
export function meanReads(rows: { s: number; y: boolean }[], share: number, seed = 20261212, n = 200): number {
  const rand = makeRandom(seed);
  let t = 0;
  for (let i = 0; i < n; i++) t += readsTo(rows, share, rand);
  return t / n;
}

/** 95% interval by resampling whole families (bursts stay together). `stat` gets the resample and a random source for ties. */
export function familyBootstrap<R extends { family: string }>(rows: R[], stat: (rs: R[], rand: () => number) => number, reps = 1000, seed = 11): Interval {
  const fams = [...new Set(rows.map((r) => r.family))];
  const by = new Map(fams.map((f) => [f, rows.filter((r) => r.family === f)]));
  const rand = makeRandom(seed);
  const vals: number[] = [];
  for (let i = 0; i < reps; i++) {
    const rs: R[] = [];
    for (let j = 0; j < fams.length; j++) rs.push(...by.get(fams[Math.floor(rand() * fams.length)])!);
    vals.push(stat(rs, rand));
  }
  return { lo: quantile(vals, 0.025), hi: quantile(vals, 0.975) };
}
