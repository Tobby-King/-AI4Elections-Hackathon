import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-review-"));

test("a review item is handled once, and only with a known rating", async () => {
  const T = await import("../src/lib/tabbat");
  const [a, b] = T.queue("open");
  assert.throws(() => T.approve(a.id, "tester", { claim: "x", rating: "nonsense" as never, summary: { en: "y" } }), /unknown rating/);
  T.approve(a.id, "tester", { claim: "x", rating: "missing-context", summary: { en: "y" } });
  assert.throws(() => T.dismiss(a.id, "tester", ""), /already handled/);
  T.dismiss(b.id, "tester", "");
  assert.throws(() => T.dismiss(b.id, "tester", ""), /already handled/);
});
