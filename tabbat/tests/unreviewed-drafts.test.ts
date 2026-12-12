// AI-drafted fact-checks that no person has reviewed may be matched, but must never give the voter a verdict.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-test-"));

import * as T from "../src/lib/tabbat";
import { ClaimMatcher } from "../src/lib/matcher";
import { SYNTHETIC_FACTCHECKS } from "../src/lib/factchecks-synthetic";
import { SEED_FACTCHECKS } from "../src/lib/seed-data";
import REVIEWS from "../src/lib/factchecks-review.json";

before(() => {
  T.db();
});

// Only entries an editor and a different approver approved (factchecks-review.json) are reviewed; see tests/editor-review.test.ts.
const approved = new Set(Object.entries(REVIEWS as Record<string, { decision?: string }>).filter(([, r]) => r.decision === "approved").map(([id]) => id));
const DRAFTS = SYNTHETIC_FACTCHECKS.filter((f) => !approved.has(f.id));

test("every AI-drafted seed fact-check no team pair approved is marked unreviewed", () => {
  assert.equal(SYNTHETIC_FACTCHECKS.length, 45);
  for (const f of DRAFTS) assert.ok(T.isUnreviewedDraft(f), f.id);
  for (const f of SYNTHETIC_FACTCHECKS.filter((x) => approved.has(x.id))) assert.match(f.reviewerId, /^team-review:.+\+.+$/, f.id);
  for (const f of SEED_FACTCHECKS.filter((x) => !SYNTHETIC_FACTCHECKS.includes(x))) assert.ok(!T.isUnreviewedDraft(f), f.id);
});

test("an unreviewed draft can never produce a verdict, in any language", async () => {
  const m = new ClaimMatcher(SEED_FACTCHECKS);
  let matched = 0;
  for (const f of DRAFTS) {
    for (const v of f.variants) {
      const text = typeof v === "string" ? v : (v as { text: string }).text;
      const lang = typeof v === "string" ? "en" : (v as { lang?: string }).lang ?? "?";
      if (m.rank(text, 1)[0]?.same) matched++;
      const r = await T.verify(text, { channel: "web", enqueue: false });
      assert.notEqual(r.outcome, "factcheck", `${f.id} (${lang}) gave a verdict: ${text}`);
      assert.equal(r.factCheck, undefined);
    }
  }
  // The matcher does find them; only the verdict is withheld. (With all 45 still drafts: more than 100 matched.)
  const total = DRAFTS.reduce((n, f) => n + f.variants.length, 0);
  assert.ok(matched > (DRAFTS.length === 45 ? 100 : total / 3), `only ${matched} of ${total} variants matched`);
});

test("a reviewed seed fact-check still gives a verdict", async () => {
  const r = await T.verify("Abeg una hear say INEC don shift the presidential election go next week? make una no comot house saturday", { channel: "web", enqueue: false });
  assert.equal(r.outcome, "factcheck");
});
