import type { Lang } from "./types";

/**
 * Turns on-screen answer text into text a speech engine reads correctly.
 * Pure function, shared by browser and tests.
 */
type Words = { fewer: string; above: string; percent: string; to: string; versus: string; example: string; thatIs: string; then: string; and: string };

/** Drafted 3 December 2026 with AI; reviewed by native speakers on 10 December 2026 (see docs/language-review.md). */
export const SPEECH_WORDS: Record<Lang, Words> = {
  en: { fewer: "fewer than {n}", above: "{n} and above", percent: "{n} percent", to: "to", versus: "versus", example: "for example, ", thatIs: "that is, ", then: "then", and: "and" },
  pcm: { fewer: "less than {n}", above: "{n} and pass", percent: "{n} for every hundred", to: "reach", versus: "against", example: "like, ", thatIs: "e mean say, ", then: "after that", and: "plus" },
  ha: { fewer: "ƙasa da {n}", above: "{n} zuwa sama", percent: "kashi {n} cikin ɗari", to: "zuwa", versus: "da kuma", example: "misali, ", thatIs: "wato, ", then: "sannan", and: "da" },
  yo: { fewer: "kéré sí {n}", above: "{n} sókè", percent: "ìdá {n} nínú ọgọ́rùn-ún", to: "sí", versus: "ní ìfiwéra pẹ̀lú", example: "fún àpẹẹrẹ, ", thatIs: "ìyẹn ni pé, ", then: "lẹ́yìn náà", and: "àti" },
  ig: { fewer: "na-erughị {n}", above: "{n} gbagoo", percent: "pasentị {n}", to: "ruo", versus: "tụnyere", example: "dịka ọmụmaatụ, ", thatIs: "ya bụ, ", then: "mgbe ahụ", and: "na" },
};

export function toSpeech(input: string, lang: Lang = "en"): string {
  const W = SPEECH_WORDS[lang];
  const num = (tpl: string) => tpl.replace("{n}", "$1");
  let s = ` ${input} `;
  // Codes are spelled out: "TB-K4Z3" → "T B, K 4 Z 3".
  s = s.replace(/\b(TB|TQ)-([0-9A-Z]{4})\b/g, (_m, p: string, c: string) => `${p.split("").join(" ")}, ${c.split("").join(" ")}`);
  s = s.replace(/<\s?(\d+)/g, num(W.fewer));
  s = s.replace(/(\d+)\s?\+/g, num(W.above));
  s = s.replace(/(\d+)\s?[–-]\s?(\d+)/g, `$1 ${W.to} $2`);
  s = s.replace(/(\d+(?:\.\d+)?)\s?%/g, num(W.percent));
  s = s.replace(/\bvs\.?\b/gi, W.versus).replace(/\be\.g\.\s?/gi, W.example).replace(/\bi\.e\.\s?/gi, W.thatIs);
  // Acronyms usually spoken letter by letter in Nigeria.
  s = s.replace(/\b(PVC|SMS|USSD|NIN|BVN|LGA|FCT|PU)\b/g, (m) => m.split("").join(" "));
  // Symbols that would be read literally or cause odd pauses.
  s = s.replace(/[·•|]/g, ", ").replace(/[“”"]/g, "").replace(/\s*→\s*/g, `, ${W.then} `).replace(/&/g, ` ${W.and} `);
  s = s.replace(/\(([^)]*)\)/g, ", $1,");
  s = s.replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").replace(/,\s*\./g, ".").replace(/\s{2,}/g, " ");
  return s.trim().replace(/^,\s*/, "").replace(/,$/, "");
}
