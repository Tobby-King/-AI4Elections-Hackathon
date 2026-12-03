/**
 * Altered-notice test. Cases and expected answers live in scripts/eval-altered.mts.
 * A test marked todo is a known fault in the app, not a wrong expectation.
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, run, wilson, type Report } from "../scripts/eval-altered.mjs";

/** Changed messages that are still called official. Remove a line once its test passes. */
const KNOWN_UNSAFE: Record<string, string> = {};
/** Unchanged notices that are not recognised. These are safe but unhelpful. */
const KNOWN_FALSE_ALARMS: Record<string, string> = {
  "ok-forward-other": "only a mark on its own line is recognised",
  "ok-punctuation": "a dash in place of the colon: normalize() keeps colons after words",
  "ok-invisible": "soft hyphen and direction marks are not stripped",
  "ok-date-format": "Hausa dates are not read as dates",
  "ok-weekday-dropped": "Hausa day names are not read as days",
  "ok-hausa-plain": "ƙ, ɓ and ɗ are different letters from k, b and d",
  "ok-phone-format": "phone spacing is part of the fingerprint",
};

let rep: Report;
before(async () => { rep = await run(); });
const list = (id: string) => rep.failures.filter((f) => f.category === id).slice(0, 3).map((f) => `${f.got}: ${f.input}`).join("\n");

for (const c of CATEGORIES) {
  const changed = c.expect !== "official";
  const todo = (changed ? KNOWN_UNSAFE : KNOWN_FALSE_ALARMS)[c.id];
  test(`${changed ? "changed, never official" : "harmless, still official"}: ${c.label}`, todo ? { todo: `KNOWN FAULT: ${todo}` } : {}, () => {
    const r = rep.categories.find((x) => x.id === c.id)!;
    assert.ok(r.n > 0, "no cases were made");
    if (changed) assert.equal(r.falseOfficial, 0, list(c.id));
    assert.equal(r.met, r.n, list(c.id));
  });
}

test("the altered-notice run is repeatable", async () => {
  const again = await run();
  assert.deepEqual(again.totals, rep.totals);
  assert.deepEqual(again.failures, rep.failures);
});

test("95% interval helper", () => {
  const [a, b] = wilson(0, 100);
  assert.equal(a, 0);
  assert.ok(Math.abs(b - 0.037) < 0.001);
});
