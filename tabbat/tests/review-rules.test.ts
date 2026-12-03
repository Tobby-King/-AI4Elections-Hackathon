import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-review-"));

test("a review item is handled once, and only with a known rating", async () => {
  const T = await import("../src/lib/tabbat");
  for (const text of ["Zebra Bridge polling unit will open at midnight for voters from the island", "Collation officers in Kiwi Town say voters need a library card and two photos"]) await T.verify(text, { channel: "web" });
  const [a, b] = T.queue("open");
  assert.ok(a && b, "both messages reached the review queue");
  assert.throws(() => T.approve(a.id, "tester", { claim: "x", rating: "nonsense" as never, summary: { en: "y" } }), /unknown rating/);
  T.approve(a.id, "tester", { claim: "x", rating: "missing-context", summary: { en: "y" } });
  assert.throws(() => T.dismiss(a.id, "tester", ""), /already handled/);
  T.dismiss(b.id, "tester", "");
  assert.throws(() => T.dismiss(b.id, "tester", ""), /already handled/);
});
