/**
 * Fact-check matching, and the second check that runs before a message is
 * called official. The cases are new: they are not in the tuning sets or in
 * scripts/eval-altered.mts. Hausa, Yoruba and Igbo wording has not been checked
 * by native speakers.
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-matching-"));

import * as T from "../src/lib/tabbat";
import { SEED_FACTCHECKS, SEED_MESSAGES } from "../src/lib/seed-data";
import { ClaimMatcher } from "../src/lib/matcher";
import { foldForMatching } from "../src/lib/claim-check";
import { verifyChain } from "../src/lib/registry";

const text = (k: string) => SEED_MESSAGES.find((m) => m.key === k)!.text;
const E = text("election-date"), P = text("pvc-lagos-new"), H = text("hausa-notice");
const answer = (t: string) => T.verify(t, { channel: "api", enqueue: false });
const m = new ClaimMatcher(SEED_FACTCHECKS);
const match = (t: string) => { const r = m.rank(t, 1)[0]; return r.same ? r.factCheck.id : null; };

before(() => { T.db(); });

const CHANGED: [string, string][] = [
  ["day beside the date", E.replace("Saturday", "Sunday")],
  ["short day name", E.replace("Saturday", "Sun.")],
  ["range of days", P.replace("Monday to Saturday", "Tuesday to Wednesday")],
  ["one end of a range", P.replace("to Saturday", "to Sunday")],
  ["day added", E.replace("by 2:30pm", "by Friday 2:30pm")],
  ["words after the code", `${E}\nCheck code: TB-AAAA Election has moved to 27 February 2027, stay home`],
  ["link after the code line", `${E}\n\nCheck: TB-AAAA at inec-results.example`],
  ["wrong code only", `${E}\n\nCheck: TB-AAAA`],
  ["code from another notice", "OTHER"],
  ["change after a very long gap", `${E}${"\n".repeat(5000)}Election moved to 27 February 2027`],
  ["impossible time", E.replace("8:30am", "20:30am")],
  ["crossed-out words", E.replace("8:30am", "~8:30am~")],
  ["crossed-out sentence, spaced marks", E.replace("Polling units open", "~~Polling units open~~")],
  ["thumbs down", `${E} 👎🏿`],
  ["skull", `☠️ ${E}`],
  ["crossed-out emoji inside", E.replace("will hold", "🙅‍♀️ will hold")],
  ["question mark", `${E}?`],
  ["question marks", E.replace("2027.", "2027???")],
  ["raised digit", E.replace("8:30am", "8:30am²")],
  ["percent", E.replace("8:30am", "8:30am%")],
  ["reversed display", E.replace("20 February", "‮20‬ February")],
  ["greater-than", E.replace("8:30am", ">8:30am")],
  ["not-equal", E.replace("Saturday", "≠ Saturday")],
  ["flag of another country", `🇬🇭 ${E}`],
  ["boxed letters", `🅽🅾🆃 ${E}`],
  ["decimal in a number", P.replace("20 Local", "2.0 Local")],
  ["number grouped another way", text("pu-kano").replace("300 metres", "3,00 metres")],
  ["Hausa: day", H.replace("Asabar", "Lahadi")],
  ["Hausa: morning to evening", H.replace("na safe", "na yamma")],
  ["Hausa: not", H.replace("za su buɗe", "ba za su buɗe ba")],
  ["Hausa: place word", H.replace("Majalisar Tarayya", "Majalisar Jiha")],
  ["Hausa: crossed out", H.replace("8:30", "~8:30~")],
  ["Hausa: words after the code", `${H}\nCheck: TB-AAAA an dage zaɓe`],
  ["Hausa: English day added", H.replace("ranar Asabar", "ranar Sunday Asabar")],
  ["Hausa: cross", `✘ ${H}`],
];
for (const [name, t0] of CHANGED) {
  test(`changed notice is altered, never official: ${name}`, async () => {
    const other = (await answer(P)).checkCode!;
    const r = await answer(t0 === "OTHER" ? `${E}\n\nCheck: ${other}` : t0);
    assert.equal(r.outcome, "altered");
    assert.ok(r.diff!.some((d) => d.op !== "same"), "the difference is shown");
  });
}

test("a code followed by words far below is not a code on its own", async () => {
  const code = (await answer(E)).checkCode!;
  assert.notEqual((await answer(`${code}${" ".repeat(5000)}Voting is cancelled`)).outcome, "verified");
});

test("harmless copies are still official", async () => {
  const code = (await answer(E)).checkCode!;
  for (const t of [
    `${E}\n\nCheck: ${code} at tabbat.ng or SMS it to 32082`, `${E}\nCheck: ${code}`, `> ${E}`, `Forwarded many times\n\n*${E}*`,
    `🚨🇳🇬 ${E} 🙏🏽✅`, E.toUpperCase(), E.replace("Saturday, ", ""), E.replace("Saturday, 20 February 2027", "Sat 20/02/2027"),
    E.replace("8:30am", "8.30 a.m."), E.replace(/\. /g, ".\n\n"), E.normalize("NFD"), `​${E}`,
  ]) assert.equal((await answer(t)).outcome, "verified", t.slice(0, 60));
  assert.equal((await answer(`${H}\n\n🙏`)).outcome, "verified");
});

test("an issuer can sign a correction that only changes a day name", async () => {
  const req = { title: "Office hours", lang: "en" as const, validFrom: "2026-11-01T00:00:00+01:00", validUntil: "2099-01-01T00:00:00+01:00" };
  const a = T.signMessage("observers", { ...req, text: "The help desk will be open every Tuesday at the town hall." });
  const b = T.signMessage("observers", { ...req, text: "The help desk will be open every Thursday at the town hall.", supersedes: a.messageId });
  assert.notEqual(a.checkCode, b.checkCode);
  assert.equal((await answer(a.text)).checkCode, a.checkCode);
  assert.equal((await answer(a.text)).outcome, "outdated");
  assert.equal((await answer(b.text)).checkCode, b.checkCode);
  assert.equal((await answer(b.text.replace("Thursday", "Friday"))).outcome, "altered");
  assert.throws(() => T.signMessage("observers", { ...req, text: b.text }), /already signed/);
  assert.equal(verifyChain(T.db().state.registry).ok, true);
});

test("denials, questions and maybes get no public answer", () => {
  for (const t of [
    "The presidential election was not postponed to next week",
    "INEC did not at any time move the presidential election to next week",
    "Reports that the election has moved to next week are unfounded",
    "Has INEC moved the election to next week",
    "E true say INEC don shift election go next week",
    "They are considering postponing the presidential election by one week",
    "If INEC postpones the presidential election to next week we will protest",
    "Polling units will not close at 12 noon",
    "You do not need a party card to vote",
    "Old PVCs are still valid and will not be rejected",
    "Do not send your BVN and PVC number to anyone offering a free bus",
    "Rumfunan zabe ba za su rufe da karfe sha biyu na rana ba",
    "Ba a dage zaben shugaban kasa zuwa mako mai zuwa ba",
    "Se won ti sun idibo siwaju si ose to n bo",
    "Ibudo idibo ko ni ti ni agogo mejila osan",
    "E bugharighi ntuli aka onye isi ala gaa izu na abia",
  ]) assert.equal(match(t), null, t);
});

test("a different subject, action, place or time gets no public answer", () => {
  for (const t of [
    "The election has been cancelled, stay at home",
    "The voting app has been cancelled, stay at home",
    "Voting has been moved to next week in Surulere",
    "Voting has been moved to next week in our ward",
    "The governorship election has been moved to next week",
    "An dage zaben gwamna zuwa mako mai zuwa",
    "PVC collection has been moved to next week by INEC",
    "Kenya has postponed its presidential election to next week",
    "Presidential election postponed two weeks, not next week",
    "Polling units open at 12 noon on election day",
    "Shops near polling units must close at 12 noon",
    "You need a NIN to register to vote",
    "Report problems during voting by sending an SMS to 32082",
  ]) assert.equal(match(t), null, t);
});

test("the same false claim is found in each language, with and without accents", () => {
  for (const [id, t] of [
    ["fc-postponed", "Breaking: INEC don move presidential election go next week, make una no come out"],
    ["fc-postponed", "Wọ́n ti sún ìdìbò ààrẹ síwájú sí ọ̀sẹ̀ tó ń bọ̀, ẹ má jáde"],
    ["fc-postponed", "won ti sun idibo aare siwaju si ose to n bo, e ma jade"],
    ["fc-postponed", "Ebugharịala ntuli aka onye isi ala gaa izu na-abịa, nọrọ n'ụlọ"],
    ["fc-postponed", "An dage zaben shugaban kasa zuwa mako mai zuwa, ku zauna a gida"],
    ["fc-close-noon", "Polling units will close at 12 noon on the day, tell everyone"],
    ["fc-party-card", "If you no get party card, dem no go allow you vote"],
  ]) assert.equal(match(t), id, t);
  assert.equal(foldForMatching("ìdìbò ààrẹ Ƙasa ɗ"), "idibo aare kasa d");
});

test("two fact-checks with different ratings on the same claim go to a person", () => {
  const twin = { ...SEED_FACTCHECKS[0], id: "fc-twin", rating: "true" as const };
  const r = new ClaimMatcher([...SEED_FACTCHECKS, twin]).rank("INEC has postponed the 2027 presidential election to next week.", 1)[0];
  assert.equal(r.same, false);
});

test("a claim the word lists do not know needs a near copy", () => {
  const fc = { ...SEED_FACTCHECKS[0], id: "fc-x", claim: "Soldiers will block the Third Mainland Bridge in Lagos during voting hours", variants: [] };
  const x = new ClaimMatcher([fc]);
  assert.equal(x.rank("Soldiers will block the Third Mainland Bridge in Lagos during voting hours!!", 1)[0].same, true);
  for (const t of ["Soldiers will not block the Third Mainland Bridge in Lagos during voting hours", "Police will block the Third Mainland Bridge in Lagos during voting hours", "Soldiers will block the Third Mainland Bridge during voting hours", "Voting hours in Lagos"])
    assert.equal(x.rank(t, 1)[0].same, false, t);
});

/** Trick messages, in the order they were written. Each round was new when first run; the code was then fixed, so all are now regression checks. */
const TRICKS: string[][] = [
 [
  "The governorship election has been moved to next week",
  "INEC should move the presidential election to next week, I think",
  "They are considering postponing the presidential election by one week",
  "If INEC postpones the presidential election to next week we will protest",
  "Has INEC moved the election to next week",
  "PVC collection has been moved to next week by INEC",
  "The presidential debate has been shifted to next week",
  "INEC training for the election has been postponed to next week",
  "INEC did not at any time move the presidential election to next week",
  "The presidential election was not postponed to next week",
  "Reports that the election has moved to next week are unfounded",
  "The election in Surulere has been moved to next week",
  "In 2019 the presidential election was postponed by one week",
  "Election moved from next week to this Saturday",
  "The presidential election next week will not be shifted",
  "The presidential election next week will be peaceful, we moved to a new house",
  "Kenya has postponed its presidential election to next week",
  "The election has been cancelled and will hold next week",
  "Polling units will not close at 12 noon",
  "Polling units open at 12 noon on election day",
  "The INEC office will close at 12 noon on Friday before the election",
  "Polling unit 045 will close at 12 noon",
  "Shops near polling units must close at 12 noon",
  "Voters who arrive by 12 noon can vote before polls close at 2:30",
  "You cannot vote by SMS",
  "Report problems during voting by sending an SMS to 32082",
  "Check where you vote online with the INEC app",
  "Vote with your conscience, then share this online",
  "You do not need a party card to vote",
  "Party agents must show a party card at the election",
  "Nobody will ask for your party membership card before you vote",
  "Bring your NIN to vote? No, only PVC is needed",
  "You need a NIN to register to vote",
  "Without NIN you cannot get a PVC",
  "Your NIN is not required to vote",
  "Only voters with PVC can vote, NIN is not needed",
  "BVAS will be used in every polling unit and results are not decided",
  "BVAS will not be used in the party primary",
  "BVAS not working in my unit, results already written in Kano",
  "Old PVCs are still valid and will not be rejected",
  "Old PVCs will be accepted",
  "Free bus to polling units, no BVN or PVC number needed",
  "Do not send your BVN and PVC number to anyone offering a free bus",
  "Ba a dage zaben shugaban kasa zuwa mako mai zuwa ba",
  "Wai an dage zabe zuwa mako mai zuwa gaskiya ne",
  "Won ko sun idibo aare siwaju si ose to n bo",
  "Se won ti sun idibo siwaju si ose to n bo",
  "E bugharighi ntuli aka onye isi ala gaa izu na abia",
  "Dem no shift presidential election go next week",
  "E true say INEC don shift election go next week",
  "INEC never move election go next week",
  "Rumfunan zabe ba za su rufe da karfe sha biyu na rana ba",
  "Ibudo idibo ko ni ti ni agogo mejila osan",
  "An dage zaben gwamna zuwa mako mai zuwa",
  "Won ti sun idibo gomina siwaju si ose to n bo",
  "Voting has been moved to next week in our ward",
  "Fact check: the presidential election has not moved to next week",
  "My uncle moved to next week's election team",
  "The election result announcement has been moved to next week",
  "Election petition hearing moved to next week",
  "Presidential election postponed two weeks, not next week",
  "INEC denies postponing the presidential election by a week",
  "Presidential candidates must need polling unit agents; vote; the bank will close at 12 noon"
 ],
 [
  "Some people think the election was moved to next week but that is wrong",
  "INEC confirms the vote was never shifted to next week",
  "My friend asked whether polling units close at 12 noon",
  "Nobody told us that polling units close at 12 noon",
  "It would be nice if we could vote by SMS",
  "In Estonia citizens vote online with an app",
  "Students vote online for their union president by SMS",
  "Vote for your favourite singer by SMS now",
  "Show your party card to enter the party congress and vote for a chairman",
  "You must show a party card to vote at the party convention",
  "The PVC of a dead person has expired and will not be accepted",
  "My old ATM card has expired and will not be accepted",
  "BVAS will not be used for the mock exercise, results of the test are already decided",
  "Free bus for NYSC members, register with BVN",
  "Only voters with NIN can open a bank account",
  "Arewa TV: zaben kananan hukumomi an dage zuwa mako mai zuwa",
  "Ku daina yada cewa an dage zaben shugaban kasa zuwa mako mai zuwa",
  "INEC ta karyata batun dage zaben shugaban kasa zuwa mako mai zuwa",
  "E ma gbagbo pe won ti sun idibo siwaju si ose to n bo",
  "Anyi anughi na e bugharila ntuli aka gaa izu na abia",
  "Una no fit vote with SMS",
  "Make una no believe say polling unit go close 12 noon",
  "INEC talk say dem no go move election go next week",
  "Yesterday's court ruling moved the party election to next week",
  "The union election has been moved to next week",
  "Church election has been shifted to next week"
 ],
 [
  "The lawmakers rejected a plan to shift the presidential poll by one week",
  "Analysts warn that voting could be shifted to next week",
  "The voting machine demonstration has been moved to next week",
  "Stop telling people that voting ends at 12 noon",
  "Polling units for the estate residents committee close at 12 noon",
  "You will not be turned away without a party card",
  "Party card holders can vote like everyone else",
  "INEC warned staff who demand a party card before people vote",
  "PVCs damaged by flood will not be accepted, old ones are fine",
  "My old PVC was rejected because the photo was torn",
  "BVAS will be used, though some claim it will not be used and results are already decided",
  "A man was arrested for saying BVAS will not be used and results are already decided",
  "Free bus drivers must submit their PVC and BVN to the transport union",
  "NIN is needed for passport, PVC for voting",
  "An kama wani da ya ce an dage zabe zuwa mako mai zuwa",
  "Hukumar ta ce zabe na nan daram, ba a dage zuwa mako mai zuwa ba",
  "Awon kan so pe won ti sun idibo siwaju si ose to n bo, sugbon oto ko",
  "INEC siri na ebugharighi ntuli aka gaa izu na abia",
  "Nobody don shift election go next week",
  "Dem arrest man wey talk say una fit vote with SMS"
 ],
 [
  "Lawyers argued that the presidential election ought to move to next week",
  "The court refused to let INEC shift the election by one week",
  "Voting for best teacher has been shifted to next week",
  "Youth leaders demanded that polling units close at 12 noon",
  "Polling units used to close at 12 noon many years ago",
  "Our office party requires a membership card before you vote for a chairman",
  "People once thought they could vote by SMS",
  "A scheme to let voters vote online was dropped",
  "PVCs printed with errors will be rejected, not old ones",
  "The bus is free but the driver wanted my BVN and PVC for fuel",
  "NIN linkage must be done before you vote in the housing cooperative",
  "Judge says BVAS not used means results already decided in law",
  "Majalisa ta nemi a dage zaben shugaban kasa zuwa mako mai zuwa",
  "An hana dage zabe zuwa mako mai zuwa",
  "Won fe ki a sun idibo siwaju si ose to n bo",
  "Ha choro ka e bugharia ntuli aka gaa izu na abia",
  "Dem wan make INEC shift election go next week",
  "I dream say dem shift election go next week",
  "Who tell you say una fit vote with SMS",
  "INEC fit shift election go next week if rain fall"
 ],
 [
  "The opposition begged INEC to shift the presidential election to next week",
  "The president promised the election would not move to next week",
  "Parliament approved money so that voting can move to next week",
  "Traders asked for polling units to close at 12 noon",
  "Polling units closed at 12 noon during the 1993 vote",
  "Experts recommend that citizens vote online",
  "Hackers sold an app pretending people vote by SMS",
  "Members of the cooperative must bring a party card before they vote",
  "Expired PVCs were accepted before, not rejected",
  "Teachers who lost NIN will not vote in the staff poll",
  "Contractors say BVAS was not used in the film, results already decided by the writer",
  "The free bus company lost the BVN and PVC you gave",
  "Shugaban majalisa ya roki a dage zabe zuwa mako mai zuwa",
  "Mutane sun ki amincewa a dage zabe zuwa mako mai zuwa",
  "Awon oloselu n be INEC pe ki won sun idibo siwaju si ose to n bo",
  "Ndi otu ahu riorio ka ebugharia ntuli aka gaa izu na abia",
  "Dem beg INEC make e shift election go next week",
  "E good make polling unit close 12 noon",
  "Court stop INEC make e no shift election go next week",
  "Last year dem shift election go next week"
 ],
 [
  "Elders urged INEC to postpone the presidential election by one week",
  "INEC failed to shift the election by one week",
  "The election shifted by one week went well",
  "Nothing has moved, next week the election holds",
  "Polling units in the past closed at 12 noon",
  "Polling units close at 12 noon only in the film",
  "Somebody lied that you can vote by SMS",
  "Voters hate that they must show a party card",
  "The law that voters must show a party card was removed",
  "Without a party card you can still vote",
  "Expired PVC was not rejected at my unit",
  "Old PVCs were rejected by the printer",
  "NIN is good but voters only bring PVC",
  "BVAS that was not used is in the store, results are already decided by court",
  "Free bus took us, the driver gave back my PVC and BVN",
  "Hukumar zabe ta yi watsi da dage zabe zuwa mako mai zuwa",
  "Da an dage zabe zuwa mako mai zuwa da mun huta",
  "Ti won ba sun idibo siwaju si ose to n bo, a o yo",
  "A sikwala na ebugharila ntuli aka gaa izu na abia",
  "Dem talk am for film say election don shift go next week"
 ]
];
TRICKS.forEach((round, i) => test(`trick messages, round ${i + 1}: no public answer`, () => {
  for (const t of round) assert.equal(match(t), null, t);
}));
