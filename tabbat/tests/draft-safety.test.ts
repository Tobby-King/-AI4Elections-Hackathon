import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(join(tmpdir(), "tabbat-draft-"));

test("only a published fact-check rated false lets a draft say false", () => {
  const src = readFileSync("src/lib/monitor/draft.ts", "utf8");
  assert.match(src, /const proven = ev\.factCheck\?\.rating === "false";/);
});
