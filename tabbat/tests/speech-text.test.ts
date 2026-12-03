import { test } from "node:test";
import assert from "node:assert/strict";
import { toSpeech } from "../src/lib/speech-text";

test("reads symbols, codes and acronyms naturally", () => {
  assert.equal(toSpeech("High risk (70+) is the largest group, with 1 of 2 (50%)."), "High risk, 70 and above, is the largest group, with 1 of 2, 50 percent.");
  assert.equal(toSpeech("Checked TB-K4Z3 · ticket TQ-7GPB"), "Checked T B, K 4 Z 3, ticket T Q, 7 G P B");
  assert.equal(toSpeech("Counts <5 are hidden"), "Counts fewer than 5 are hidden");
  assert.equal(toSpeech("Bring your PVC, not your NIN"), "Bring your P V C, not your N I N");
  assert.equal(toSpeech("Medium (40–69)"), "Medium, 40 to 69");
});
