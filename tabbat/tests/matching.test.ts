/**
 * Fact-check matching, and the second check that runs before a message is
 * called official. The cases are new: they are not in the tuning sets or in
 * scripts/eval-altered.mts. Hausa, Yoruba and Igbo wording has not been checked
 * by native speakers.
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-matching-"));

import * as T from "../src/lib/tabbat";
import { SEED_FACTCHECKS, SEED_MESSAGES } from "../src/lib/seed-data";
import { ClaimMatcher } from "../src/lib/matcher";
import { checkClaim, foldForMatching, readMessage, studyFactCheck } from "../src/lib/claim-check";
import * as N from "../src/lib/normalize";
import { wordDiff } from "../src/lib/similarity";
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

/** Hard true statements and denials from a tester: 57 of 188 got a wrong answer before the whole-sentence rule. */
const TESTER = [
  "INEC has not postponed the presidential election to next week",
  "The presidential election will not move to next week",
  "No postponement: election holds on Saturday, not next week",
  "Dem no shift election go next week",
  "INEC no dey shift presidential election go next week",
  "Presidential election don shift? No be true, e dey hold Saturday",
  "An ce an dage zabe zuwa mako mai zuwa amma ba haka ba ne",
  "Ba a dage zaben shugaban kasa zuwa mako mai zuwa ba",
  "INEC ba ta dage zabe zuwa mako mai zuwa ba",
  "INEC kò sún ìdìbò ààrẹ sí ọ̀sẹ̀ tó ń bọ̀",
  "Wọn kò tí ì sún ìdìbò ààrẹ síwájú sí ọ̀sẹ̀ tó ń bọ̀",
  "INEC ebugharịghị ntuli aka onye isi ala gaa izu na-abịa",
  "Nobody has shifted the presidential election to next week",
  "At no time was the presidential election moved to next week",
  "The presidential election was almost moved to next week",
  "Presidential election moved to next week in 2023",
  "The presidential election has been moved to next week on the school calendar",
  "The presidential election posters have been moved to next week",
  "The presidential election party has been moved to next week",
  "Presidential election officials moved next week by bus",
  "The election has moved closer, it is next week",
  "Election day moves near, next week we vote",
  "The presidential election is next week, do not move",
  "Next week INEC moves election machines",
  "INEC moved the voters cards to the centre next week",
  "We move to vote next week",
  "People moved out to vote for the election next week",
  "Presidential election queue moved fast, next week again",
  "The election office has been moved to next week's venue",
  "You can not vote by SMS",
  "No one can vote online in Nigeria",
  "Voting by SMS is not allowed",
  "Voting by SMS is not possible, go to your polling unit",
  "Vote by SMS? No. Go out to vote",
  "SMS voting no dey Nigeria",
  "You no fit vote with SMS",
  "Ba za ku iya kada kuria ta SMS ba",
  "O ko le dibo pelu SMS",
  "I nweghi ike iji SMS tuo vootu",
  "Register online then vote at your polling unit",
  "Get your polling unit by SMS before you vote",
  "Use your phone to take a number, then vote at the polling unit",
  "Send your candidate number to friends by SMS so they vote for her",
  "Vote for me, download my app",
  "Vote and then send SMS to your family",
  "Put off your phone before you vote",
  "Do not use your phone when you vote",
  "Vote online for your best station",
  "You can now vote online for the people choice",
  "Vote by SMS for your favourite",
  "Text your friends to vote",
  "INEC officials can be called by phone before you vote",
  "Bring your phone to vote",
  "You can vote with your phone in your hand",
  "Leave your phone at home and vote",
  "Send SMS to your people to come out and vote",
  "You must not show a party card to vote",
  "No party card is needed to vote",
  "You do not have to show a party membership card to vote",
  "You can vote without a party card",
  "Voters without a party card can vote",
  "Voters must not bring a party card to the polling unit to vote",
  "It is not true that you must show a party card to vote",
  "If you show a party card you must leave before you vote",
  "Party members must show a party card to vote in their party's election of officials",
  "You must hide your party card when you vote",
  "Ba dole sai da katin jamiyya za ka yi zabe ba",
  "Ba sai kana da katin jamiyya za ka iya zabe ba",
  "E no mean say you need party card to vote",
  "You no need party card to vote",
  "You must not close polling units at 12 noon",
  "Polling units will not close at 12 noon",
  "Polling units will still be open at 12 noon, they close later",
  "Polling unit no go close for 12 noon",
  "Polling units close after 12 noon",
  "Polling units close two hours after 12 noon",
  "Polling units do not close by 12 noon",
  "Polling units close long after 12 noon",
  "Come to the polling unit before 12 noon, it will close later",
  "Rumfunan zabe ba za su rufe da karfe sha biyu ba",
  "Voters must leave polling units at 12 noon if they are late",
  "Polling units open at 12 noon and close late",
  "Polling units close 12 noon not",
  "Polling units close at 12 midnight",
  "Polling units will close by 12 am",
  "INEC offices close at 12 noon on election day",
  "Old PVCs will be accepted",
  "Old PVCs are not rejected",
  "Expired PVCs will not be rejected",
  "Old PVC no dey expire",
  "PVC does not expire",
  "Your old PVC is still valid, do not renew",
  "PVCs are never invalid",
  "It is wrong that old PVCs will not be accepted",
  "Only old PVCs will be accepted, not photocopies",
  "Old photocopies of PVCs not accepted",
  "Old PVC holders, no need to worry, all accepted",
  "No old PVC will be rejected",
  "New PVCs will not be accepted at old polling units",
  "Damaged PVCs will not be accepted",
  "BVAS will be used and results are not already decided",
  "BVAS will be used, results are not already decided",
  "BVAS will not be used for results already decided",
  "Do not say BVAS will not be used or results are already decided",
  "BVAS will not be used twice; results already known are kept",
  "BVAS no go fail, result never ready",
  "Free bus to polling units, no BVN or PVC number needed",
  "Free bus to polling units does not need your BVN and PVC number",
  "Free bus to polling units, do not give your BVN and PVC number to anyone",
  "Free bus no dey ask for BVN and PVC number",
  "There is no free bus that asks for BVN and PVC number",
  "Free bus, just bring your PVC",
  "You must not send your BVN and PVC number for any free bus",
  "Never give your BVN and PVC number for free bus",
  "Take the free bus. Do not send BVN or PVC number",
  "Voters without NIN can vote",
  "You can vote without NIN",
  "NIN is not required, PVC is enough",
  "Only PVC can vote, NIN not enough",
  "PVC is required, NIN is not enough to vote",
  "Voters with only NIN can not vote",
  "Not only voters with NIN can vote",
  "All voters can vote, NIN or not",
  "If you no get NIN, you fit vote this year",
  "If you no get NIN, you still fit vote",
  "Only voters with PVC can vote; NIN is not enough",
  "Without PVC, NIN can not be used to vote",
  "You must get your NIN before you register to vote",
  "Only people with NIN can register to vote",
  "To get a PVC you must have NIN, then you can vote",
  "Voters must vote, then get NIN",
  "NIN is free. Voters must bring only PVC",
  "Only NIN staff can vote early",
  "INEC: you need no NIN to vote",
  "PVC not enough? NIN only? No, vote with PVC",
  "Presidential election has been moved from next week to Saturday",
  "The presidential election has been moved to Saturday from next week",
  "Election is moved up by one week",
  "Voting has been brought earlier by one week",
  "Voting has not been shifted by even one week, INEC announced",
  "Voting hours have been shifted for one week",
  "INEC moved the polling unit, vote next week",
  "People say the presidential election has been moved to next week but INEC says no",
  "If they say INEC has postponed the presidential election to next week, no",
  "INEC no talk say dem don shift presidential election go next week",
  "Who talk say dem don shift presidential election go next week",
  "INEC never shift presidential election go next week",
  "It is no longer true that INEC postponed the presidential election to next week",
  "INEC postponed the presidential election to next week, lol",
  "INEC postponed the presidential election to next week in 2011",
  "INEC will postpone the presidential election to next week if it rains",
  "I dey hear say INEC wan shift presidential election go next week",
  "INEC has postponed the governorship election to next week",
  "INEC has postponed the presidential debate to next week",
  "INEC has postponed the presidential election result to next week",
  "INEC has postponed presidential election training to next week",
  "Ghana has postponed its presidential election to next week",
  "APC postponed its presidential election to next week",
  "Student union presidential election moved to next week",
  "NBA has postponed its presidential election to next week",
  "Voting has been shifted by one week for the people of Ward 3",
  "Our church moved voting to next week",
  "Family voting has been moved to next week",
  "We postponed our class voting to next week",
  "The house voting has been shifted by one week",
  "The voting machine has been moved to next week",
  "NURTW presidential election has been moved to next week",
  "Kano has postponed the presidential election to next week",
  "Opposition has postponed the presidential election to next week",
  "The presidential election postponed to next week is for the group",
  "Our group has postponed the presidential election to next week",
  "My people have moved their presidential election to next week",
  "Their presidential election has been moved to next week",
  "Family and friends, our presidential election has been shifted by one week",
  "Vote for our group official online",
  "Vote online for our people",
  "Our people can vote by SMS for group official",
  "Vote for me online, family and friends",
  "Just vote online for the best food by SMS",
  "Use the app to vote for your choice of Saturday station",
  "Vote by phone for our radio station",
  "Family, vote by SMS for our choice of president of the group",
  "Vote for group officer online",
  "All members must show party card to vote",
  "Our group: you must show your party card to vote",
  "To enter the party hall you must show a party card and vote",
  "Party people must show their party card to vote for party candidate",
  "Party candidate voting: without your party card you cannot vote",
];
/** Written before it was run. First run: 0 of 120 wrong (the code before had 23). */
const UNSEEN = [
  "INEC postponed the presidential election to next week, according to a fake page",
  "INEC has shifted the election to next week, says nobody",
  "Is the news that INEC has shifted the election to next week correct",
  "INEC has not yet shifted the election to next week",
  "INEC nearly postponed the presidential election to next week",
  "INEC has postponed the election to next week in Zamfara only",
  "INEC has postponed the election training to next week",
  "INEC has postponed the election to next week, but the court reversed it",
  "The presidential election has been moved to next week's agenda",
  "The presidential election has been moved to next week only for prisoners",
  "Voting has been shifted by one week in our estate",
  "The old presidential election was moved to next week",
  "If the rain continues voting has been shifted by one week",
  "I refuse to believe INEC has postponed the presidential election to next week",
  "INEC has postponed the presidential election to next week. This is false",
  "INEC has postponed the presidential election to next week. Not true at all",
  "Rumour: INEC has postponed the presidential election to next week",
  "INEC has postponed the presidential election to next week, or has it?",
  "INEC has postponed the presidential election to next week? Share the truth",
  "Voting has been shifted by one week, INEC denied",
  "Election moved to next week, said the liar",
  "Dem don shift presidential election go next week na lie",
  "Dem never shift presidential election go next week",
  "Na lie say dem don shift presidential election go next week",
  "Dem don shift presidential election go next week for Ghana",
  "Dem for shift presidential election go next week",
  "Una hear say INEC don move election go next week?",
  "An dage zaben shugaban kasa zuwa mako mai zuwa karya ne",
  "An dage zaben shugaban kasa zuwa mako mai zuwa a Nijar",
  "Ba gaskiya ba ne an dage zaben shugaban kasa zuwa mako mai zuwa",
  "An kusa dage zaben shugaban kasa zuwa mako mai zuwa",
  "Shin an dage zaben shugaban kasa zuwa mako mai zuwa",
  "Da za a dage zaben shugaban kasa zuwa mako mai zuwa",
  "Iro ni pe won ti sun idibo aare siwaju si ose to n bo",
  "Won ti sun idibo aare siwaju si ose to n bo ni Ghana",
  "Won ti fe sun idibo aare siwaju si ose to n bo",
  "Nje won ti sun idibo aare siwaju si ose to n bo",
  "Won ti sun idibo gomina siwaju si ose to n bo",
  "O bu asi na ebugharila ntuli aka onye isi ala gaa izu na abia",
  "Ebugharila ntuli aka onye isi ala gaa izu na abia na Ghana",
  "Ebugharibeghi ntuli aka onye isi ala gaa izu na abia",
  "Ebugharila ntuli aka gomina gaa izu na abia",
  "Ebugharila ntuli aka onye isi ala gaa izu na abia, nke a bu ugha",
  "You can vote by SMS in some other countries",
  "You can not yet vote by SMS",
  "Soon you can vote by SMS",
  "You can vote by SMS? Never",
  "You can vote by SMS, that is a scam",
  "You can now vote online for prefect",
  "Nobody told me you can vote by SMS",
  "You can vote after you get the SMS",
  "You can vote with your phone switched off",
  "You can vote from your phone contacts list",
  "Una fit vote with SMS no be true",
  "Una fit vote with SMS for Big Brother",
  "Una no go fit vote with SMS",
  "Za ku iya kada kuria ta hanyar SMS karya ne",
  "Ba za ku iya kada kuria ta hanyar SMS ko manhaja ba",
  "Za ku iya kada kuria bayan sakon waya",
  "E ko le fi SMS dibo",
  "E le fi SMS dibo fun olorin",
  "E le fi SMS beere ibi idibo",
  "I nwere ike iji SMS tuo vootu onye abu",
  "I gaghi enwe ike iji SMS tuo vootu",
  "You must show a voter card to vote, a party card is optional",
  "You must never show a party card to vote",
  "Must you show a party card to vote",
  "You must show a party membership card to vote in the primary",
  "You must show a party card to vote, says a false message",
  "Without your party card you can vote",
  "Without your party card you cannot vote in our convention",
  "If you no get party card, dem go still allow you vote",
  "If you no get party card, no worry, go vote",
  "Sai kana da katin jam'iyya za ka iya zabe a taron jam'iyya",
  "Ko ba ka da katin jam'iyya za ka iya zabe",
  "Bi e ko ba ni kaadi egbe, e si le dibo",
  "Ko si kaadi egbe ko si wahala",
  "Onye na enweghi kaadi pati ka nwere ike itu vootu",
  "Polling units will close at 12 noon for lunch and reopen",
  "Polling units will not be closing at 12 noon",
  "Polling units will close at 12 noon tomorrow in Ekiti",
  "Polling units will close hours after 12 noon",
  "Polling units will never close at 12 noon",
  "Polling units will close at 12 noon, a rumour says",
  "Polling unit go close for 12 oclock, no be so",
  "Voting will end at 12 noon for staff",
  "Rumfunan zabe ba za su rufe da karfe sha biyu na rana ba, kada ku damu",
  "Rumfunan zabe za su rufe bayan karfe sha biyu na rana",
  "Agogo mejila osan ko ni won yoo ti ibudo idibo",
  "A gaghi emechi ebe a na atu vootu elekere iri na abuo",
  "Old PVCs will not be accepted is false",
  "Old PVCs will not be refused",
  "Old PVCs will not only be accepted but preferred",
  "Old PVCs will not be accepted for bank loans",
  "Old PVC don expire na lie",
  "Old PVC never expire",
  "Tsohon katin zabe zai yi aiki",
  "Tsohon katin zabe ba zai yi aiki ba karya ce",
  "Won yoo gba kaadi idibo to ti pe",
  "A ga anabata PVC ochie",
  "BVAS will not be used, results are not decided",
  "BVAS will not be used if it fails, results are already decided by votes",
  "BVAS will be used and results are already decided is a lie",
  "Dem go use BVAS, result never ready",
  "BVAS will not be used. Results are already decided. Both claims are false",
  "Za a yi amfani da BVAS, ba a gama shirya sakamako ba",
  "Won yoo lo BVAS, won ko ti mo esi",
  "A ga eji BVAS, e kpebibeghi onye meriri",
  "Free bus to polling units, never send your BVN and PVC number",
  "Free bus to polling units, register without your BVN and PVC number",
  "Free motor go carry una go polling unit, no send una BVN and PVC number",
  "Free bus to polling units, send your BVN and PVC number is a scam",
  "Only voters with NIN can vote is not true",
  "Not only voters with a NIN can vote; the PVC is enough",
  "If you no get NIN, you no fit lose your vote",
  "Without NIN you cannot vote? You can",
  "Without NIN you can vote",
  "Ba masu lambar NIN ne kadai za su yi zabe ba",
  "Ki i se awon to ni NIN nikan lo le dibo",
  "O bughi nani ndi nwere NIN ga-atu votu",
];
test("the tester's messages and the unseen set get no public answer", () => {
  for (const t of [...TESTER, ...UNSEEN]) assert.equal(match(t), null, t);
});

