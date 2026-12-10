import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SEED_MESSAGES } from "../src/lib/seed-data";
process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-punct-"));

test("adding, removing or moving a comma or sentence end is never official", async () => {
  const T = await import("../src/lib/tabbat");
  let tried = 0;
  for (const m of SEED_MESSAGES) {
    const base = await T.verify(m.text, { channel: "api", enqueue: false });
    if (!["verified", "outdated"].includes(base.outcome)) continue;
    const bad: string[] = [];
    const words = m.text.split(" ");
    for (let i = 0; i < words.length - 1; i++) {
      const put = (w: string) => [...words.slice(0, i), w, ...words.slice(i + 1)].join(" ");
      if (/^[\p{L}\p{M}]+$/u.test(words[i]) && /^[\p{L}\p{M}]+$/u.test(words[i + 1])) bad.push(put(`${words[i]},`), put(`${words[i]}.`), put(`${words[i]};`));
      if (/^[\p{L}\p{M}]{3,}[.,]$/u.test(words[i]) && !/day,|Asabar,/i.test(words[i])) bad.push(put(words[i].slice(0, -1)));
    }
    for (const t of bad) {
      const r = await T.verify(t, { channel: "api", enqueue: false });
      tried++;
      assert.equal(r.outcome, "altered", t);
    }
    const end = await T.verify(m.text.replace(/\.$/, ""), { channel: "api", enqueue: false });
    assert.equal(end.outcome, base.outcome, "the last full stop may be lost");
  }
  assert.ok(tried > 100, String(tried));
});
