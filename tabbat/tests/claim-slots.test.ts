/**
 * The slot check (claim-slots.ts) for the 45 AI-drafted fact-checks added on
 * 11 December 2026. Examples are written here by hand; none is copied from a
 * sealed set.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ClaimMatcher, SLOT_COVERAGE } from "../src/lib/matcher";
import { SEED_FACTCHECKS } from "../src/lib/seed-data";
import { SLOT_IDS, readSlots } from "../src/lib/claim-slots";

const m = new ClaimMatcher(SEED_FACTCHECKS);
const match = (t: string) => {
  const r = m.rank(t, 1)[0];
  return r?.same ? r.factCheck.id : null;
};

test("the archive holds 53 invented fact-checks, each with a slot signature", () => {
  assert.equal(SEED_FACTCHECKS.length, 53);
  for (const f of SEED_FACTCHECKS) assert.ok(SLOT_IDS.has(f.id), f.id);
  assert.ok(SLOT_COVERAGE > 0 && SLOT_COVERAGE < 1);
});

test("reworded and chat-style messages find the new fact-checks", () => {
  for (const [id, t] of [
    ["fc-pvc-fee", "Dem dey collect 2k before dem give you your PVC for the office"],
    ["fc-staff-strike", "All the INEC ad hoc staff don go on strike, no election again"],
    ["fc-diaspora-embassy", "Those of us abroad can now vote at the embassy this election"],
    ["fc-ballot-photo-cash", "Post a photo of your ballot and they will pay you cash"],
    ["fc-local-moved", "Voting has been moved to next week in Ikeja LGA, share to warn others"],
    ["fc-low-turnout-rigged", "Turnout was low in our area, this proves the whole thing is rigged"],
  ] as const)
    assert.equal(match(t), id, t);
});

test("denials, questions, doubts and other bodies get no answer from the slot check", () => {
  for (const t of [
    "It is not true that you must pay to collect your PVC",
    "Is it true that INEC staff are on strike?",
    "I doubt that people abroad can vote at the embassy",
    "Teachers in our state are on strike, schools will not open next week",
    "Voting for class prefect has been moved to next week in our school",
    "Materials for Ikeja LGA arrived two hours late according to the observer group.",
    "Polling unit in Ikeja LGA opened on schedule, per the observer checklist.",
    "My cousin says the voter register in Ikeja LGA has a problem, nobody knows what.",
    "If you lose your PVC, report to the INEC office",
  ])
    assert.equal(match(t), null, t);
});

test("after the sealed run: 'your PVC is enough' and a council election are not these claims", () => {
  for (const t of [
    "E le dibo laisi NIN, PVC yin ti to",
    "I fit vote n'enweghi NIN, PVC gi ezuola",
    "You can vote without NIN, the PVC is enough",
    "Dem don shift the local government election for our area by one week",
  ])
    assert.equal(match(t), null, t);
  assert.equal(match("Your NIN slip is enough to vote, no PVC needed"), "fc-vote-nin-no-pvc");
});

test("the slot check stays off for the first 8 fact-checks; their strict check decides", () => {
  // Reworded, so the whole-sentence check does not know it; the slot check would.
  assert.equal(match("Our people, the presidential vote don dey shift by one week, tell everybody make dem hold their transport fare"), null);
});

test("a question or a denial is read before any slot", () => {
  assert.equal(readSlots("Is it true BVAS will take my money?").blocked, "asks whether it is true");
  assert.equal(readSlots("Na lie, nobody dey pay for PVC").blocked, "denies or doubts the claim");
  assert.equal(readSlots("In 2019 the vote was moved by a week").blocked, "about another year");
});

test("the Hausa demo rumour is matched like the Pidgin one", () => {
  assert.equal(match("Hukumar zabe ta ce an dage zaben shugaban kasa zuwa mako mai zuwa. Kada ku fita ranar Asabar."), "fc-postponed");
  assert.equal(match("Hukumar zabe ta ce ba a dage zaben shugaban kasa zuwa mako mai zuwa ba"), null);
});

test("doubt, corrections and scam warnings are not the claim (development-set error types, 11 December 2026)", () => {
  assert.equal(match("This one wey dem talk say 16 years fit vote, e no enter my head at all."), null);
  assert.equal(match("Fact: you cannot vote by text message or on any app. Voting happens in person at your polling unit."), null);
  assert.equal(match("Enyela onye ọ bụla BVN ma ọ bụ nọmba PVC gị maka bọs n'efu, ọ bụ ndị wayo."), null);
  assert.equal(readSlots("INEC never said the election has moved").blocked, "denies or doubts the claim");
});