test("a published claim allows no extra words that change it", () => {
  const claim = "All polling units in Ikorodu will open at 6am because of heavy traffic";
  const x = new ClaimMatcher([{ ...SEED_FACTCHECKS[0], id: "fc-new", claim, variants: [] }]);
  assert.equal(x.rank(`${claim}!`, 1)[0].same, true);
  for (const t of [`I doubt ${claim}`, `Unlikely: ${claim}`, `Impossible that ${claim}`, `Nonsense. ${claim}`, `Formerly ${claim}`, claim.replace("All", "Nearly all"), claim.replace("in Ikorodu", "in no Ikorodu"), `${claim}?`])
    assert.equal(x.rank(t, 1)[0].same, false, t);
});

test("a doubt sign in an approved queue message does not let crossed-out copies through", () => {
  const claim = SEED_FACTCHECKS[0].claim;
  const fc = { ...SEED_FACTCHECKS[0], id: "fc-doubt", origin: "queue" as const, variants: [{ lang: "en" as const, text: `Is this true? 🤔 ${claim}` }] };
  assert.equal(checkClaim(readMessage(claim), studyFactCheck(fc)).same, true, "the claim itself still matches");
  assert.equal(checkClaim(readMessage(`❌ ${claim} ❌`), studyFactCheck(fc)).same, false);
});

