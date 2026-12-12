/**
 * The team's editor review of the 45 AI-drafted fact-checks
 * (src/lib/factchecks-synthetic.ts). The records live in
 * src/lib/factchecks-review.json and are written only by
 * scripts/apply-editor-review.mts from a sheet two people filled in
 * (docs/kits/editor-review.md). Nothing here approves anything by itself.
 *
 * Two-person rule: an entry gives voters a verdict only when its record says
 * "approved" and names an editor and a different approver. Anything else
 * (no record, "rejected", a missing name, the same person twice, a bad date)
 * leaves it an unreviewed draft: it can be matched, but never gives a verdict.
 * An approval also stops counting if the claim, rating or English summary is
 * changed afterwards (the record keeps a fingerprint of what was checked).
 *
 * This is an ENGLISH editor check: nonpartisan, invented, rating fits the
 * summary, harmless if wrong. It is not a native-speaker check of the
 * Pidgin, Hausa, Yorùbá and Igbo text. Those stay labelled as draft
 * translations until a native speaker has checked them and their language is
 * listed in `nativeReviewed` (see docs/language-review.md).
 */
import type { Lang } from "./types";

/** reviewerId of an AI-drafted entry no team pair has approved. isUnreviewedDraft() looks for exactly this. */
export const DRAFT_REVIEWER = "seed:ai-drafted";
/** reviewerId prefix of an entry two team members approved: team-review:<editor>+<approver>. */
export const TEAM_REVIEW_PREFIX = "team-review:";

export type EditorDecision = "approved" | "rejected";
export type TranslatedLang = Exclude<Lang, "en">;
export const TRANSLATED_LANGS: TranslatedLang[] = ["pcm", "ha", "yo", "ig"];

export interface EditorReview {
  /** Who read and checked it. A first name or GitHub handle; never an email or phone number. */
  editor: string;
  /** A second, different person who agreed. */
  approver: string;
  /** YYYY-MM-DD. */
  date: string;
  decision: EditorDecision;
  note?: string;
  /** fingerprint() of the claim, rating and English summary they checked. If the text changes later, the approval no longer counts. */
  checked: string;
  /** Languages whose summary a native speaker has checked for this entry. Set by hand, never by the editor-review script. */
  nativeReviewed?: TranslatedLang[];
}

/** A short fingerprint of what the editors check: claim, rating and English summary. FNV-1a, no imports, so it runs anywhere. */
export function fingerprint(f: { claim: string; rating: string; summary: { en: string } }): string {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify([f.claim, f.rating, f.summary.en])) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const NAME = /^\p{L}[\p{L}\p{M}\p{N} .'_-]{0,39}$/u;
const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** What is wrong with one record. An empty list means it is a valid record (approved or rejected). */
export function editorReviewProblems(r: unknown): string[] {
  if (!r || typeof r !== "object") return ["not a record"];
  const o = r as Record<string, unknown>;
  const out: string[] = [];
  for (const k of ["editor", "approver"] as const) {
    const v = o[k];
    if (typeof v !== "string" || !v.trim()) out.push(`${k} is missing`);
    else if (!NAME.test(v.trim())) out.push(`${k} "${v}" is not a plain name (letters, digits, space, . ' _ -; at most 40; no email or phone)`);
  }
  if (typeof o.editor === "string" && typeof o.approver === "string" && o.editor.trim() && same(o.editor, o.approver)) out.push("editor and approver must be two different people");
  if (o.decision !== "approved" && o.decision !== "rejected") out.push(`decision must be "approved" or "rejected", not ${JSON.stringify(o.decision ?? "")}`);
  if (typeof o.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || Number.isNaN(Date.parse(o.date))) out.push("date must be YYYY-MM-DD");
  if (typeof o.checked !== "string" || !/^[0-9a-f]{8}$/.test(o.checked)) out.push("checked must be the 8-character fingerprint the apply script writes");
  if (o.note !== undefined && (typeof o.note !== "string" || o.note.length > 300)) out.push("note must be text, at most 300 characters");
  if (o.nativeReviewed !== undefined && !(Array.isArray(o.nativeReviewed) && o.nativeReviewed.every((l) => (TRANSLATED_LANGS as string[]).includes(l as string)))) out.push(`nativeReviewed must list only ${TRANSLATED_LANGS.join(", ")}`);
  for (const k of Object.keys(o)) if (!["editor", "approver", "date", "decision", "note", "checked", "nativeReviewed"].includes(k)) out.push(`unknown field "${k}"`);
  return out;
}

/** True only for a valid record that two different people approved, for this exact text (its fingerprint). */
export function isApproved(r: unknown, current: string): r is EditorReview {
  return editorReviewProblems(r).length === 0 && (r as EditorReview).decision === "approved" && (r as EditorReview).checked === current;
}

/** The reviewerId an AI-drafted entry gets from its record: team-review:<editor>+<approver> if approved, else the draft marker. */
export function reviewerIdFor(r: unknown, current: string): string {
  return isApproved(r, current) ? `${TEAM_REVIEW_PREFIX}${r.editor.trim()}+${r.approver.trim()}` : DRAFT_REVIEWER;
}

/** Languages whose summary of this entry is still an AI draft no native speaker has checked. */
export function draftLangsFor(summaryLangs: Lang[], r: unknown): Lang[] {
  const checked = new Set(r && typeof r === "object" && Array.isArray((r as EditorReview).nativeReviewed) ? (r as EditorReview).nativeReviewed : []);
  return summaryLangs.filter((l): l is TranslatedLang => l !== "en" && !checked.has(l as TranslatedLang));
}

/** Problems with the whole review file, for tests and the apply script. `current` maps each AI-drafted id to its fingerprint. */
export function checkReviewFile(file: Record<string, unknown>, current: Map<string, string>): string[] {
  const out: string[] = [];
  for (const [id, r] of Object.entries(file)) {
    if (!current.has(id)) out.push(`${id}: no AI-drafted fact-check has this id`);
    const problems = editorReviewProblems(r);
    for (const p of problems) out.push(`${id}: ${p}`);
    if (!problems.length && current.has(id) && (r as EditorReview).checked !== current.get(id)) out.push(`${id}: the claim, rating or English summary changed after the review; review it again`);
  }
  return out;
}
