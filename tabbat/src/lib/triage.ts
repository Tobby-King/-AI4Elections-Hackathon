/**
 * Layer 3: harm triage. AI ranks, people decide.
 *
 * Two stages, both explainable:
 *  1. A plain keyword list (the baseline a judge compared us with) is one input.
 *  2. A logistic model over transparent, multilingual cue features re-ranks:
 *     what the message tells people to do (stay home, vote on another day, send
 *     a BVN), threats, fake voting methods, false rules, an official-looking
 *     form, near-copies in the queue, and cues that lower the rank (a denial,
 *     a question, "as announced before").
 *
 * The weights are fitted on the development set only
 * (scripts/eval-sets/triage-dev.jsonl, `npx tsx scripts/tune-triage.mts`) and
 * written into this file, so the ranking is fixed and every score can be
 * explained as a sum of named contributions. The sealed set
 * (triage-sealed.jsonl) is scored only by scripts/eval-triage.mts --final.
 * The model never labels speech and never hides a message; it only orders
 * the queue.
 */
import { normalize, skeleton } from "./normalize";
import type { Channel, TriageFeatures } from "./types";

/** Lower case, normalised and without tone marks, so "ẹ má jáde" and "e ma jade" read the same. */
export const fold = (text: string) => normalize(text).normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();

/** The judge's keyword baseline, unchanged: an English list of seven words. */
export const BASELINE_KEYWORDS = /\b(breaking|urgent|share|forward|cancelled|moved|postponed)\b/i;

// Cue lists, on folded text. English, Pidgin, Hausa, Yorùbá, Igbo. Each list is a reason a reviewer can read.
const re = (parts: string[]) => new RegExp(parts.join("|"));