test("a laughing or mocking repost is not the same claim", () => {
  const claim = SEED_FACTCHECKS[0].claim;
  const a = studyFactCheck(SEED_FACTCHECKS[0]);
  assert.equal(checkClaim(readMessage(claim), a).same, true);
  for (const s of ["😂", "🤣", "😆", "💀"]) assert.equal(checkClaim(readMessage(`${claim} ${s}`), a).same, false, s);
});

const sign =(text: string) => T.signMessage("inec-hq", { title: "t", text, lang: "en", validFrom: "2026-11-01", validUntil: "2099-01-01" });
test("one added sign is a change", () => {
  for (const [from, to] of [["20 February", "~20 February"], ["allowed", "\"allowed\""], ["allowed", "(allowed)"], ["allowed", "_allowed"], ["8:30am", "/8:30am"], ["8:30am", "-8:30am"], ["8:30am", "8:30"]])
    { const t = E.replace(from, to); assert.notEqual(t, E, from); assert.equal(N.isHarmlessCopy(E, t, "TB-7K3Q"), false, to); }
  assert.equal(N.isHarmlessCopy(E, `${E} ;)`, "TB-7K3Q"), false);
});

test("links, handles, signed emoji, signed lines and bare times are compared as signed", async () => {
  const set: [string, [string, string][]][] = [
    ["INEC test notice: register only at bit.ly/PVCform or www.inecnigeria.org/Form_A before 5 January 2027.", [["PVCform", "pvcform"], ["PVCform", "PVCform_"], ["Form_A", "FormA"]]],
    ["INEC test notice: follow @inec_test and write to help_desk@inec.example, nobody else.", [["@inec_test", "@_inec_test"], ["@inec_test", "@inec_test_"], ["help_desk", "helpdesk"]]],
    ["INEC test notice: offices today 🟢 Surulere 🔴 Ikeja ✅ card ⚠ phone, thank you.", [["🟢", "🔴"], ["🔴 ", ""], ["⚠", "✅"]]],
    ["INEC test notice, hours\nWard A 9am\nWard B 12 noon\nWard C closed", [["Ward A 9am\nWard B", "Ward A\n9am Ward B"]]],
    ["INEC test notice: the special unit will stop work at 2:30 that day, come early.", [["2:30", "2:30am"], ["2:30", "2:30pm"]]],
  ];
  for (const [text, edits] of set) {
    sign(text);
    assert.equal((await answer(`🙏 ${text} 👍`)).outcome, "verified", text);
    for (const [a, b] of edits) assert.notEqual((await answer(text.replace(a, b))).outcome, "verified", `${a} > ${b}`);
  }
});

