/**
 * Notice status cases shared with the phone apps (ios/TabbatTests/status-cases.json).
 * The iPhone and Android tests expect the same status for each case, so all three follow one set of rules.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIndex, messageStatus, verifyChain } from "../src/lib/registry";
import type { RegistryEntry } from "../src/lib/types";

const fixture = JSON.parse(readFileSync(new URL("../ios/TabbatTests/status-cases.json", import.meta.url), "utf8")) as {
  entries: RegistryEntry[];
  cases: { messageId: string; now: string; status: string; why: string }[];
};

test("the shared status list is a sound signed list with no private keys", () => {
  assert.deepEqual(verifyChain(fixture.entries).errors, []);
  assert.doesNotMatch(JSON.stringify(fixture), /PRIVATE KEY|privateKey/);
});

test("the server gives each shared case the status the phones expect", () => {
  const idx = buildIndex(fixture.entries);
  assert.ok(fixture.cases.length >= 5);
  for (const c of fixture.cases) {
    const m = idx.messages.get(c.messageId);
    assert.ok(m, c.messageId);
    assert.equal(messageStatus(m, idx, new Date(c.now)), c.status, `${c.messageId} at ${c.now}: ${c.why}`);
  }
});
