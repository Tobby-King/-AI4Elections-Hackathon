/**
 * Colour contrast of the theme (WCAG 2.1 AA): text colours must reach 4.5:1
 * on every solid surface, in light and dark. Measured from globals.css.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { over, parseColour, ratio, surface, themes } from "../scripts/contrast";

const TEXT = ["label", "label-2", "label-3", "tint-text", "brand", "green-text", "orange-text", "red-text", "indigo-text"];
const SOLID = ["bg", "bg-2", "bg-3", "bg-elevated", "sidebar"];

test("the contrast maths matches known values", () => {
  assert.equal(ratio([0, 0, 0], [255, 255, 255]).toFixed(1), "21.0");
  assert.equal(ratio([118, 118, 118], [255, 255, 255]).toFixed(2), "4.54");
});

for (const [name, t] of Object.entries(themes())) {
  test(`${name} theme: text colours reach 4.5:1 on every surface`, () => {
    for (const text of TEXT) for (const on of SOLID) {
      const s = surface(t, on);
      const c = parseColour(t[text]);
      assert.ok(c, `${text} is a colour`);
      const r = ratio(over(c, s), s);
      assert.ok(r >= 4.5, `${text} on ${on}: ${r.toFixed(2)}`);
    }
  });

  test(`${name} theme: dark text on the lime fill reaches 4.5:1`, () => {
    const lime = parseColour(t["lime"])!, on = parseColour(t["on-lime"])!;
    assert.ok(ratio([on[0], on[1], on[2]], [lime[0], lime[1], lime[2]]) >= 4.5);
  });
}