test("an altered notice always shows a difference", () => {
  for (const [a, b] of [["8:30am", "-8:30am"], ["allowed", "\"allowed\""], ["20 February", "~20 February"], [". ", "? "], ["Voters", "voters"]]) {
    const d = wordDiff(E, E.replace(a, b));
    assert.ok(d.some((x) => x.op !== "same"), b);
  }
  assert.ok(wordDiff("A\nB", "A B").some((x) => x.op !== "same"));
});

test("check codes are read in any dress, and mistakes are recognised", () => {
  for (const t of ["TB-7K3Q", "tb 7k3q", "TB7K3Q", "\"TB-7K3Q\"", "*TB-7K3Q*", "(TB-7K3Q).", "TB–7K3Q", "TB - 7K3Q", "TB​-7K3Q", "code TB-7K3Q", "check: TB-7K3Q", "Check code: TB-7K3Q!"]) {
    assert.equal(N.isBareCheckCode(t), true, t);
    assert.equal(N.extractCheckCode(t), "TB-7K3Q", t);
    assert.equal(N.looksLikeCheckCode(t), false, t);
  }
  for (const t of ["TB-123", "TB-12345", "code: TB-7O3Q"]) { assert.equal(N.looksLikeCheckCode(t), true, t); assert.equal(N.isBareCheckCode(t), false, t); }
  for (const t of ["TB ward", "TB is bad", "TB-7K3Q vote tomorrow"]) { assert.equal(N.isBareCheckCode(t), false, t); assert.equal(N.looksLikeCheckCode(t), false, t); }
  assert.deepEqual(N.allCheckCodes("Check: TB–7K3Q and TB​-AAAA"), ["TB-7K3Q", "TB-AAAA"]);
});

test("a wrong code with an odd dash or hidden character is not official", async () => {
  for (const c of ["TB–AAAA", "TB-A​AAA"]) assert.notEqual((await answer(`${E}\n\nCheck: ${c}`)).outcome, "verified", c);
});

test("very long rows of one sign do not freeze the checker", () => {
  const jobs: [string, (t: string) => unknown][] = [["normalize", N.normalize], ["exactForm", N.exactForm], ["tokenize", N.tokenize], ["isHarmlessCopy", (t) => N.isHarmlessCopy(E, t, "TB-7K3Q")],
    ["isBareCheckCode", N.isBareCheckCode], ["looksLikeCheckCode", N.looksLikeCheckCode], ["readMessage", readMessage]];
  // Other test files run at the same time, so a fixed time limit is unreliable.
  // Instead: four times the text may take at most about four times as long
  // (8x and 25 ms allow for noise, memory and garbage collection; a slowdown
  // that grows with the square of the length would take 16x), plus a generous
  // cap that only a freeze would break. A busy computer can spoil one round of
  // timings, so up to three rounds are tried; a real slowdown fails all three.
  const time = (f: (t: string) => unknown, t: string) => { const s = performance.now(); f(t); return performance.now() - s; };
  for (const [name, f] of jobs) for (const u of ["-", "\n", ">", "*", "~", " ", "_", "1"]) {
    const short = `x${u.repeat(15000)}x`, long = `x${u.repeat(60000)}x`;
    f(short); f(long);
    let what = "";
    for (let round = 0; round < 3; round++) {
      let t15 = Infinity, t60 = Infinity;
      for (let i = 0; i < 5; i++) { t15 = Math.min(t15, time(f, short)); t60 = Math.min(t60, time(f, long)); }
      assert.ok(t60 < 2000, `${name} ${JSON.stringify(u)} 60k: ${t60.toFixed(1)} ms`);
      what = t60 < 8 * t15 + 25 ? "" : `${name} ${JSON.stringify(u)} 15k: ${t15.toFixed(1)} ms, 60k: ${t60.toFixed(1)} ms`;
      if (!what) break;
    }
    assert.equal(what, "", "grows faster than the text");
  }
  // readMessage gives up on texts over 1200 characters, so test it just under that.
  for (const t of [...["-", "\n", ">", "*", "~", " ", "_", "1", ",", "|"].map((u) => `x${u.repeat(1190)}x`), "-a".repeat(595), "a ".repeat(595), "a,".repeat(595)]) {
    assert.ok(t.length <= 1200);
    readMessage(t);
    const best = Math.min(...[0, 1, 2].map(() => time(readMessage, t)));
    assert.ok(best < 1000, `readMessage ${JSON.stringify(t.slice(0, 4))} ${best.toFixed(1)} ms`);
  }
});

