/**
 * Language identification for English, Nigerian Pidgin, Hausa, Yorùbá and Igbo.
 *
 * Three kinds of evidence, all cheap and explainable:
 *   1. letters only one language uses (Hausa ɓ ɗ ƙ ƴ; Yorùbá ẹ ṣ; Igbo ị ụ ṅ),
 *   2. tone marks (common in Yorùbá, sometimes in Igbo),
 *   3. weighted function words and frequent election words, matched with and
 *      without diacritics, because most people type without them.
 *
 * It returns a confidence. When it is not sure, the app says so and lets the
 * person choose, instead of answering in the wrong language.
 * Pure TypeScript with no Node APIs, so the browser uses the same code.
 */
import type { Lang } from "./types";

export const DETECTABLE: Lang[] = ["en", "pcm", "ha", "yo", "ig"];

const W = (s: string, w: number) => Object.fromEntries(s.trim().split(/\s+/).map((k) => [k, w]));

// Folded (no diacritics, lower case). Weight 3 = distinctive, 1-2 = common, <1 = shared with other languages.
const LEX: Record<Lang, Record<string, number>> = {
  en: {
    ...W("the is are was were will has have been of and for with this that by from your their there which should would does please what when where who because", 1.2),
    ...W("to in on at it you all not be an can if now next week they our", 0.5),
    ...W("postponed moved cancelled announced notice election polling voters voter unit units collection extended", 0.6),
  },
  pcm: {
    ...W("dey una wey abeg wetin comot sabi pikin wahala tori waka chop haff wia", 3),
    ...W("dem wan wen oga sha sef oya", 2.2),
    ...W("abi wetin una dey wahala comot jare", 2.2),
    ...W("don abi gist im nor", 1.6),
    ...W("na fit talk shift carry plenty", 0.9),
    ...W("e o go make no", 0.45),
  },
  ha: {
    ...W("wannan kuma ranar zabe hukumar jihar sanarwa kada domin saboda yanzu mako zuwa inji shugaban cewa akwai babu daga lokacin katin rumfar rumfunan kuria dage asabar wayarku tikitin sannu ake gudanar majalisar tarayya", 3),
    ...W("amma za ce shi ita ga yin fita sai iya tare lafiya mai kasa", 1.8),
    ...W("da ba ta ya ne ku su yi kan har ana", 1),
    ...W("na an mu ka", 0.5),
    ...W("ina yawan sako sakon sakonni sakonnin canza canzawa nawa menene mene shin gaskiya karya labari jiha kananan yanzun nan wane wace yaya zaa zai zata zan zamu ake yin ranakun mutum mutane mata maza yara gida aiki kudi", 2.2),
  },
  yo: {
    ...W("idibo ipinle awon siwaju aare dibo gbogbo ninu sugbon nitori ikede alafia lati yii naa oro ojo ose tabi pada", 3),
    ...W("ati eyi jade egbe ibo oluse", 2),
    ...W("pe ni ti je mo ki se bo", 1.1),
    ...W("si won ko ma lo kan wa fun sun", 0.6),
    ...W("mo fe fe mo bawo kini kilode nibo nigba elo melo ooto iro ifiranse ise ijoba eniyan ilu omo ile owo ojo oni lana ola", 2.2),
  },
  ig: {
    ...W("nke ndi ihe maka anyi unu ntuli ubochi izu abia steeti onye gaa emela agbanwe agbanwela ebugharila nwere enweghi kwuru okwa nwee udo ozi ruo kedu ndewo ugha zisa", 3),
    ...W("bu mana oge ebe ezi", 2),
    ...W("aka isi ga ha ala", 1),
    ...W("na ka ya o", 0.4),
    ...W("biko achoro achoghi imata gini ebee olee ole kedu eziokwu ugha ozi ndi mmadu obodo ego ulo ndu taa echi nnukwu", 2.2),
  },
};

