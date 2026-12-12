// The team's editor review of the 45 AI-drafted fact-checks: two different people must approve before one gives a verdict.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-test-"));

import * as T from "../src/lib/tabbat";
import { resetDbCache } from "../src/lib/store";
import { LABELS } from "../src/lib/i18n";
import { SYNTHETIC_FACTCHECKS } from "../src/lib/factchecks-synthetic";
import REVIEWS from "../src/lib/factchecks-review.json";
import { DRAFT_REVIEWER, checkReviewFile, editorReviewProblems, fingerprint, isApproved, reviewerIdFor } from "../src/lib/editor-review";
import { planEditorReview } from "../scripts/editor-review-csv";

before(() => {
  T.db();
});

const fc = SYNTHETIC_FACTCHECKS.find((f) => f.id === "fc-pvc-fee")!;
const fp = fingerprint(fc);
/** What the committed review file gives this entry: the tests below must pass before and after the team's review. */
const FILE_ID = fc.reviewerId;
const rec = (o: Record<string, unknown> = {}) => ({ editor: "Tobi", approver: "Ada", date: "2026-12-12", decision: "approved", checked: fp, ...o });
const current = new Map(SYNTHETIC_FACTCHECKS.map((f) => [f.id, fingerprint(f)]));
const sheet = (...rows: string[]) => ["id,decision,editor,approver,note", ...rows].join("\r\n");

test("the committed review file is valid and every approval matches today's text", () => {
  assert.deepEqual(checkReviewFile(REVIEWS as Record<string, unknown>, current), []);
});

test("two-person rule: the same person twice, or a missing name, is never an approval", () => {
  assert.ok(isApproved(rec(), fp));
  assert.equal(reviewerIdFor(rec(), fp), "team-review:Tobi+Ada");
  for (const bad of [rec({ approver: "Tobi" }), rec({ approver: " tobi " }), rec({ approver: "" }), rec({ editor: "  " }), rec({ editor: undefined })]) {
    assert.ok(editorReviewProblems(bad).length > 0, JSON.stringify(bad));
    assert.equal(reviewerIdFor(bad, fp), DRAFT_REVIEWER);
  }
  assert.match(editorReviewProblems(rec({ approver: "TOBI" })).join(), /two different people/);
  assert.ok(editorReviewProblems(rec({ editor: "tobi@example.com" })).length > 0, "no emails");
  assert.ok(editorReviewProblems(rec({ editor: "08012345678" })).length > 0, "no phone numbers");
});

test("rejected, missing, malformed or out-of-date records stay unreviewed drafts", () => {
  for (const r of [undefined, null, {}, rec({ decision: "rejected" }), rec({ decision: "yes" }), rec({ date: "12/12/2026" }), rec({ checked: "00000000" }), rec({ extra: 1 })]) {
    assert.equal(reviewerIdFor(r, fp), DRAFT_REVIEWER, JSON.stringify(r));
  }
  assert.ok(T.isUnreviewedDraft({ reviewerId: reviewerIdFor(rec({ decision: "rejected" }), fp) }));
  assert.ok(!T.isUnreviewedDraft({ reviewerId: reviewerIdFor(rec(), fp) }));
});

test("an approved entry gives a verdict; rejected or missing does not", async () => {
  const stored = T.db().state.factChecks.find((f) => f.id === fc.id)!;
  const en = fc.variants.find((v) => v.lang === "en")!.text;
  try {
    stored.reviewerId = reviewerIdFor(undefined, fp);
    assert.ok(T.isUnreviewedDraft(stored), "no record: a draft");
    assert.notEqual((await T.verify(en, { channel: "web", enqueue: false })).outcome, "factcheck");
    stored.reviewerId = reviewerIdFor(rec({ decision: "rejected", note: "rating too strong" }), fp);
    assert.notEqual((await T.verify(en, { channel: "web", enqueue: false })).outcome, "factcheck");
    stored.reviewerId = reviewerIdFor(rec({ approver: "Tobi" }), fp);
    assert.notEqual((await T.verify(en, { channel: "web", enqueue: false })).outcome, "factcheck");

    stored.reviewerId = reviewerIdFor(rec(), fp);
    const r = await T.verify(en, { channel: "web", enqueue: false });
    assert.equal(r.outcome, "factcheck");
    assert.equal(r.factCheck?.id, fc.id);
    assert.equal(r.factCheck?.draftTranslation, undefined, "the English summary is what the editors checked");

    // The other languages are still AI-drafted: the answer says so until a native speaker checks them.
    let other = 0;
    for (const lang of ["pcm", "ha", "yo", "ig"] as const) {
      for (const v of fc.variants.filter((x) => x.lang === lang)) {
        const o = await T.verify(v.text, { channel: "web", enqueue: false, lang });
        if (o.outcome !== "factcheck") continue;
        other++;
        assert.equal(o.factCheck?.draftTranslation, true, lang);
        assert.ok(o.body.includes(LABELS[lang].draft), `${lang} body says draft translation`);
      }
    }
    assert.ok(other > 0, "at least one non-English variant gave the verdict");
  } finally {
    stored.reviewerId = FILE_ID;
  }
});