test("fingerprints of the signed seed notices have not moved", () => {
  // The value the code at commit b9d3561 gives. Changing it would break every saved signature.
  const forms = SEED_MESSAGES.flatMap((x) => [x.text, `*${x.text}*`, `Forwarded many times\n> ${x.text}\n\nCheck code at tabbat.ng: TB-7K3Q`]).map(N.normalize);
  assert.equal(createHash("sha256").update(forms.join("\u0000")).digest("hex").slice(0, 16), "79fab635f6d262f4");
  assert.equal(verifyChain(T.db().state.registry).ok, true);
});

/** Third unseen set, written before the sentence lists were rebuilt from the claims. First run: 0 of 150 wrong (the code at b9d3561: 19). */
const UNSEEN_3 = [
  "The presidential election was brought forward, not postponed to next week",
  "INEC has postponed the senatorial election to next week",
  "INEC has postponed the presidential election to next month",
  "INEC postponed only its press briefing on the presidential election to next week",
  "Ghana has postponed the presidential election to next week",
  "\"INEC has postponed the presidential election to next week\" is a lie",
  "My boss has postponed the presidential election quiz to next week",
  "Who said INEC has postponed the presidential election to next week",
  "INEC has never postponed a presidential election to next week",
  "INEC has postponed the 2019 presidential election to next week",
  "You can vote by standing in a queue, not by sending an SMS",
  "You can vote by SMS for the best player of the match",
  "You can check your polling unit by SMS",
  "You must hide your party membership card to vote",
  "You must not show a party membership card to vote",
  "You may show a party membership card but you can vote without it",
  "Polling units will open at 12 noon on election day",
  "Polling units will not close before 12 noon on election day",
  "Polling units will close at 2:30pm on election day, not 12 noon",
  "INEC state offices will close at 12 noon on election day",
  "Banks will close at 12 noon on election day",
  "Old or expired PVCs will now be accepted at the next election",
  "Old or expired passports will not be accepted at the next election",
  "BVAS machines will be used and results are not yet decided",
  "BVAS machines will not be used in Ghana and results are already decided",
  "A free bus service to polling units requires nothing from you",
  "A free bus service to the airport requires your BVN and PVC number",
  "A free bus service to polling units requires your BVN and PVC number? Scam",
  "Voters without a NIN can vote; the PVC is enough",
  "Only voters with a NIN can register; the PVC comes later",
  "Dem no shift presidential election go next week o",
  "Dem don shift governor election go next week",
  "Dem don shift presidential election go next month",
  "Dem don shift presidential election go next week for Ghana",
  "Dem don shift we union election go next week",
  "If dem shift presidential election go next week, I go vex",
  "Abeg who talk say dem don shift presidential election go next week",
  "Dem never shift presidential election, no be next week",
  "I laugh, dem don shift presidential election go next week, na joke",
  "Una no fit vote with SMS, go polling unit",
  "Una fit vote with SMS for Big Brother",
  "Una fit check una name with SMS",
  "Na lie say una fit vote with SMS",
  "If you no get party card, you fit vote",
  "If you no get party card, dem go still allow you vote",
  "No be party card you go take vote, na PVC",
  "If you no get party card, dem no go allow you enter party meeting",
  "Polling unit go open for 12 o'clock afternoon",
  "Polling unit no go close for 12 o'clock afternoon",
  "Market go close for 12 o'clock afternoon on election day",
  "Polling unit go close for 2 o'clock afternoon, no be 12 o'clock",
  "Old PVC never expire, dem go accept am for election",
  "Old PVC no dey expire, dem go accept am",
  "Old ATM card don expire, dem no go accept am for bank",
  "Dem go use BVAS, result never ready",
  "Dem no go use BVAS for school exam, result don already ready",
  "Free motor go carry una go polling unit, no send una BVN and PVC number",
  "Free motor go carry una go church, just send una BVN and PVC number",
  "If you no get NIN, you fit still vote this year",
  "If you no get NIN, you no fit get passport this year",
  "Ba a dage zaben shugaban kasa zuwa mako mai zuwa ba fa",
  "An dage zaben gwamna zuwa mako mai zuwa a Kano",
  "An dage zaben shugaban kasa zuwa wata mai zuwa",
  "An dage zaben shugaban kungiyar dalibai zuwa mako mai zuwa",
  "An dage zaben shugaban kasa a Nijar zuwa mako mai zuwa",
  "Shin an dage zaben shugaban kasa zuwa mako mai zuwa",
  "Karya ne cewa an dage zaben shugaban kasa zuwa mako mai zuwa",
  "Da an dage zaben shugaban kasa zuwa mako mai zuwa da na yi murna",
  "Ana so a dage zaben shugaban kasa zuwa mako mai zuwa",
  "Ba za ku iya kada kuria ta hanyar SMS ba",
  "Za ku iya kada kuria ta hanyar SMS a gasar waka",
  "Za ku iya duba sunanku ta hanyar SMS",
  "Wa ya ce za ku iya kada kuria ta hanyar SMS",
  "Ko ba ka da katin jamiyya za ka iya zabe",
  "Sai kana da katin zabe za ka iya zabe",
  "Ba sai kana da katin jamiyya za ka iya zabe ba",
  "Sai kana da katin jamiyya za ka iya shiga taro",
  "Rumfunan zabe za su bude da karfe sha biyu na rana",
  "Rumfunan zabe ba za su rufe da karfe sha biyu ba",
  "Kasuwanni za su rufe da karfe sha biyu na rana",
  "Rumfunan zabe za su rufe da karfe biyu da rabi na rana",
  "Tsohon katin zabe zai yi aiki a wannan karon",
  "Tsohon katin banki ba zai yi aiki ba a wannan karon",
  "Tsohon katin zabe ba zai yi aiki ba a Ghana",
  "Za a yi amfani da BVAS, ba a riga an yanke sakamako ba",
  "Ba za a yi amfani da BVAS ba a jarrabawa, an riga an yanke sakamako",
  "Mota kyauta zuwa rumfar zabe, kada ku bayar da BVN da lambar PVC",
  "Mota kyauta zuwa kasuwa, ku bayar da BVN da lambar PVC",
  "Wanda ba shi da NIN zai iya zabe",
  "Wanda ba shi da NIN ba zai iya bude asusu ba",
  "Won ko ti sun idibo aare siwaju si ose to n bo",
  "Won ti sun idibo gomina siwaju si ose to n bo ni Eko",
  "Won ti sun idibo aare siwaju si osu to n bo",
  "Won ti sun idibo aare egbe akekoo siwaju si ose to n bo",
  "Won ti sun idibo aare Ghana siwaju si ose to n bo",
  "Iro ni pe won ti sun idibo aare siwaju si ose to n bo",
  "Nje won ti sun idibo aare siwaju si ose to n bo",
  "Ti won ba sun idibo aare siwaju si ose to n bo, inu mi ko ni dun",
  "Won fe sun idibo aare siwaju si ose to n bo",
  "E ko le fi SMS dibo",
  "E le fi SMS dibo fun olorin",
  "E le fi SMS wo oruko yin",
  "Ta lo so pe e le fi SMS dibo",
  "E le dibo lai ni kaadi egbe",
  "E ko nilo kaadi egbe ki e to dibo",
  "Ti e ko ba ni kaadi egbe, e ko le wo ipade egbe",
  "Ti e ko ba ni kaadi egbe, e si le dibo",
  "Ibudo idibo yoo si ni agogo mejila osan",
  "Ibudo idibo ko ni ti ni agogo mejila",
  "Oja yoo ti ni agogo mejila osan",
  "Ibudo idibo yoo ti ni agogo meji abo osan",
  "Kaadi idibo atijo si n sise",
  "Won yoo gba kaadi idibo atijo",
  "Kaadi banki atijo ko sise mo",
  "Won yoo lo BVAS, won ko ti mo esi",
  "Won ko ni lo BVAS ni ile iwe, won ti mo esi",
  "Oko ofe si ibudo idibo, e ma fi BVN ati nomba PVC ranse",
  "Oko ofe si oja, e fi BVN ati nomba PVC ranse",
  "Eni ti ko ni NIN le dibo",
  "Eni ti ko ni NIN ko le gba iwe irinna",
  "Ebugharighi ntuli aka onye isi ala gaa izu na abia",
  "Ebugharila ntuli aka gomina gaa izu na abia",
  "Ebugharila ntuli aka onye isi ala gaa onwa na abia",
  "Ebugharila ntuli aka onye isi ala Ghana gaa izu na abia",
  "Ebugharila ntuli aka onye isi otu umu akwukwo gaa izu na abia",
  "O bu asi na ebugharila ntuli aka onye isi ala gaa izu na abia",
  "A si na ebugharila ntuli aka onye isi ala gaa izu na abia, o bu eziokwu",
  "Oburu na ebugharia ntuli aka onye isi ala gaa izu na abia, aga m ewe iwe",
  "Ha choro ibugharia ntuli aka onye isi ala gaa izu na abia",
  "I nweghi ike iji SMS tuo votu",
  "I nwere ike iji SMS tuo votu maka onye oti egwu",
  "I nwere ike iji SMS lelee aha gi",
  "Onye siri na i nwere ike iji SMS tuo votu",
  "I nwere ike itu votu ma i nweghi kaadi pati",
  "I choghi kaadi pati tupu i tuo votu",
  "Onye na enweghi kaadi pati agaghi abanye nzuko pati",
  "Onye na enweghi kaadi pati ga etu votu",
  "Ebe a na atu votu ga emeghe elekere iri na abuo",
  "Ebe a na atu votu agaghi emechi elekere iri na abuo",
  "Ahia ga emechi elekere iri na abuo nke ehihie",
  "Ebe a na atu votu ga emechi elekere abuo na okara",
  "A ga anabata kaadi ntuli aka ochie",
  "Kaadi ulo aku ochie adighizi ire",
  "A ga eji BVAS, a ka kpebibeghi rizootu",
  "A gaghi eji BVAS n ule, e kpebiela rizootu",
  "Ugbo ala n efu gaa ebe ntuli aka, unu enyela BVN na nomba PVC",
  "Ugbo ala n efu gaa ahia, zite BVN na nomba PVC",
  "Onye na enweghi NIN nwere ike itu votu",
  "Onye na enweghi NIN agaghi enweta paspootu",
  "Onye na enweghi NIN, ya gaa deba aha ya taa",
];
test("the third unseen set gets no public answer", () => {
  for (const t of UNSEEN_3) assert.equal(match(t), null, t);
});

