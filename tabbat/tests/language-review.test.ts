/**
 * The record of which languages a native speaker has checked. On 10 December
 * 2026 native speakers (names withheld) reviewed Pidgin, Hausa, Yorùbá and
 * Igbo. The doc must say the same as the app.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LANGUAGE_REVIEW, checkReviewRecord, isReviewed, reviewNote } from "../src/lib/language-review";
import { REVIEWED_LANGS } from "../src/lib/i18n";
import { LANGS, LANG_NAMES } from "../src/lib/types";

test("the review record is valid and holds no personal data", () => {
  assert.deepEqual(checkReviewRecord(), []);
  for (const r of Object.values(LANGUAGE_REVIEW)) assert.deepEqual(Object.keys(r).filter((k) => !["status", "initials", "date"].includes(k)), []);
});

test("the record check refuses bad entries", () => {
  const ok = { ...LANGUAGE_REVIEW };
  assert.match(checkReviewRecord({ ...ok, ha: { status: "reviewed" } }).join(), /needs a date/);
  assert.match(checkReviewRecord({ ...ok, ha: { status: "reviewed", date: "2027-01-05", initials: "Amina Bello" } }).join(), /initials/);
  assert.match(checkReviewRecord({ ...ok, ha: { status: "ai-draft", date: "2027-01-05" } }).join(), /only to a reviewed/);
  assert.match(checkReviewRecord({ ...ok, ha: { status: "final" } }).join(), /only English/);
  assert.deepEqual(checkReviewRecord({ ...ok, ha: { status: "reviewed", date: "2027-01-05", initials: "AB" } }), []);
});

test("all five languages are reviewed, dated 10 December 2026, with no names", () => {
  for (const l of LANGS) assert.equal(isReviewed(l), true, l);
  assert.deepEqual([...REVIEWED_LANGS], LANGS.filter(isReviewed));
  for (const l of LANGS) assert.equal(reviewNote(l), l === "en" ? "" : "Reviewed by a native speaker");
  for (const l of LANGS) if (l !== "en") assert.deepEqual(LANGUAGE_REVIEW[l], { status: "reviewed", date: "2026-12-10" }, l);
});

test("docs/language-review.md shows the same status as the app", () => {
  const doc = readFileSync(path.join(__dirname, "../docs/language-review.md"), "utf8");
  for (const l of LANGS) {
    const row = doc.split("\n").find((x) => x.startsWith(`| ${LANG_NAMES[l]} |`));
    assert.ok(row, `${LANG_NAMES[l]} row`);
    const status = row.split("|").map((c) => c.trim()).filter(Boolean).pop();
    const want = { final: "final", "ai-draft": "AI draft, not yet reviewed", reviewed: "reviewed" }[LANGUAGE_REVIEW[l].status];
    assert.equal(status, want, LANG_NAMES[l]);
  }
});
