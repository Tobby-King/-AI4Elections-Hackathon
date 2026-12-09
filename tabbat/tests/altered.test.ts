/**
 * Altered-notice test. Cases and expected answers live in scripts/eval-altered.mts.
 * A known fault is a fault in the app, not a wrong expectation. Each has a
 * ceiling: the number of misses when it was recorded. More misses than that
 * fail the test; fewer are fine (lower the ceiling when that happens).
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, run, wilson, type Report } from "../scripts/eval-altered.mjs";

interface Known { why: string; max: number }
/** Changed messages that are still called official. Must stay empty: a changed message is never official. */
const KNOWN_UNSAFE: Record<string, Known> = {};
/** Unchanged notices that are not recognised. These are safe but unhelpful. Ceilings recorded at commit 8134454. */
const KNOWN_FALSE_ALARMS: Record<string, Known> = {
  "ok-forward-other": { why: "only a mark on its own line is recognised", max: 40 },
  "ok-punctuation": { why: "a dash in place of the colon: normalize() keeps colons after words", max: 8 },
  "ok-invisible": { why: "soft hyphen and direction marks are not stripped", max: 44 },
  "ok-date-format": { why: "Hausa dates are not read as dates", max: 4 },
  "ok-weekday-dropped": { why: "Hausa day names are not read as days", max: 1 },
  "ok-hausa-plain": { why: "ƙ, ɓ and ɗ are different letters from k, b and d", max: 3 },
  "ok-phone-format": { why: "phone spacing is part of the fingerprint", max: 3 },
};

let rep: Report;
before(async () => { rep = await run(); });
const list = (id: string) => rep.failures.filter((f) => f.category === id).slice(0, 3).map((f) => `${f.got}: ${f.input}`).join("\n");

for (const c of CATEGORIES) {
  const changed = c.expect !== "official";
  const known = (changed ? KNOWN_UNSAFE : KNOWN_FALSE_ALARMS)[c.id];
  const name = `${changed ? "changed, never official" : "harmless, still official"}: ${c.label}`;
  test(known ? `${name} (KNOWN FAULT: ${known.why}; at most ${known.max} misses)` : name, () => {
    const r = rep.categories.find((x) => x.id === c.id)!;
    assert.ok(r.n > 0, "no cases were made");
    if (changed) assert.equal(r.falseOfficial, 0, list(c.id));
    assert.ok(r.n - r.met <= (known?.max ?? 0), `${r.n - r.met} of ${r.n} missed\n${list(c.id)}`);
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
