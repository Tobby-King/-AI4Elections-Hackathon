/**
 * Reads the editor review CSV that two people filled in and turns it into
 * review records. Pure: no files, no network. Used by
 * scripts/apply-editor-review.mts and tests/editor-review.test.ts.
 */
import { parseCsv } from "./review-sheets";
import { editorReviewProblems, type EditorReview } from "../src/lib/editor-review";

export const CSV_COLUMNS = ["id", "decision", "editor", "approver", "note"] as const;

export interface ReviewPlan {
  /** Records to write, by id. Empty if there are errors. */
  records: Record<string, EditorReview>;
  errors: string[];
  warnings: string[];
  /** Ids whose row was left empty: they stay as they are. */
  skipped: string[];
}

/**
 * current: each AI-drafted id and its fingerprint now. existing: the review file as it is.
 * Never invents a decision or a name: a row is used only if people wrote in it.
 */
export function planEditorReview(text: string, current: Map<string, string>, existing: Record<string, EditorReview>, date: string): ReviewPlan {
  const errors: string[] = [], warnings: string[] = [], skipped: string[] = [];
  const records: Record<string, EditorReview> = {};
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim()));
  if (!rows.length) return { records, errors: ["the CSV is empty"], warnings, skipped };
  const head = rows[0].map((c) => c.trim().toLowerCase());
  const col = Object.fromEntries(CSV_COLUMNS.map((c) => [c, head.indexOf(c)])) as Record<(typeof CSV_COLUMNS)[number], number>;
  const missing = CSV_COLUMNS.filter((c) => col[c] < 0);
  if (missing.length) return { records, errors: [`line 1: missing column(s) ${missing.join(", ")}; the first line must be: ${CSV_COLUMNS.join(",")}`], warnings, skipped };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) errors.push(`--date must be YYYY-MM-DD, not "${date}"`);

  const seen = new Map<string, number>();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (c: (typeof CSV_COLUMNS)[number]) => (r[col[c]] ?? "").trim();
    const id = get("id");
    const decision = get("decision").toLowerCase();
    const editor = get("editor"), approver = get("approver"), note = get("note");
    if (!id) return void errors.push(`line ${line}: no id`);
    if (!current.has(id)) return void errors.push(`line ${line}: unknown id "${id}" (not one of the ${current.size} AI-drafted fact-checks)`);
    if (seen.has(id)) return void errors.push(`line ${line}: "${id}" is also on line ${seen.get(id)}`);
    seen.set(id, line);
    if (!decision && !editor && !approver && !note) return void skipped.push(id);
    const rec: Record<string, unknown> = { editor, approver, date, decision, ...(note ? { note } : {}), checked: current.get(id) };
    const problems = editorReviewProblems(rec);
    if (!decision) problems.unshift("decision is missing");
    for (const p of [...new Set(problems)]) errors.push(`line ${line} (${id}): ${p}`);
    if (problems.length) return;
    if (decision === "rejected" && !note) warnings.push(`line ${line} (${id}): rejected with no note; say what to fix`);
    // A native-speaker check of the same text is kept; it is not part of this sheet.
    const before = existing[id];
    if (before?.nativeReviewed?.length && before.checked === current.get(id)) rec.nativeReviewed = before.nativeReviewed;
    records[id] = rec as unknown as EditorReview;
  });
  return { records: errors.length ? {} : records, errors, warnings, skipped };
}
