/**
 * The judge's comparison, re-run for the new triage ranker: messages read to
 * find 80% of the organisers' 300 claims labelled false (and false or
 * misleading), as in scripts/eval-claims.mts (copies = 1, ties in random order).
 * This set is NOT held out: its results have been read many times since 3 Dec.
 * The new ranker was not tuned on it.
 *   npx tsx scripts/eval-triage-organisers.mts   (writes docs/evaluation-triage-organisers.json)
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Channel } from "../src/lib/types";

const { extractFeatures, score, BASELINE_KEYWORDS } = await import("../src/lib/triage");
const before = await import("./triage-before");
const { meanReads } = await import("./triage-eval-lib");

const CHANNEL: Record<string, Channel> = { whatsapp: "whatsapp", sms: "sms", x_post: "x", facebook: "web", tiktok_caption: "web" };
const claims = readFileSync(path.resolve("../data/synthetic/misinformation_claims_synthetic.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { text: string; label: string; channel: string });
const rows = claims.map((c) => ({
  isFalse: c.label === "false",
  priority: c.label === "false" || c.label === "misleading",
  after: score(extractFeatures(c.text, [CHANNEL[c.channel]], 1)).score,
  before: before.score(before.extractFeatures(c.text, [CHANNEL[c.channel]], 1)).score,
  kw: BASELINE_KEYWORDS.test(c.text) ? 1 : 0,
}));
const out = (["isFalse", "priority"] as const).map((t) => {
  const r = (k: "after" | "before" | "kw" | "random") => meanReads(rows.map((x) => ({ s: k === "random" ? 0 : x[k], y: x[t] })), 0.8, 20261203, 500);
  return { target: t === "isFalse" ? "labelled false" : "labelled false or misleading", newRanker: r("after"), before: r("before"), keyword: r("kw"), random: r("random"), least: Math.ceil(rows.filter((x) => x[t]).length * 0.8) };
});
const json = JSON.stringify({ generatedAt: new Date().toISOString(), heldOut: false, claims: rows.length, readsTo80: out }, null, 2) + "\n";
writeFileSync(path.resolve("docs/evaluation-triage-organisers.json"), json);
console.log(json);
