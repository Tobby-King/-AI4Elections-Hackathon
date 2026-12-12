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

before(() => {
  T.db();
});

test("every AI-drafted seed fact-check is marked unreviewed", () => {
  assert.equal(SYNTHETIC_FACTCHECKS.length, 45);
  for (const f of SYNTHETIC_FACTCHECKS) assert.ok(T.isUnreviewedDraft(f), f.id);
  for (const f of SEED_FACTCHECKS.filter((x) => !SYNTHETIC_FACTCHECKS.includes(x))) assert.ok(!T.isUnreviewedDraft(f), f.id);
});

test("an unreviewed draft can never produce a verdict, in any language", async () => {
  const m = new ClaimMatcher(SEED_FACTCHECKS);
  let matched = 0;
  for (const f of SYNTHETIC_FACTCHECKS) {
    for (const v of f.variants) {
      const text = typeof v === "string" ? v : (v as { text: string }).text;
      const lang = typeof v === "string" ? "en" : (v as { lang?: string }).lang ?? "?";
      if (m.rank(text, 1)[0]?.same) matched++;
      const r = await T.verify(text, { channel: "web", enqueue: false });
      assert.notEqual(r.outcome, "factcheck", `${f.id} (${lang}) gave a verdict: ${text}`);
      assert.equal(r.factCheck, undefined);
    }
  }
  // The matcher does find them; only the verdict is withheld.
  assert.ok(matched > 100, `only ${matched} variants matched`);
});

test("a reviewed seed fact-check still gives a verdict", async () => {
  const r = await T.verify("Abeg una hear say INEC don shift the presidential election go next week? make una no comot house saturday", { channel: "web", enqueue: false });
  assert.equal(r.outcome, "factcheck");
});
