import { test } from "node:test";
import assert from "node:assert/strict";
import { identifyLanguage } from "../src/lib/langid";
import { LANG_CASES } from "../scripts/eval-data";

test("held-out language set: never confidently wrong", () => {
  for (const c of LANG_CASES) {
    const g = identifyLanguage(c.text);
    if (g.certain) assert.equal(g.lang, c.lang, c.text);
  }
});

test("detects without diacritics and asks on very short or empty text", () => {
  assert.equal(identifyLanguage("won ti sun idibo aare siwaju").lang, "yo");
  assert.equal(identifyLanguage("ebugharila ntuli aka gaa izu na abia").lang, "ig");
  assert.equal(identifyLanguage("an dage zabe zuwa mako mai zuwa").lang, "ha");
  assert.equal(identifyLanguage("Dem talk say INEC don shift am").lang, "pcm");
  assert.equal(identifyLanguage("TB-K4Z3").certain, false);
  assert.equal(identifyLanguage("ok").certain, false);
});
