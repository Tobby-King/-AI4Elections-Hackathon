import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { FITTED, extractFeatures, fold, score, trainTriage } from "../src/lib/triage";
import { loadTriage, meanReads, nearCopies } from "../scripts/triage-eval-lib";
import { refuseSealed } from "../scripts/sealed";

const SETS = path.resolve("scripts/eval-sets");
const rank = (text: string) => score(extractFeatures(text, ["whatsapp"], 1));

test("the frozen weights are what the development set gives", () => {
  const rows = loadTriage(path.join(SETS, "triage-dev.jsonl")).filter((r) => !r.ambiguous);
  const copies = nearCopies(rows.map((r) => fold(r.text)));
  const m = trainTriage(rows.map((r, i) => ({ ...r, copies: copies[i] })));
  assert.equal(m.trainedOn, FITTED.trainedOn);
  for (const [k, w] of Object.entries(FITTED.weights)) assert.ok(Math.abs(m.weights[k] - w) < 0.002, `${k}: ${m.weights[k]} vs ${w}`);
  assert.ok(Math.abs(m.bias - FITTED.bias) < 0.002);
});

test("the sealed triage set is unchanged and other scripts refuse it", () => {
  const meta = JSON.parse(readFileSync(path.join(SETS, "triage-sealed.meta.json"), "utf8"));
  assert.equal(createHash("sha256").update(readFileSync(path.join(SETS, "triage-sealed.jsonl"))).digest("hex"), meta.sha256);
  assert.throws(() => refuseSealed("triage-sealed.jsonl"));
  assert.doesNotThrow(() => refuseSealed("triage-dev.jsonl"));
});

test("a rumour outranks its denial, a question about it and a harmless chain message", () => {
  const rumour = rank("They have moved the governorship vote to Monday. Stay at home on Saturday.");
  assert.ok(rumour.score > rank("FAKE: the governorship vote has not moved. It is still on Saturday. Ignore that message.").score);
  assert.ok(rumour.score > rank("Is it true they moved the governorship vote to Monday?").score);
  assert.ok(rumour.score > rank("URGENT! Pray for our nation this Saturday. Share with 10 people.").score);
  assert.match(rumour.reasons.join(" | "), /stay at home/);
});

test("cues work without tone marks and in each language", () => {
  // Written for this test; not from either set.
  assert.equal(rank("Ẹ má jáde lọ dìbò").score, rank("E ma jade lo dibo").score);
  for (const [harm, calm] of [
    ["An dage zabe zuwa Litinin. Ku zauna a gida ranar Asabar.", "Ku zo rumfar zabe da wuri ranar Asabar."],
    ["Wọ́n ti sún ìdìbò sí Ọjọ́ Ajé, ẹ má jáde.", "Ẹ jẹ́ ká dìbò ní àlàáfíà."],
    ["E kagburu ntuli aka, nọrọ n'ụlọ.", "Ka anyị tụọ vootu n'udo."],
    ["Dem don shift election, no comot house Saturday.", "Make una go vote early Saturday."],
  ]) assert.ok(rank(harm).score > rank(calm).score, harm);
});

test("near-copies are counted from the text alone", () => {
  const c = nearCopies(["inec has moved the vote to sunday share", "inec has moved the vote to sunday pls share", "football tonight at the stadium"].map(fold));
  assert.deepEqual(c, [2, 2, 1]);
});

test("reads-to-share counts the messages read until the share is found", () => {
  const rows = [{ s: 1, y: true }, { s: 0.9, y: false }, { s: 0.8, y: true }, { s: 0.1, y: false }];
  assert.equal(meanReads(rows, 0.5), 1);
  assert.equal(meanReads(rows, 1), 3);
});
