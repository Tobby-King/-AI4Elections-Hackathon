/**
 * FROZEN COPY of src/lib/triage.ts as it was before the triage sprint (commit b347fd7),
 * kept only so scripts/eval-triage.mts can score the old ranker beside the new one.
 *
 * Layer 3: harm triage. AI ranks, people decide.
 *
 * A logistic-regression model over a handful of transparent features, trained
 * at start-up on a labelled synthetic set (src/lib/triage-data.ts), plus a
 * rules floor that always ranks voting-logistics claims high. Reviewers see
 * the reasons behind every score. The model never labels speech; it only
 * orders the queue.
 */
import { normalize, skeleton } from "../src/lib/normalize";
import { TRIAGE_TRAINING } from "../src/lib/triage-data";
import type { Channel } from "../src/lib/types";

type TriageFeatures = { logistics: number; urgency: number; claimsIssuer: number; hasDate: number; hasLink: number; channelReach: number; spread: number };

const LOGISTICS = [
  /postpon/, /\bmoved?\b/, /\bshift/, /reschedul/, /new date/, /\bcancel/, /suspend/, /\bchang(?:e|ed)\b.*\b(?:date|venue|polling|unit)/,
  /polling unit/, /\bpvc\b/, /voter'?s? card/, /\bbvas\b/, /\bvenue\b/, /relocat/, /stay (?:at )?home/, /no (?:more )?(?:election|voting)/,
  /\bvote (?:by|via|online|with sms)/, /\bsms to vote\b/, /\bcollect(?:ion)?\b.*\b(?:pvc|card)/, /closing time|close at|closes at/,
  /don shift/, /no go hold/, /\bno vote\b/, /an dage/, /\bdage\b/, /an soke/, /an canza/, /wurin zabe/, /sun sun siwaju|sun siwaju|ti sun/, /ibi idibo/, /agbanwe/, /ebe ntuli/,
];

const URGENCY = [
  /\bshare\b/, /\bforward\b/, /broadcast/, /\burgent/, /before (?:it is|it's) (?:deleted|removed)/, /tell (?:everyone|all|your)/, /send (?:this|to)/,
  /\bbreaking\b/, /\balert\b/, /pass am/, /make una share/, /\bspread\b/, /\bwarn\b/, /\bimportant\b/, /tura wa/, /a yada/, /ẹ pín|pín in/, /zisa/,
];

const ISSUER_NAMES = ["inec", "independent national electoral commission", "electoral commission", "rec office", "resident electoral commissioner", "hukumar zabe", "police", "nigeria police"];

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo",
  "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara", "FCT", "Abuja",
];

const CHANNEL_REACH: Record<Channel, number> = { x: 1, whatsapp: 0.9, telegram: 0.7, web: 0.6, sms: 0.5, ussd: 0.4, api: 0.5 };

export function extractRegion(text: string): string | undefined {
  for (const s of NIGERIAN_STATES) if (new RegExp(`\\b${s}\\b`, "i").test(text)) return s === "Abuja" ? "FCT" : s;
  return undefined;
}

export function claimsIssuer(text: string): string | undefined {
  const sk = skeleton(text);
  if (/\bi ?n ?e ?c\b/.test(sk)) return "INEC";
  for (const n of ISSUER_NAMES) if (sk.includes(skeleton(n))) return n === "police" || n === "nigeria police" ? "Nigeria Police" : "INEC";
  return undefined;
}

function countMatches(s: string, res: RegExp[]): number {
  return res.reduce((acc, re) => acc + (re.test(s) ? 1 : 0), 0);
}

export function extractFeatures(text: string, channels: Channel[], copies: number): TriageFeatures {
  const n = normalize(text);
  return {
    logistics: Math.min(countMatches(n, LOGISTICS), 3) / 3,
    urgency: Math.min(countMatches(n, URGENCY), 3) / 3,
    claimsIssuer: claimsIssuer(text) ? 1 : 0,
    hasDate: /\b\d{4}-\d{2}-\d{2}\b|\b(?:tomorrow|next week|saturday|sunday|gobe|ọla|echi)\b/i.test(n + " " + text.toLowerCase()) ? 1 : 0,
    hasLink: /https?:\/\/|www\.|bit\.ly|\.com\b/i.test(text) ? 1 : 0,
    channelReach: Math.max(0, ...channels.map((c) => CHANNEL_REACH[c] ?? 0.5)),
    spread: Math.min(Math.log2(1 + copies) / 5, 1),
  };
}

const FEATURE_KEYS: (keyof TriageFeatures)[] = ["logistics", "urgency", "claimsIssuer", "hasDate", "hasLink", "channelReach", "spread"];

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface TriageModel {
  weights: Record<keyof TriageFeatures, number>;
  bias: number;
  trainedOn: number;
}

/** Plain batch gradient descent with L2; deterministic. */
export function trainTriage(rows = TRIAGE_TRAINING, epochs = 1500, lr = 0.5, l2 = 0.01): TriageModel {
  const X = rows.map((r) => extractFeatures(r.text, [r.channel], r.copies));
  const y = rows.map((r) => (r.harmful ? 1 : 0));
  const w = new Array(FEATURE_KEYS.length).fill(0);
  let b = 0;
  for (let ep = 0; ep < epochs; ep++) {
    const gw = new Array(FEATURE_KEYS.length).fill(0);
    let gb = 0;
    for (let i = 0; i < X.length; i++) {
      const xi = FEATURE_KEYS.map((k) => X[i][k]);
      const p = sigmoid(xi.reduce((acc, v, j) => acc + v * w[j], b));
      const err = p - y[i];
      for (let j = 0; j < w.length; j++) gw[j] += err * xi[j];
      gb += err;
    }
    for (let j = 0; j < w.length; j++) w[j] -= lr * (gw[j] / X.length + l2 * w[j]);
    b -= lr * (gb / X.length);
  }
  return { weights: Object.fromEntries(FEATURE_KEYS.map((k, j) => [k, w[j]])) as TriageModel["weights"], bias: b, trainedOn: rows.length };
}

let cached: TriageModel | undefined;
export function model(): TriageModel {
  return (cached ??= trainTriage());
}

const REASON_LABEL: Record<keyof TriageFeatures, string> = {
  logistics: "voting logistics (date, place, PVC or procedure)",
  urgency: "urgency language (share, forward, urgent)",
  claimsIssuer: "claims to come from INEC or another authority",
  hasDate: "names a date or day",
  hasLink: "contains a link",
  channelReach: "arrived on a high-reach channel",
  spread: "many copies reported",
};

export function score(features: TriageFeatures, m = model()): { score: number; reasons: string[]; floor: boolean } {
  const contributions = FEATURE_KEYS.map((k) => ({ k, c: features[k] * m.weights[k] }));
  let s = sigmoid(contributions.reduce((acc, x) => acc + x.c, m.bias));
  // Rules floor: a claim about when, where or how to vote is never ranked low.
  const floor = features.logistics > 0 && (features.claimsIssuer > 0 || features.hasDate > 0 || features.urgency > 0);
  if (floor) s = Math.max(s, 0.8);
  const reasons = contributions
    .filter((x) => x.c > 0.15 && features[x.k] > 0)
    .sort((a, b) => b.c - a.c)
    .map((x) => REASON_LABEL[x.k]);
  if (floor) reasons.unshift("rules floor: voting-logistics claim");
  return { score: Math.round(s * 1000) / 1000, reasons, floor };
}
