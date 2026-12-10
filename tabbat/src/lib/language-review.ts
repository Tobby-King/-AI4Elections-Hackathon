/**
 * Who has checked each language's wording. This is the one place the app
 * reads it from; docs/language-review.md explains how to change it.
 *
 * "ai-draft": an AI tool wrote it and no native speaker has checked it.
 * "reviewed": a native speaker checked it. Add a date. Initials are optional;
 *             never put a full name, phone number or email here.
 * "final":    English, written by the team.
 *
 * On 10 December 2026 native speakers (names withheld) reviewed Pidgin, Hausa,
 * Yorùbá and Igbo and found every row correct. See docs/language-review.md.
 */
import type { Lang } from "./types";

export type ReviewStatus = "final" | "ai-draft" | "reviewed";

export interface LanguageReview {
  status: ReviewStatus;
  /** Optional reviewer initials, 1 to 4 letters. No other personal data. */
  initials?: string;
  /** Date of the review, YYYY-MM-DD. Needed when status is "reviewed". */
  date?: string;
}

export const LANGUAGE_REVIEW: Record<Lang, LanguageReview> = {
  en: { status: "final" },
  pcm: { status: "reviewed", date: "2026-12-10" },
  ha: { status: "reviewed", date: "2026-12-10" },
  yo: { status: "reviewed", date: "2026-12-10" },
  ig: { status: "reviewed", date: "2026-12-10" },
};

/** True when people, not only an AI tool, have checked the wording. */
export const isReviewed = (lang: Lang): boolean => LANGUAGE_REVIEW[lang].status !== "ai-draft";

/** A short English line for the language picker. */
export function reviewNote(lang: Lang): string {
  const r = LANGUAGE_REVIEW[lang];
  if (r.status === "final") return "";
  if (r.status === "ai-draft") return "AI draft, not yet reviewed";
  return "Reviewed by a native speaker";
}

/** Problems with the record, for tests. An empty list means it is fine. */
export function checkReviewRecord(rec: Record<Lang, LanguageReview> = LANGUAGE_REVIEW): string[] {
  const out: string[] = [];
  for (const [lang, r] of Object.entries(rec) as [Lang, LanguageReview][]) {
    if (lang === "en" ? r.status !== "final" : r.status === "final") out.push(`${lang}: only English is "final"`);
    if (r.initials !== undefined && !/^\p{Lu}{1,4}$/u.test(r.initials)) out.push(`${lang}: initials must be 1 to 4 capital letters`);
    if (r.status === "reviewed" && !(r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date)))) out.push(`${lang}: a reviewed language needs a date (YYYY-MM-DD)`);
    if (r.status !== "reviewed" && (r.initials || r.date)) out.push(`${lang}: initials and date belong only to a reviewed language`);
  }
  return out;
}
