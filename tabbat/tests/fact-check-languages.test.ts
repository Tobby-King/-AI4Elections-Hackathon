/**
 * Every seed fact-check must answer in all five languages, with the same
 * numbers as the English. This checks presence and digits only. It cannot check
 * that a translation is correct: no native speaker has reviewed them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SEED_FACTCHECKS } from "../src/lib/seed-data";
import type { Lang } from "../src/lib/types";

const LANGS: Lang[] = ["en", "pcm", "ha", "yo", "ig"];
const OTHERS = LANGS.filter((l) => l !== "en");
const FEBRUARY: Record<Lang, RegExp> = {
  en: /20 February 2027/, pcm: /20 February 2027/, ha: /20 ga Fabrairu 2027/, yo: /20 Oṣù Èrèlè 2027/, ig: /20 Febụwarị 2027/,
};
const MORNING: Record<Lang, string> = { en: "am", pcm: " morning", ha: " na safe", yo: " àárọ̀", ig: " nke ụtụtụ" };
const AFTERNOON: Record<Lang, string> = { en: "pm", pcm: " afternoon", ha: " na rana", yo: " ọ̀sán", ig: " nke ehihie" };
const numbers = (s: string) => (s.match(/\d+(?::\d+)?/g) ?? []).sort();
const times = (s: string, l: Lang) => [...s.matchAll(/\d+:\d+/g)].map((m) => {
  const after = s.slice(m.index + m[0].length);
  const part = after.startsWith(MORNING[l]) ? "am" : after.startsWith(AFTERNOON[l]) ? "pm" : "?";
  return m[0] + part;
});

test("every seed fact-check has a summary in all five languages", () => {
  assert.equal(SEED_FACTCHECKS.length, 53);
  for (const f of SEED_FACTCHECKS)
    for (const l of LANGS) {
      const s = f.summary[l];
      assert.ok(s?.trim(), `${f.id} ${l} is missing`);
      assert.equal(s, s!.normalize("NFC"), `${f.id} ${l} is not in NFC form`);
      if (l !== "en") assert.notEqual(s, f.summary.en, `${f.id} ${l} is only a copy of the English`);
    }
});

test("numbers are the same as in the English, with none added", () => {
  for (const f of SEED_FACTCHECKS)
    for (const l of OTHERS) assert.deepEqual(numbers(f.summary[l]!), numbers(f.summary.en), `${f.id} ${l}`);
});

test("times keep the same order and the same half of the day", () => {
  const f = SEED_FACTCHECKS.find((x) => x.id === "fc-close-noon")!;
  for (const l of LANGS) assert.deepEqual(times(f.summary[l]!, l), ["8:30am", "2:30pm", "2:30pm"], l);
});

test("the date is whole, and February in Yoruba is written one way", () => {
  for (const f of SEED_FACTCHECKS) {
    if (FEBRUARY.en.test(f.summary.en)) for (const l of OTHERS) assert.match(f.summary[l]!, FEBRUARY[l], `${f.id} ${l}`);
    assert.doesNotMatch(f.summary.yo!, /Oṣù Kejì/, f.id);
  }
});

test("a translation names INEC, BVN, NIN or BVAS only where the English does, and keeps them", () => {
  for (const f of SEED_FACTCHECKS)
    for (const l of OTHERS)
      for (const w of ["INEC", "BVN", "NIN", "BVAS"])
        assert.equal(new RegExp(`\\b${w}\\b`).test(f.summary[l]!), new RegExp(`\\b${w}\\b`).test(f.summary.en), `${f.id} ${l} ${w}`);
});

test("translations stay about as short as the English", () => {
  for (const f of SEED_FACTCHECKS)
    for (const l of OTHERS) assert.ok(f.summary[l]!.length <= f.summary.en.length * 1.45, `${f.id} ${l}: ${f.summary[l]!.length} against ${f.summary.en.length}`);
});