test("a store seeded earlier follows the review file on the next start", () => {
  const d = T.db();
  const i = d.state.factChecks.findIndex((f) => f.id === fc.id);
  // A copy, as if approved before, but the review file now says otherwise.
  d.state.factChecks[i] = { ...structuredClone(d.state.factChecks[i]), reviewerId: "team-review:Someone+Else", draftLangs: undefined };
  d.save();
  resetDbCache();
  const again = T.db();
  assert.notEqual(again, d, "the store was read again");
  assert.equal(again.state.factChecks.find((f) => f.id === fc.id)!.reviewerId, FILE_ID);
  assert.deepEqual(again.state.factChecks.find((f) => f.id === fc.id)!.draftLangs, fc.draftLangs);
  assert.ok(again.state.audit.some((a) => a.action === "seed-factchecks.reviewed"));
});

test("apply script: a good sheet becomes records; empty rows are skipped", () => {
  const p = planEditorReview(sheet("fc-pvc-fee,Approved,Tobi,Ada,", "fc-pvc-deadline-never,rejected,Ada,Tobi,needs a softer rating", "fc-pvc-sell-safe,,,,"), current, {}, "2026-12-12");
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.skipped, ["fc-pvc-sell-safe"]);
  assert.equal(p.records["fc-pvc-fee"].decision, "approved");
  assert.equal(p.records["fc-pvc-fee"].checked, fp);
  assert.equal(p.records["fc-pvc-deadline-never"].decision, "rejected");
  assert.equal(p.records["fc-pvc-deadline-never"].note, "needs a softer rating");
  assert.equal(reviewerIdFor(p.records["fc-pvc-fee"], fp), "team-review:Tobi+Ada");
});

test("apply script: any bad row means nothing is written, with a clear reason", () => {
  const cases: [string, RegExp][] = [
    ["fc-not-real,approved,Tobi,Ada,", /unknown id "fc-not-real"/],
    ["fc-pvc-fee,approved,Tobi,Tobi,", /two different people/],
    ["fc-pvc-fee,approved,Tobi,,", /approver is missing/],
    ["fc-pvc-fee,approved,,Ada,", /editor is missing/],
    ["fc-pvc-fee,maybe,Tobi,Ada,", /decision must be/],
    ["fc-pvc-fee,,Tobi,Ada,", /decision is missing/],
  ];
  for (const [row, why] of cases) {
    const p = planEditorReview(sheet("fc-pvc-deadline-never,approved,Tobi,Ada,", row), current, {}, "2026-12-12");
    assert.match(p.errors.join("\n"), why, row);
    assert.deepEqual(p.records, {}, `${row}: nothing to write`);
  }
  assert.match(planEditorReview(sheet("fc-pvc-fee,approved,Tobi,Ada,", "fc-pvc-fee,approved,Tobi,Ada,"), current, {}, "2026-12-12").errors.join(), /also on line 2/);
  assert.match(planEditorReview("id,decision,editor\nfc-pvc-fee,approved,Tobi", current, {}, "2026-12-12").errors.join(), /missing column/);
});

test("apply script: an untouched sheet approves nothing", () => {
  const blank = sheet(...SYNTHETIC_FACTCHECKS.map((f) => `${f.id},,,,`));
  const p = planEditorReview(blank, current, {}, "2026-12-12");
  assert.deepEqual(p.errors, []);
  assert.deepEqual(p.records, {});
  assert.equal(p.skipped.length, 45);
});
