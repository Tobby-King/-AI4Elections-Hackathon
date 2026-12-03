/**
 * Turns on-screen answer text into text a speech engine reads correctly.
 * Pure function, shared by browser and tests.
 */
export function toSpeech(input: string): string {
  let s = ` ${input} `;
  // Codes are spelled out: "TB-K4Z3" → "T B, K 4 Z 3".
  s = s.replace(/\b(TB|TQ)-([0-9A-Z]{4})\b/g, (_m, p: string, c: string) => `${p.split("").join(" ")}, ${c.split("").join(" ")}`);
  s = s.replace(/<\s?(\d+)/g, "fewer than $1");
  s = s.replace(/(\d+)\s?\+/g, "$1 and above");
  s = s.replace(/(\d+(?:\.\d+)?)\s?%/g, "$1 percent");
  s = s.replace(/(\d+)\s?[–-]\s?(\d+)/g, "$1 to $2");
  s = s.replace(/\bvs\.?\b/gi, "versus").replace(/\be\.g\.\s?/gi, "for example, ").replace(/\bi\.e\.\s?/gi, "that is, ");
  // Acronyms usually spoken letter by letter in Nigeria.
  s = s.replace(/\b(PVC|SMS|USSD|NIN|BVN|LGA|FCT|PU)\b/g, (m) => m.split("").join(" "));
  // Symbols that would be read literally or cause odd pauses.
  s = s.replace(/[·•|]/g, ", ").replace(/[“”"]/g, "").replace(/\s*→\s*/g, ", then ").replace(/&/g, " and ");
  s = s.replace(/\(([^)]*)\)/g, ", $1,");
  s = s.replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").replace(/,\s*\./g, ".").replace(/\s{2,}/g, " ");
  return s.trim().replace(/^,\s*/, "").replace(/,$/, "");
}