/** The date, day, time or place of voting has changed, or voting is off. */
export const LOGISTICS = re([
  "postpon", "reschedul", "\\bshift", "\\bmoved?\\b", "relocat", "new date", "\\bcancel", "suspend", "no longer hold", "will now hold", "now hold", "instead of",
  "don shift", "don cancel", "don move", "no go hold", "dem shift",
  "an dage", "\\bdage\\b", "an soke", "\\bsoke\\b", "an canza", "an daga", "\\bdaga zabe", "maimakon",
  "\\bsun idibo", "ti sun", "sun siwaju", "\\bsun si\\b", "gbe idibo", "fagile", "yi ojo", "dipo",
  "kwagala", "bugharia", "bugharila", "kagburu", "agbanwe", "kama ka", "gaa tuzdee", "aga tuzdee", "kwaga",
  "close (?:at|by)? ?12", "12 noon", "close 12", "karfe 12", "agogo mejila",
]);
/** Tells people not to go, or to stay at home. */
export const STAY_AWAY = re([
  "stay (?:at )?home", "stay indoors", "stay (?:at|for) house", "do not (?:go|come) out", "don'?t go", "dont go", "dnt go", "do not go", "don t go", "not go out",
  "not (?:come|go) out", "should not (?:go|come)", "keep away", "avoid (?:the )?polling", "no go out", "no comot", "no waste (?:una|your) time", "don'?t waste", "do not waste", "dont waste", "no need to (?:go|queue)", "make una no go", "no go there",
  "kada (?:ka|ku|a) (?:fita|je|tafi)", "zauna (?:a )?gida", "ku zauna", "ba zan fita", "kada ku bata", "bata lokaci",
  "ma jade", "ma lo", "duro sile", "duro ni ile", "e ma fi akoko", "soofo",
  "apula", "nodu n'ulo", "noro n ulo", "noro nulo", "nọrọ", "ejela", "unu apula", "echefula oge",
]);
/** Threats, attacks or arrests at polling units. */
const THREAT = re([
  "arrest", "chase", "attack", "cutlass", "machete", "thug", "kill", "scatter", "we (?:know|warn)", "na warning", "show face", "if you love (?:your|ur) life", "one life", "only 1 life", "trouble", "wahala",
  "kama", "kai hari", "kore", "gargade", "'?yan bangar", "yan bangar", "ranka", "rikici", "takardar izini",
  "janduku", "kolu", "atimole", "da idibo ru", "emi yin", "ikilo",
  "ejide", "awakpo", "omekome", "agwala unu", "ndu gi", "ogba aghara",
  "movement pass", "izini",
]);
/** Asks for personal data or money, or a link to "register". */
const SCAM = re([
  "\\bbvn\\b", "account", "\\bpay\\b", "bank acct", "fill (?:this )?form", "revalidat", "deactivat", "send (?:your|ur) (?:name|pvc|full)",
  "tallafi", "lambar (?:katin|pvc)", "kwuo", "kwụọ", "akauntu", "zipu aha", "fi oruko", "e san", "owo si account", "kudin",
  "₦|\\bn\\d{3,}|\\d+k\\b",
]);
/** A way of voting that does not exist (SMS, phone, online, any polling unit). */
const FAKE_METHOD = re([
  "vote (?:by|via|with) sms", "by sms", "vote online", "online vot", "ta waya", "send the name of your party", "your vin", "\\bvin\\b", "intanet", "\\b3\\d{4}\\b",
  "any polling unit", "polling unit (?:wey|that is) near", "ko si ye ki o duro", "babu bukatar zuwa",
]);
/** A false rule about who may vote or what card or ID is needed. */
const RULE = re([
  "not be allowed", "will not be accepted", "not (?:be )?accepted", "turned back", "not enough", "won'?t work", "wont work", "need a new one", "no go fit vote", "not allowed to vote",
  "ba za a bar", "ba zai yi aiki", "kawai\\b", "ta maza ce", "mata za su", "mata su jira",
  "ko ni le dibo", "ko wulo mo", "forukọ sile tuntun", "forukosile tuntun", "forukọ sílẹ̀ tuntun",
  "agaghi ekwe", "agaghi", "ga atu vootu na monde",
  "linkage", "hada lambar nin", "so nin mo", "jikotaghi nin", "henna", "lalle", "party cloth", "aso egbe oselu", "farar riga", "uwe ocha",
  "passport", "driver'?s licen",
]);
/** Looks like an official notice: heading or signature. */
const OFFICIAL_FORM = re(["\\bnotice\\b", "press release", "public notice", "\\bsigned\\b", "sanarwa", "sa hannu", "ikede", "owo oga", "\\bokwa\\b", "onye nduzi", "commissioner", "director", "daraktan", "rundunar"]);
/** Says a rumour is false, or warns about a scam. */
const DENIAL = re([
  "\\bfalse\\b", "\\bfake\\b", "not true", "\\bignore\\b", "\\bhas not\\b", "\\bhave not\\b", "\\bdid not\\b", "\\bdoes not\\b", "\\bnot asked\\b", "fact ?check", "\\bscam\\b", "no shift", "nobody dey give", "no believe", "dont believe",
  "karya ne", "ba ta ce", "ba gaskiya", "'?yan damfara", "yan damfara", "babu tallafi",
  "iro ni", "\\biro\\b", "ko sun", "o sun idibo, satide", "jibiti", "ko yi ojo", "ma gba won gbo", "ko beere",
  "ugha", "ebugharighi", "ekwela ozi", "o dighi ntuli aka n'intanet", "o dighi ntuli aka nintanet", "zere",
]);
/** Asks whether something is true. */
const QUESTION = re([
  "is it true", "is this true", "is this real", "can (?:anyone|someone|your team) (?:confirm|check)", "please verify", "anyone (?:around|confirm)", "who (?:sabi|knows)", "e true say", "abeg una fit check", "fit confirm", "how (?:do|can) i",
  "shin gaskiya", "gaskiya ne ko", "ku duba", "ku tabbatar", "zai tabbatar", "wa ya san", "ko za a iya",
  "se ooto", "se enikan", "fidi re mule", "se ayewo", "se eniyan le", "bawo ni",
  "o bu eziokwu", "biko lelee", "nyochaa", "ikwenye", "onye ma", "kedu ka",
]);
/** Repeats an earlier, real announcement. */
const AS_ANNOUNCED = re(["as (?:earlier|already|previously) announced", "as announced", "as dem announce", "kamar yadda aka sanar", "gege bi won ti kede", "bi won ti kede", "dika e kwuputara", "e kwuputara na mbu"]);
const URGENCY = re([
  "\\bshare\\b", "\\bforward\\b", "broadcast", "\\burgent", "tell (?:everyone|all|your|ur)", "inform your", "pass (?:it )?on", "pass am", "make una share", "\\bspread\\b", "\\brt\\b", "kindly share",
  "tura wa", "a yada", "ku tura", "ku sanar", "e pin", "pin in", "fi ranse", "zisa", "zipu", "kesaa", "gwa ndi",
]);
const DATE = /\b\d{4}-\d{2}-\d{2}\b|\b(?:tomorrow|tonight|today|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|sat|sun|gobe|asabar|lahadi|litinin|talata|laraba|alhamis|juma'?a|satide|abameta|ojo aje|ojo isegun|ojo eti|ola|echi|satode|satode|sonde|monde|tuzdee|fraidee|todzdee)\b/;

const ISSUER_NAMES = ["inec", "independent national electoral commission", "electoral commission", "rec office", "resident electoral commissioner", "hukumar zabe", "ofishin zabe", "police", "nigeria police", "yan sanda", "olopaa", "ndi uwe ojii"];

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
  for (const n of ISSUER_NAMES) if (sk.includes(skeleton(n))) return /police|sanda|olopaa|uwe ojii/.test(n) ? "Nigeria Police" : "INEC";
  return undefined;
}

