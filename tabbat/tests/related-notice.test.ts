import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-related-"));

import * as T from "../src/lib/tabbat";
import { smsReply } from "../src/lib/channels";
import { formatReply } from "../src/lib/whatsapp";
import { CONTEXT, STRINGS, fill } from "../src/lib/i18n";
import { pickRelated, topicScores } from "../src/lib/related-notice";
import type { Lang, VerifyResult } from "../src/lib/types";

before(() => {
  T.db();
});

const ELECTION_TITLE = "Date of the 2027 general elections";

const POSTPONED: [Lang, string][] = [
  ["en", "INEC has postponed the election, stay at home"],
  ["en", "BREAKING: the presidential election will no longer hold on Saturday. INEC says new date to be announced."],
  ["pcm", "INEC don postpone election, make una siddon for house"],
  ["ha", "INEC ta dage zabe, ku zauna a gida"],
  ["yo", "INEC ti sun idibo siwaju, e duro sile"],
  ["ig", "INEC ebugharila ntuli aka, nodu n'ulo"],
];

const UNRELATED = [
  "My cousin's wedding has been postponed to next Saturday",
  "The governorship election in our state has been postponed",
  "Send your BVN to this number to receive N5,000 election support grant",
  "Ghana election postponed by one week due to violence",
  "Thugs will attack voters at the polling unit on Saturday, stay at home",
  "PVC collection in Abuja ends today",
  "Allah ya bamu zabe lafiya",
  "Ebugharila ntuli aka ochichi obodo",
];

const check = (text: string, lang?: Lang) => T.verify(text, { channel: "web", enqueue: false, lang });

/** The verdict a "Not verified" answer had before context existed: same outcome, headline, body and short text. */
function assertPlainUnverified(r: VerifyResult) {
  const S = STRINGS[r.lang];
  assert.equal(r.outcome, "unverified");
  assert.equal(r.headline, S.unverified.headline);
  const note = r.claimedIssuer ? ` ${fill(S.unverified.claims, { claimed: r.claimedIssuer })}` : "";
  assert.equal(r.body, fill(S.unverified.body, { ticket: r.ticket! }) + note);
  assert.equal(r.short, `⏳ ${S.unverified.headline}. ${r.body}`);
}

test("a postponement rumour in each language shows the current signed election-date notice, as context only", async () => {
  for (const [lang, text] of POSTPONED) {
    const r = await check(text);
    assert.equal(r.lang, lang, text);
    assertPlainUnverified(r);
    assert.ok(r.context, `no context for: ${text}`);
    assert.equal(r.context!.topic, "election-day", text);
    const n = r.context!.notices[0];
    assert.equal(n.title, ELECTION_TITLE, text);
    assert.equal(n.status, "current");
    assert.match(n.checkCode, /^TB-/);
    // The answer itself never says the message is false.
    assert.doesNotMatch(r.body + r.short, /false|fake|ƙarya|iro|ụgha/i);
  }
});

test("unrelated, local or other-election messages get no context, and the verdict is the same", async () => {
  for (const text of UNRELATED) {
    const r = await check(text);
    assertPlainUnverified(r);
    assert.equal(r.context, undefined, text);
  }
});

test("a message that matches a fact-check keeps its fact-check answer and gets no context", async () => {
  const r = await check("The presidential election has been moved to next week, stay at home on Saturday");
  assert.equal(r.outcome, "factcheck");
  assert.equal(r.context, undefined);
});

test("a signed notice itself is still verified, with no context", async () => {
  const notice = [...T.index().messages.values()].find((m) => m.title === ELECTION_TITLE)!;
  const r = await check(notice.text);
  assert.equal(r.outcome, "verified");
  assert.equal(r.context, undefined);
});

test("a state notice is shown only when the message names that state; a superseded notice never is", async () => {
  const lagos = await check("Lagos people, the last day to pick up your PVC is this Friday o");
  assert.equal(lagos.context?.topic, "pvc-collection");
  assert.deepEqual(lagos.context!.notices.map((n) => n.title), ["PVC collection in Lagos extended"]);
  assert.ok(lagos.context!.notices.every((n) => n.status === "current"));
  const kano = await check("Kano: Gidan Makama polling unit has been moved to the palace, go there on election day");
  assert.equal(kano.context?.notices[0].title, "Relocation of a polling unit in Kano Municipal");
  const elsewhere = await check("Gidan Makama polling unit has been moved to the palace");
  assert.equal(elsewhere.context, undefined);
});

test("expired notices are never shown as current", () => {
  const later = new Date("2027-03-01T12:00:00+01:00");
  assert.equal(T.relatedContext("INEC has postponed the election, stay at home", "en", T.index(), later), undefined);
  // The archived 2025 postponement notice is expired today and never offered.
  const ctx = T.relatedContext("INEC has postponed the election, stay at home", "en");
  assert.ok(ctx && ctx.notices.every((n) => !/2025/.test(n.title)));
  // pickRelated only ever returns what the status check calls current.
  const idx = T.index();
  assert.deepEqual(pickRelated("INEC has postponed the election, stay at home", "en", idx.messages.values(), idx.issuers, () => false), []);
});

test("a withdrawn notice is never shown", () => {
  const m = T.signMessage("inec-hq", { title: "Polling hours (test)", text: "INEC notice: Polling units open at 8:00am and close at 3:00pm on Saturday, 20 February 2027.", lang: "en", validFrom: "2026-11-01", validUntil: "2027-02-21" });
  const before = T.relatedContext("Polls now open at 11am, no need to come early", "en");
  assert.ok(before?.notices.some((n) => n.messageId === m.messageId));
  T.revokeMessage("inec-hq", m.messageId, "test");
  const after = T.relatedContext("Polls now open at 11am, no need to come early", "en");
  assert.ok(after && !after.notices.some((n) => n.messageId === m.messageId));
});

test("topic cues: denials and questions are on topic; another country or a past year is not", () => {
  assert.equal(topicScores("Is it true that the general election has been shifted to March?")[0]?.topic, "election-day");
  assert.equal(topicScores("INEC has not postponed the presidential election")[0]?.topic, "election-day");
  assert.deepEqual(topicScores("In 2019 INEC postponed the election by one week"), []);
  assert.deepEqual(topicScores("Ghana election postponed by one week"), []);
  // "Stay at home" alone (a threat, not a date change) is not the election-date topic.
  assert.ok(!topicScores("Thugs will attack voters on election day, stay at home").some((t) => t.topic === "election-day"));
});

test("SMS, Telegram-style and WhatsApp replies carry the context within their limits, and never cut the verdict for it", async () => {
  for (const [lang, text] of POSTPONED) {
    const reply = await smsReply(text);
    assert.ok(reply.length <= 459, `${lang}: ${reply.length}`);
    const r = await check(text);
    assert.ok(reply.startsWith(r.short.slice(0, 40)), `${lang}: verdict first`);
    const code = r.context!.notices[0].checkCode;
    assert.ok(reply.includes(code), `${lang}: SMS names ${code}`);
    assert.ok(reply.includes(fill(CONTEXT[lang].short, { issuer: "INEC HQ", code, until: "" }).split(":")[0]), `${lang}: framed as context`);
    const wa = formatReply(r);
    assert.ok(wa.includes(CONTEXT[lang].heading) && wa.includes(CONTEXT[lang].note) && wa.includes(code));
  }
  // No room: the verdict stays whole and the context is left out.
  const r = await check(POSTPONED[0][1]);
  assert.equal(T.withContext(r, r.short, r.short.length + 5), r.short);
  const none = await smsReply(UNRELATED[0]);
  assert.ok(!none.includes("ℹ️"));
});
