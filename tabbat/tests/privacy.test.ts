import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-privacy-"));

test("phone numbers in common forms, emails, handles and profile links are removed", async () => {
  const { redact } = await import("../src/lib/tabbat");
  for (const n of ["08031234567", "+2348031234567", "+234 803 123 4567", "234-803-123-4567", "0803.123.4567"]) {
    assert.equal(redact(`call ${n} now`), "call [phone] now", n);
  }
  assert.equal(redact("see t.me/somebody today"), "see [link] today");
  assert.doesNotMatch(redact("write a@b.com or @someone"), /a@b|someone/);
  assert.equal(redact("The election holds on 20 February 2027 at 8:30am"), "The election holds on 20 February 2027 at 8:30am");
});

test("a bad retention setting never deletes the whole queue", async () => {
  const T = await import("../src/lib/tabbat");
  await T.verify("Purple Harbour polling unit opens only for people with red umbrellas", { channel: "web" });
  const before = T.queue("all").length;
  assert.ok(before > 0);
  process.env.TABBAT_RETENTION_DAYS = "soon";
  T.purgeExpired();
  assert.equal(T.queue("all").length, before);
});