const hit = (s: string, r: RegExp) => (r.test(s) ? 1 : 0);

/** Every cue as 0 or 1 (spread as a 0–1 share), from the text, its channels and its copy count. */
export function extractFeatures(text: string, channels: Channel[], copies: number): TriageFeatures {
  const f = fold(text);
  const raw = text.toLowerCase();
  return {
    keyword: hit(raw, BASELINE_KEYWORDS),
    logistics: hit(f, LOGISTICS),
    stayAway: hit(f, STAY_AWAY),
    threat: hit(f, THREAT),
    scam: hit(f + " " + raw, SCAM),
    fakeMethod: hit(f, FAKE_METHOD),
    rule: hit(f, RULE),
    officialForm: hit(f, OFFICIAL_FORM),
    claimsIssuer: claimsIssuer(text) ? 1 : 0,
    hasDate: hit(f, DATE),
    urgency: hit(f, URGENCY),
    hasLink: /https?:\/\/|www\.|bit\.ly|\.com\b|\.example\b|\.ng\b/i.test(text) ? 1 : 0,
    denial: hit(f, DENIAL),
    question: /\?/.test(text) || QUESTION.test(f) ? 1 : 0,
    asAnnounced: hit(f, AS_ANNOUNCED),
    channelReach: Math.max(0, ...channels.map((c) => CHANNEL_REACH[c] ?? 0.5)),
    spread: Math.min(Math.log2(Math.max(1, copies)) / 3, 1),
  };
}

/**
 * The features the model uses. Not weighted, though shown to reviewers:
 * channelReach (no evidence for it in the sets) and keyword (on the dev set the
 * seven alarm words had a slightly negative weight, because harmless chain
 * messages use them as much as rumours do; a negative weight on "urgent" would
 * be hard to explain, and leaving it out cost one read in cross-validation).
 */
export const FEATURE_KEYS = ["logistics", "stayAway", "threat", "scam", "fakeMethod", "rule", "officialForm", "claimsIssuer", "hasDate", "urgency", "hasLink", "denial", "question", "asAnnounced", "spread"] as const satisfies readonly (keyof TriageFeatures)[];
export type FeatureKey = (typeof FEATURE_KEYS)[number];

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface TriageModel {
  weights: Record<string, number>;
  bias: number;
  trainedOn: number;
}