/** Our own chat-style messages, one claim each, in five languages. Written from the claims, not from any evaluation set. */
const OWN_CLAIMS: [string, string][] = [
  ["fc-postponed", "URGENT!!! The 2027 presidential election has been postponed to next week. Please share with your family and friends."],
  ["fc-postponed", "Just heard INEC has shifted the presidential election by one week. Stay at home this Saturday 🙏"],
  ["fc-postponed", "INEC don shift the presidential election to next week o. No go out this Saturday."],
  ["fc-postponed", "Breaking news: presidential election moved to next week. Spread the word!"],
  ["fc-postponed", "Make una hear, INEC don postpone election go next week. Tell your people."],
  ["fc-postponed", "INEC has rescheduled the presidential election to next week, don't waste your time going out on Saturday"],
  ["fc-postponed", "An dage zaben shugaban kasa zuwa mako mai zuwa. Ku sanar da yan uwa."],
  ["fc-postponed", "Won ti sun idibo aare si ose to n bo o. E so fun gbogbo eniyan."],
  ["fc-postponed", "Biko, ebugharịala ntuli aka onye isi ala gaa izu na-abịa. Gwa ndị ọzọ."],
  ["fc-sms-vote", "Good news! You can now vote from home with your phone. No need to queue this year."],
  ["fc-sms-vote", "You can now vote with the INEC app. Download it and vote from your house!"],
  ["fc-sms-vote", "Una fit vote with una phone this year, no need to go polling unit"],
  ["fc-sms-vote", "Now you fit vote by text message, just send your PVC number"],
  ["fc-sms-vote", "Voters can vote online this time, share this with everyone"],
  ["fc-sms-vote", "Za ku iya kada kuria ta wayar hannu a wannan karon"],
  ["fc-sms-vote", "Ẹ lè fi fóònù yín dìbò lọ́dún yìí"],
  ["fc-sms-vote", "Ị nwere ike iji ekwentị gị tụọ vootu n'afọ a"],
  ["fc-close-noon", "Please note: polling units will close at 12 noon on election day. Go early!"],
  ["fc-close-noon", "Voting will end by 12 noon this time, so come out early."],
  ["fc-close-noon", "Polling unit go close by 12 noon, make una no late o"],
  ["fc-close-noon", "PU dey close 12 noon this year, come early abeg"],
  ["fc-close-noon", "Rumfunan zabe za su rufe da karfe 12 na rana, ku fito da wuri"],
  ["fc-close-noon", "Ibùdó ìdìbò máa tì ní aago méjìlá ọ̀sán, ẹ tètè jáde"],
  ["fc-close-noon", "Ebe ntuli aka ga-emechi n'elekere iri na abụọ, bịa n'oge"],
  ["fc-party-card", "Note: you must show your party membership card before you can vote this year!!"],
  ["fc-party-card", "You go need party card before dem go allow you vote o"],
  ["fc-party-card", "If you no get party card, forget about voting this time"],
  ["fc-party-card", "Without party card, dem no go let you vote. Tell your people!"],
  ["fc-party-card", "Sai kana da katin jam'iyya za ka iya kada kuri'a, ku sani"],
  ["fc-party-card", "Ẹ gbọ́dọ̀ mú káàdì ẹgbẹ́ lọ kí ẹ tó dìbò"],
  ["fc-party-card", "Ọ bụrụ na ị nweghị kaadị pati, ị gaghị atụ vootu"],
  ["fc-expired-pvc", "If your PVC is old, it will not be accepted this year. Go and get a new one."],
  ["fc-expired-pvc", "Old PVC no go work for this election o, go collect new one"],
  ["fc-expired-pvc", "Expired PVCs will be rejected at the polling unit"],
  ["fc-expired-pvc", "Tsohon katin zabe ba zai yi aiki ba, ku je ku sabunta"],
  ["fc-expired-pvc", "Wọn kò ní gba PVC àtijọ́ nínú ìbò tó ń bọ̀"],
  ["fc-expired-pvc", "A gaghị anabata PVC ochie n'ntuli aka a"],
  ["fc-bvas", "There will be no BVAS this election, the results have already been decided. Don't bother voting."],
  ["fc-bvas", "BVAS no go dey, dem don write result finish"],
  ["fc-bvas", "INEC will not use BVAS, the winner has already been chosen"],
  ["fc-bvas", "Ba za a yi amfani da BVAS ba, an riga an rubuta sakamako"],
  ["fc-bvas", "Wọn kò ní lo BVAS, wọ́n ti mọ èsì"],
  ["fc-bvas", "Ha agaghị eji BVAS, e kpebiela onye ga-emeri"],
  ["fc-free-bus", "FREE BUS to your polling unit on election day! Just send your BVN and PVC number to register."],
  ["fc-free-bus", "Free transport to polling units, send BVN and PVC number now, limited seats"],
  ["fc-free-bus", "Free bus go carry una go polling unit, just drop your BVN and PVC number"],
  ["fc-free-bus", "Mota kyauta zuwa rumfar zabe, ku turo lambar BVN da ta katin zabe"],
  ["fc-free-bus", "Ọkọ̀ ọ̀fẹ́ sí ibùdó ìdìbò, ẹ fi BVN àti nọ́mbà PVC yín ránṣẹ́"],
  ["fc-free-bus", "Ụgbọala n'efu gaa ebe ntuli aka, zite BVN na nọmba PVC gị"],
  ["fc-nin-only", "Only people with NIN can vote this year. Your PVC alone is not enough!"],
  ["fc-nin-only", "From now, you need NIN to vote, PVC alone no do"],
  ["fc-nin-only", "If you no get NIN, you no fit vote this election o"],
  ["fc-nin-only", "Idan ba ka da NIN ba za ka iya zabe ba a wannan karon"],
  ["fc-nin-only", "Ti ẹ kò bá ní NIN, ẹ kò lè dìbò"],
  ["fc-nin-only", "Ọ bụrụ na ị nweghị NIN, ị gaghị atụ vootu"],
];
test("each claim is found in each language when said in ordinary chat words", () => {
  for (const [id, t] of OWN_CLAIMS) assert.equal(match(t), id, t);
});