// Pidgin grammar written with English words: negation, tense and copula patterns English does not use.
const PIDGIN_PATTERNS: [RegExp, number][] = [
  [/\bno (?:go|fit|get|dey|be|know|sabi|wan|want|send|follow|change|comot|carry|gree|waste)\b/g, 2],
  [/\b(?:you|e|dem|una|i|we|im|he|she|they|it) go (?:vote|close|ask|hold|start|carry|chop|do|see|talk|tell|come|reach|fit|dey|be|happen|use|accept|allow|open|stop|collect)\b/g, 2],
  [/(?:^|[.!?]\s+|\s)na (?:only|scam|lie|true|so|why|how|una|dem|him|we|you|me|the|your|my|this|that|pvc)\b/g, 2],
  [/\bnever (?:change|talk|come|go|start|finish|see|hear|reach|do|tell|announce)\b/g, 1.8],
  [/\b(?:talk|tell|hear) say\b/g, 2.2],
  [/\b(?:still|don) talk\b/g, 1.5],
  [/\bsuppose (?:ask|go|do|come|be|know|vote)\b/g, 1.8],
  [/\b(?:no|e|na) be\b/g, 1.8],
  [/\bwell well\b/g, 2],
  [/\bhow far\b/g, 1.8],
  [/\b(?:this|that) one\b/g, 0.6],
  [/\s(?:o|oo|sha)[.!?]/g, 1.5],
  [/\bfor (?:here|there|una|house|market|yard)\b/g, 1],
];

const UNIQUE_CHARS: Partial<Record<Lang, RegExp>> = {
  ha: /[ɓɗƙƴ]/g,
  yo: /[ẹṣ]/g,
  ig: /[ịụṅ]/g,
};

export interface LangGuess {
  lang: Lang;
  /** 0..1, how far the best language is ahead of the next one. */
  confidence: number;
  /** True when Tabbat should answer without asking. */
  certain: boolean;
  /** Ranked alternatives, best first. */
  ranked: { lang: Lang; score: number }[];
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function identifyLanguage(text: string): LangGuess {
  const nfc = text.normalize("NFC").toLowerCase().replace(/\bTB[-\s]?[0-9a-z]{4}\b|\bTQ[-\s]?[0-9a-z]{4}\b|https?:\/\/\S+|@\w+/gi, " ");
  const tokens = fold(nfc).split(/[^a-z']+/).map((t) => t.replace(/^'+|'+$/g, "")).filter(Boolean);
  const scores: Record<Lang, number> = { en: 0, pcm: 0, ha: 0, yo: 0, ig: 0 };

  for (const t of tokens) for (const l of DETECTABLE) scores[l] += LEX[l][t] ?? 0;
  const flat = ` ${tokens.join(" ")} `;
  const punct = fold(nfc);
  for (const [re, w] of PIDGIN_PATTERNS) scores.pcm += ((re.source.includes("[.!?]") ? punct : flat).match(re)?.length ?? 0) * w;
  for (const [l, re] of Object.entries(UNIQUE_CHARS) as [Lang, RegExp][]) scores[l] += Math.min((nfc.match(re)?.length ?? 0) * 3, 15);
  const odot = nfc.match(/ọ/g)?.length ?? 0; // shared by Yorùbá and Igbo
  scores.yo += Math.min(odot, 5);
  scores.ig += Math.min(odot, 5) * 0.8;
  const tones = text.normalize("NFD").match(/[̀́]/g)?.length ?? 0;
  scores.yo += Math.min(tones * 0.5, 6);
  scores.ig += Math.min(tones * 0.15, 2);

  // Pidgin is written with English words, so English function words count against it only partly.
  scores.en = Math.max(0, scores.en - scores.pcm * 0.6);

  const ranked = DETECTABLE.map((lang) => ({ lang, score: Math.round(scores[lang] * 100) / 100 })).sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  const confidence = best.score <= 0 ? 0 : (best.score - second.score) / (best.score + 1);
  const words = tokens.length;
  let certain = best.score >= 2.5 && best.score >= second.score * 1.6 && (words >= 3 || best.score >= 6) && confidence >= 0.3;
  // English is the default written language: with three or more words and no
  // meaningful sign of any other language, answer in English without asking.
  const otherMax = Math.max(scores.pcm, scores.ha, scores.yo, scores.ig);
  const hasLocalLetters = /[ɓɗƙƴẹọṣịụṅ]/.test(nfc) || /[\u0300\u0301]/.test(text.normalize("NFD"));
  if (!certain && words >= 3 && otherMax < 1.5 && !hasLocalLetters) {
    return { lang: "en", confidence: Math.round(Math.max(confidence, 0.5) * 100) / 100, certain: true, ranked };
  }
  return { lang: best.score > 0 ? best.lang : "en", confidence: Math.round(confidence * 100) / 100, certain, ranked };
}