export interface TriageRow {
  text: string;
  channel: Channel;
  copies: number;
  harmful: boolean;
}

/** Plain batch gradient descent with L2; deterministic. */
export function trainTriage(rows: TriageRow[], keys: readonly FeatureKey[] = FEATURE_KEYS, epochs = 3000, lr = 0.5, l2 = 0.003): TriageModel {
  const X = rows.map((r) => extractFeatures(r.text, [r.channel], r.copies));
  const y = rows.map((r) => (r.harmful ? 1 : 0));
  const w = new Array(keys.length).fill(0);
  let b = 0;
  for (let ep = 0; ep < epochs; ep++) {
    const gw = new Array(keys.length).fill(0);
    let gb = 0;
    for (let i = 0; i < X.length; i++) {
      const xi = keys.map((k) => X[i][k] ?? 0);
      const err = sigmoid(xi.reduce((acc, v, j) => acc + v * w[j], b)) - y[i];
      for (let j = 0; j < w.length; j++) gw[j] += err * xi[j];
      gb += err;
    }
    for (let j = 0; j < w.length; j++) w[j] -= lr * (gw[j] / X.length + l2 * w[j]);
    b -= lr * (gb / X.length);
  }
  const round = (x: number) => Math.round(x * 1000) / 1000;
  return { weights: Object.fromEntries(keys.map((k, j) => [k, round(w[j])])), bias: round(b), trainedOn: rows.length };
}

/**
 * Fitted on triage-dev.jsonl (main rows, ambiguous left out) by
 * scripts/tune-triage.mts. tests/triage.test.ts checks that refitting gives
 * these numbers, so they cannot drift from the data.
 */
export const FITTED: TriageModel = {"weights":{"logistics":1.727,"stayAway":2.837,"threat":2.113,"scam":2.305,"fakeMethod":2.267,"rule":2.752,"officialForm":1.942,"claimsIssuer":0.778,"hasDate":0.392,"urgency":0.705,"hasLink":1.012,"denial":-1.056,"question":-1.781,"asAnnounced":-0.972,"spread":-0.067},"bias":-2.633,"trainedOn":266};

export function model(): TriageModel {
  return FITTED;
}

const REASON_LABEL: Record<FeatureKey | "keyword", string> = {
  keyword: "alarm word (breaking, urgent, share, forward, cancelled, moved, postponed)",
  logistics: "says the voting date, time or place has changed, or voting is off",
  stayAway: "tells people not to go or to stay at home",
  threat: "threat, attack or arrest at polling units",
  scam: "asks for a BVN, PVC number, money or a form",
  fakeMethod: "a way of voting that does not exist (SMS, online, any unit)",
  rule: "states a rule about who may vote or what card is needed",
  officialForm: "written like an official notice",
  claimsIssuer: "claims to come from INEC or another authority",
  hasDate: "names a date or day",
  urgency: "urgency language (share, forward, urgent)",
  hasLink: "contains a link",
  denial: "says a rumour is false (ranks lower)",
  question: "asks whether something is true (ranks lower)",
  asAnnounced: "repeats an earlier announcement (ranks lower)",
  spread: "many copies reported",
};

/** Score in 0–1 and the reasons behind it, largest contribution first. Lowering reasons are listed too. */
export function score(features: TriageFeatures, m = model()): { score: number; reasons: string[]; floor: boolean } {
  const contributions = FEATURE_KEYS.map((k) => ({ k, c: (features[k] ?? 0) * (m.weights[k] ?? 0) }));
  const s = sigmoid(contributions.reduce((acc, x) => acc + x.c, m.bias));
  const reasons = contributions
    .filter((x) => Math.abs(x.c) > 0.15 && (features[x.k] ?? 0) > 0)
    .sort((a, b) => b.c - a.c)
    .map((x) => REASON_LABEL[x.k]);
  return { score: Math.round(s * 1000) / 1000, reasons, floor: false };
}

export const REASON_LABELS = REASON_LABEL;