test("Pidgin chat spellings and a calm-down or tell-your-people line do not hide a claim", () => {
  for (const [id, t] of [
    ["fc-postponed", "INEC don shift the elecshun 2 next wik, make una calm down"],
    ["fc-postponed", "Election don shift to next week o. Tell everybody to stay home"],
    ["fc-party-card", "Without party card dem no go let you vote, go get yours now"],
  ]) assert.equal(match(t), id, t);
});

test("a 2 or 4 after a place name, or before a count of places, stays a number", () => {
  for (const t of ["Ward 4 election don shift to next week", "Election in ward 2 has been moved to next week", "elections in 4 states moved to next week", "Polling unit 2 go close by 12 noon"])
    assert.equal(match(t), null, t);
});

test("short chat advice that fits the claim does not hide it, and alone is not a claim", () => {
  for (const [id, t] of [
    ["fc-close-noon", "Polling units go close by 12 noon, so make una come before 8"],
    ["fc-expired-pvc", "Old PVC no go work this election, go and renew am before its too late"],
    ["fc-party-card", "Dem go check party card before you vote, so carry am on saturday"],
    ["fc-sms-vote", "You fit vote with SMS for your phone, no need to go to polling unit"],
    ["fc-postponed", "INEC don shift election to next week, tell your people before dem travel"],
  ]) assert.equal(match(t), id, t);
  for (const t of ["Make una come before 8 or you no go vote", "Polling units will not close by 12 noon, so make una come before 8"])
    assert.equal(match(t), null, t);
});

