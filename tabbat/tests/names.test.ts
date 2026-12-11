/**
 * Name redaction (src/lib/names.ts). The cases below are the hand-written
 * check set counted in docs/name-redaction.md. Known misses are tested as
 * misses, so the note stays true when the code changes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-names-"));
process.env.MONITOR_SCHEDULER = "off";

import { NAME_LIST, NOT_NAMES, redactNames } from "../src/lib/names";
import { NIGERIAN_STATES } from "../src/lib/triage";

/** Each has a private person's name; [expected output]. */
const CAUGHT: [string, string][] = [
  ["Call Chinedu Okafor, he has the new polling list", "Call [name], he has the new polling list"],
  ["Adébáyọ̀ Ọlátúnjí said the PVC collection has ended", "[name] said the PVC collection has ended"],
  ["Ask Aisha Bello at the ward office", "Ask [name] at the ward office"],
  ["Alhaji Dantata says voting in Kano moves to Sunday", "Alhaji [name] says voting in Kano moves to Sunday"],
  ["Mrs. Ngozi Smith told us the INEC office is closed", "Mrs. [name] told us the INEC office is closed"],
  ["Mallam Garba is paying people to collect PVCs", "Mallam [name] is paying people to collect PVCs"],
  ["Na Emeka talk am say the election don shift", "Na [name] talk am say the election don shift"],
  ["Kabiru's shop is now a polling unit", "[name]'s shop is now a polling unit"],
  ["Send your PVC number to Funmilayo Adeyemi", "Send your PVC number to [name]"],
  ["Ibrahim Musa and Halima Yusuf are the new returning officers", "[name] and [name] are the new returning officers"],
  ["Efosa Omoregie from Benin confirmed it", "[name] from Benin confirmed it"],
  ["Terver said voting in Makurdi is cancelled", "[name] said voting in Makurdi is cancelled"],
  ["Chief Okonkwo don close the polling unit", "Chief [name] don close the polling unit"],
  ["Pastor Tunde announced the new date in church", "Pastor [name] announced the new date in church"],
  ["Malam Yakubu ya ce zaben ya koma Lahadi", "Malam [name] ya ce zaben ya koma Lahadi"],
  ["Nkechi Eze sent the voice note", "[name] sent the voice note"],
  ["CHINEDU OKAFOR SENT THIS", "[name] SENT THIS"],
];

/** No private person's name: must come back unchanged. */
const KEPT = [
  "INEC says polling units in Lagos will open at 8am",
  "Bola Tinubu has withdrawn from the race",
  "Peter Obi and Atiku Abubakar will debate on Sunday",
  "Prof. Mahmood Yakubu announced the timetable",
  "Rabiu Kwankwaso visited Kano yesterday",
  "Ọjọ́ ìdìbò ti yí padà sí ọjọ́ Àìkú",
  "Ọba ìlú sọ pé kí gbogbo ènìyàn dìbò",
  "Eze ndị Igbo kwuru na ntuli aka agaghị eme",
  "Ba a sani ba ko zabe zai yi a ranar Asabar",
  "Grace and Blessing are words, not always names: Sunday service holds",
  "Voting holds in Ekiti, Osun, Oyo and Ogun",
  "Annabi Muhammad ya ce a yi gaskiya",
];

/** Known misses, kept as tests so docs/name-redaction.md stays true. */
const MISSED = [
  "John Smith has the new list",            // not a Nigerian name on the list, no title
  "chinedu okafor sent this",               // all lower case
  "Ade said the poll moved",                // short name left out: also a word ("crown")
  "Uche will share the result sheet",       // left out: also a word ("mind")
  "Gov. Seyi Makinde is a public figure",   // kept on purpose
];

/** Kept wrongly removed (false positives), for the note. */
const WRONG: [string, string][] = [
  ["Yakubu said the timetable is final", "[name] said the timetable is final"], // the INEC chairman, called by surname only
  ["Vote at Musa Yar'Adua Way", "Vote at [name] Way"],                          // a road named after a person
];

test("names of private people are removed, with tone marks or without", () => {
  for (const [input, want] of CAUGHT) assert.equal(redactNames(input).text, want, input);
});

test("public figures, everyday words and places stay", () => {
  for (const input of KEPT) assert.equal(redactNames(input).text, input, input);
});

test("known misses and wrong removals, as documented", () => {
  for (const input of MISSED) assert.deepEqual(redactNames(input).names, [], `missed: ${input}`);
  for (const [input, want] of WRONG) assert.equal(redactNames(input).text, want, input);
});

test("the list holds no state name and none of the left-out words", () => {
  for (const s of NIGERIAN_STATES) assert.ok(!NAME_LIST.has(s.toLowerCase()), s);
  for (const w of NOT_NAMES) assert.ok(!NAME_LIST.has(w), w);
  assert.ok(NAME_LIST.size > 250, String(NAME_LIST.size));
});

test("the queue stores the message without the name, and different names are different tickets", async () => {
  const T = await import("../src/lib/tabbat");
  assert.equal(T.redact("Call Chinedu Okafor on 08031234567"), "Call [name] on [phone]");
  const a = await T.verify("Chinedu Okafor says INEC moved voting in Ikeja to Monday, share this", { channel: "web" });
  const b = await T.verify("Aisha Bello says INEC moved voting in Ikeja to Monday, share this", { channel: "web" });
  const c = await T.verify("Chinedu Okafor says INEC moved voting in Ikeja to Monday, share this", { channel: "sms" });
  const items = T.queue("all");
  const qa = items.find((q) => q.ticket === a.ticket)!;
  assert.equal(qa.text, "[name] says INEC moved voting in Ikeja to Monday, share this");
  assert.notEqual(a.ticket, b.ticket, "another name is another claim");
  assert.equal(a.ticket, c.ticket, "the same name joins the same ticket");
  assert.ok(!JSON.stringify(items).includes("Okafor"));
});