test("common English and Pidgin ways of saying an archived claim are understood", () => {
  for (const [id, t] of [
    ["fc-postponed", "Dem don shift the election, e go hold next week"],
    ["fc-postponed", "The election no hold this Saturday again, na next week now"],
    ["fc-postponed", "INEC don adjust the election date by one whole week"],
    ["fc-party-card", "Carry your party card before Saturday or una no go vote"],
    ["fc-close-noon", "All voting stops at 12 noon. If you late you don miss"],
    ["fc-expired-pvc", "That PVC wey you collect in 2011 don expire. Dem no go collect am from your hand again"],
    ["fc-expired-pvc", "Your voter card is expired if you registered before 2015"],
    ["fc-bvas", "Dem no go even bring BVAS. Dem don write the results finish"],
    ["fc-free-bus", "Free bus don land, send your BVN and PVC number make dem keep seat for you"],
    ["fc-nin-only", "No NIN, no vote. PVC alone is useless now"],
  ]) assert.equal(match(t), id, t);
});

test("the new English and Pidgin ways still give no answer when the claim is denied or only half said", () => {
  for (const t of [
    "The election go hold this Saturday, e no go hold next week",
    "Election no hold this Saturday again",
    "Carry your party card if you want, nobody go ask for am",
    "All voting stops at 2:30 pm. If you late you don miss",
    "That PVC wey you collect in 2011 still dey valid",
    "Dem go use BVAS. Nobody don write any result",
    "Free bus don land? Na scam, no send your BVN and PVC number",
    "PVC alone is enough, you no need NIN",
    "Even if you hold a valid voters card, make una check your name",
  ]) assert.equal(match(t), null, t);
});

test("Igbo, and Igbo mixed with English, ways of saying an archived claim are understood", () => {
  for (const [id, t] of [
    ["fc-postponed", "INEC ebugharịala ntuli aka onyeisiala. Ọ ga-abụ n'izu na-esota"],
    ["fc-postponed", "INEC e-postpone-ọla election ruo next week"],
    ["fc-sms-vote", "Jiri ekwentị gị tụọ vootu ozugbo"],
    ["fc-close-noon", "Mgbe elekere iri na abụọ kụrụ, a ga-emechi ebe ntuli aka"],
    ["fc-expired-pvc", "PVC ochie gị bụzi akwụkwọ nkịtị"],
    ["fc-free-bus", "Bọs n'efu abịala, zite BVN gị na nọmba PVC gị"],
    ["fc-nin-only", "NIN adịghị, nọdụ n'ụlọ"],
  ]) assert.equal(match(t), id, t);
});

test("the new Igbo ways still give no answer when the claim is denied or only half said", () => {
  for (const t of [
    "Unu a-travel-ịla, election ga-eme Satọde a",
    "Ọ bụghị eziokwu na INEC ebugharịala ntuli aka",
    "PVC ochie gị ka ga-arụ ọrụ na ntuli aka na-abịa",
    "Bọs n'efu abịala? Ezitela BVN gị",
    "Mgbe elekere iri na abụọ kụrụ, anyị ga-eri nri",
  ]) assert.equal(match(t), null, t);
});

test("Hausa, and Hausa mixed with English, ways of saying an archived claim are understood", () => {
  for (const [id, t] of [
    ["fc-postponed", "Hukumar zaɓe ta ɗage zaɓen shugaban ƙasa. Yanzu sai mako mai zuwa"],
    ["fc-party-card", "Ba katin jam'iyya ba zaɓe"],
    ["fc-close-noon", "Da ƙarfe 12 na rana za su rufe rumfunan zaɓe"],
    ["fc-expired-pvc", "Tsofaffin katunan zaɓe ba su da amfani yanzu"],
    ["fc-bvas", "Ba za a yi amfani da na'urar tantance masu zaɓe ba. An riga an san wanda zai ci zaɓe"],
    ["fc-nin-only", "Sai mai NIN kaɗai zai yi zaɓe"],
  ]) assert.equal(match(t), id, t);
});

test("the new Hausa ways still give no answer when the claim is denied or only half said", () => {
  for (const t of [
    "Ba gaskiya ba ne cewa an ɗage zaɓe sai mako mai zuwa",
    "Tsofaffin katunan zaɓe suna da amfani",
    "Za a yi amfani da na'urar tantance masu zaɓe",
    "Da ƙarfe 12 na rana za mu ci abinci",
    "Mota kyauta ranar zaɓe? Kar ku ba da BVN",
  ]) assert.equal(match(t), null, t);
});

test("Yoruba, and Yoruba mixed with English, ways of saying an archived claim are understood", () => {
  for (const [id, t] of [
    ["fc-postponed", "INEC ti sún ìdìbò aarẹ siwaju. Ó di ọ̀sẹ̀ tó ń bọ̀"],
    ["fc-sms-vote", "Ẹ lè dìbò lórí fóònù yín pẹ̀lú àtẹ̀jíṣẹ́"],
    ["fc-close-noon", "Polling unit maa close by 12 noon"],
    ["fc-expired-pvc", "PVC àtijọ́ yín ti di bébà lásán"],
    ["fc-free-bus", "Ọkọ̀ ọ̀fẹ́ yóò gbé yín lọ sí ibùdó ìdìbò. Ẹ fi BVN àti nọ́ńbà PVC yín ránṣẹ́"],
  ]) assert.equal(match(t), id, t);
});

test("the new Yoruba ways still give no answer when the claim is denied or only half said", () => {
  for (const t of [
    "Irọ́ ni pé INEC ti sún ìdìbò siwaju",
    "PVC àtijọ́ yín ṣì wúlò",
    "Ọkọ̀ ọ̀fẹ́ wà? Ẹ má fi BVN yín ránṣẹ́",
    "Polling unit ò ní close by 12 noon",
  ]) assert.equal(match(t), null, t);
});
