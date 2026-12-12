/**
 * Every fixed word around an answer exists in all five languages and is not the
 * English one. This cannot check that a translation is right: no native speaker
 * has reviewed them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BIG_WORDS, LABELS, REVIEWED_LANGS, STRINGS, formatDate, nameText, reasonText, type Label } from "../src/lib/i18n";
import { SPEECH_WORDS, toSpeech } from "../src/lib/speech-text";
import { SEED_FACTCHECKS, SEED_MESSAGES } from "../src/lib/seed-data";
import { FEATURE_KEYS, REASON_LABELS, score } from "../src/lib/triage";
import { LANGS, type Lang, type VerifyResult } from "../src/lib/types";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-labels-"));

const OTHERS = LANGS.filter((l) => l !== "en");
const KEYS = Object.keys(LABELS.en) as Label[];
/** Pidgin uses these English words as its own. */
const LOANS: Partial<Record<Lang, string[]>> = {
  pcm: ["ticket", "ticketKey", "checkCode", "oldNotice", "why", "tClaimEmpty"],
};
const holes = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
const ELECTION = SEED_MESSAGES.find((m) => m.key === "election-date")!.text;
const PVC_OLD = SEED_MESSAGES.find((m) => m.key === "pvc-lagos-old")!.text;

test("every label exists in every language and is not just the English", () => {
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(LABELS[l]).sort(), [...KEYS].sort(), l);
    for (const k of KEYS) {
      const s = LABELS[l][k];
      assert.ok(s.trim(), `${l} ${k} is empty`);
      assert.equal(s, s.normalize("NFC"), `${l} ${k} is not in NFC form`);
      if (l === "en") continue;
      if (!LOANS[l]?.includes(k)) assert.notEqual(s, LABELS.en[k], `${l} ${k} is only a copy of the English`);
      // {subject} is an English word, so other languages write their own.
      assert.deepEqual(holes(s), holes(LABELS.en[k]).filter((h) => h !== "{subject}"), `${l} ${k}`);
    }
    if (l !== "en")
      for (const k of LOANS[l] ?? []) assert.equal(LABELS[l][k as Label], LABELS.en[k as Label], `${k} no longer needs to be listed`);
  }
});

test("triage reasons are translated, all of them", () => {
  const all = { logistics: 1, urgency: 1, claimsIssuer: 1, hasDate: 1, hasLink: 1, channelReach: 1, spread: 1, stayAway: 1, threat: 1, scam: 1, fakeMethod: 1, rule: 1, officialForm: 1, denial: 1, question: 1, asAnnounced: 1 };
  const { reasons } = score(all, { weights: { ...all }, bias: 0, trainedOn: 0 });
  assert.equal(reasons.length, FEATURE_KEYS.length);
  for (const r of Object.values(REASON_LABELS)) assert.notEqual(reasonText(r, "ha"), r, `ha ${r}`);
  for (const r of reasons) {
    assert.equal(reasonText(r, "en"), r);
    for (const l of OTHERS) assert.notEqual(reasonText(r, l), r, `${l} ${r}`);
  }
});

test("read-aloud words differ in every language, and English is unchanged", () => {
  for (const l of OTHERS)
    for (const k of Object.keys(SPEECH_WORDS.en) as (keyof typeof SPEECH_WORDS.en)[]) assert.notEqual(SPEECH_WORDS[l][k], SPEECH_WORDS.en[k], `${l} ${k}`);
  assert.equal(toSpeech("40–69%"), "40 to 69 percent");
  assert.equal(toSpeech("50%", "ha"), "kashi 50 cikin ɗari");
});

test("official never means government", () => {
  for (const l of OTHERS) {
    const all = JSON.stringify([STRINGS[l], BIG_WORDS[l], LABELS[l]]);
    assert.doesNotMatch(all, /hukuma|gọọmentị|ìjọba|osise|ifiranṣẹ|government/i, l);
  }
  assert.deepEqual(REVIEWED_LANGS, ["en", "pcm", "ha", "yo", "ig"]);
});

test("dates use one spelling of each month", () => {
  const d = "2027-02-20T12:00:00+01:00";
  assert.deepEqual(LANGS.map((l) => formatDate(d, l)), ["20 February 2027", "20 February 2027", "20 ga Fabrairu 2027", "20 Oṣù Èrèlè 2027", "20 Febụwarị 2027"]);
  // Just after midnight in Lagos is still the day before in UTC.
  assert.equal(formatDate("2026-12-31T23:30:00Z", "yo"), "1 Oṣù Ṣẹ́rẹ́ 2027");
  for (const l of ["ha", "yo", "ig"] as Lang[])
    for (const f of SEED_FACTCHECKS) if (/20 February 2027/.test(f.summary.en)) assert.ok(f.summary[l]!.includes(formatDate(d, l)), l);
});

async function answers(lang: Lang) {
  const T = await import("../src/lib/tabbat");
  const v = (t: string) => T.verify(t, { channel: "web", lang, enqueue: false });
  return {
    verified: await v(ELECTION),
    altered: await v(ELECTION.replace("20 February 2027", "27 February 2027")),
    outdated: await v(PVC_OLD),
    factcheck: await v("INEC has postponed the 2027 presidential election to next week."),
    unverified: await v("URGENT!!! INEC says all polling units in Surulere have been moved to the LGA secretariat for Saturday. Forward to everyone"),
    unknown: await v("TB-ZZZZ"),
  } satisfies Record<string, VerifyResult>;
}

test("all five answers: no English steps, replies or false claims in another language", async () => {
  const T = await import("../src/lib/tabbat");
  const { formatReply } = await import("../src/lib/whatsapp");
  const en = await answers("en");
  for (const l of OTHERS) {
    const a = await answers(l);
    for (const [k, r] of Object.entries(a)) {
      assert.equal(r.outcome, en[k as keyof typeof en].outcome);
      for (const s of r.trace) assert.doesNotMatch(`${s.step} ${s.result.replace(/“[^”]*”/g, "")}`, /lookup|match score|similarity|no exact match|closest|removed:|abstain|names |queued for|risk |claim match/, `${l} ${k}`);
      const text = `${T.botReplyText(r)}\n${formatReply(r)}`;
      assert.doesNotMatch(text, /Signed by|Valid until|this post says|Current notice|rated this|cannot confirm|Your copy|Source:|registry entry/, `${l} ${k}`);
      if (r.outcome !== "factcheck") assert.ok(!text.replace(r.disclaimer, "").includes(STRINGS[l].ratings.false), `${l} ${k} says false`);
      assert.ok(T.botReplyText(r).length <= 280 || r.outcome === "factcheck", `${l} ${k}: ${T.botReplyText(r).length}`);
    }
  }
});

test("the number that is not a probability is gone from the steps", async () => {
  for (const r of Object.values(await answers("en"))) for (const s of r.trace) assert.doesNotMatch(s.result, /score \d|similarity \d/);
});

test("SMS, USSD and WhatsApp ticket lines follow the language", async () => {
  const T = await import("../src/lib/tabbat");
  const { smsReply, ussdReply } = await import("../src/lib/channels");
  const { replyFor } = await import("../src/lib/whatsapp");
  const messages: Partial<Record<Lang, string>> = {
    ha: "INEC ta ce an rufe rumfunan zaɓe na Dala, ku zauna a gida, ku yada",
    yo: "INEC ní àwọn ibùdó ìdìbò Ìbàdàn ti kúrò níbẹ̀, ẹ má jáde",
  };
  for (const l of OTHERS) {
    const r = await T.verify(messages[l] ?? `${l} rumour: INEC closes ward ${l} in Ikorodu on ${l}`, { channel: "sms", lang: l });
    const own = `Tabbat ${r.ticket}: `;
    const sms = await smsReply(`STATUS ${r.ticket}`);
    assert.ok(sms.startsWith(own), sms);
    const ussd = await ussdReply(`3*${LANGS.indexOf(l) + 1}*2*${r.ticket!.slice(3)}`);
    assert.ok(ussd.length <= 4 + 175 && !ussd.endsWith("…"), ussd);
    assert.doesNotMatch(ussd + (await replyFor(`STATUS ${r.ticket}`)), /still with|Rely on/);
    assert.doesNotMatch(await smsReply("TQ-ZZZZ", l), /no ticket TQ/);
    assert.ok((await smsReply("help", l)).length <= 459);
  }
  assert.match(await replyFor("Sannu!"), /Barka da zuwa/);
  assert.match(await replyFor("hi"), /Welcome to Tabbat/);
});

test("names keep their warning note, in the voter's language", () => {
  assert.equal(nameText("INEC Headquarters (demo key)", "en"), "INEC Headquarters (demo key)");
  for (const l of OTHERS) assert.match(nameText("Daily Ledger (synthetic)", l), /^Daily Ledger \((?!synthetic).+\)$/);
});

test("a new post with only a code checks the code; a reply with only a code checks the post above", async () => {
  const T = await import("../src/lib/tabbat");
  const { codeNotes } = await import("../src/app/social/SocialClient");
  const code = (await T.verify(ELECTION, { channel: "api", enqueue: false })).checkCode!;
  const fresh = await T.xCreatePost(`@TabbatCheck ${code}`);
  assert.equal(fresh.result?.outcome, "verified");
  // Asking again under that answer, and under the post itself, checks the same code.
  for (const replyTo of [fresh.reply!.id, fresh.post.id]) assert.equal((await T.xCreatePost("@TabbatCheck still?", { replyTo })).result?.checkCode, code);
  const { post } = await T.xCreatePost("BREAKING: INEC has moved the presidential election to next week, stay home on Saturday. RT!");
  const asked = await T.xCreatePost(`@TabbatCheck ${code}`, { replyTo: post.id });
  assert.equal(asked.result?.outcome, "factcheck");
  assert.equal((await T.xCreatePost("@TabbatCheck still?", { replyTo: asked.reply!.id })).result?.outcome, "factcheck");
  assert.equal(T.mentionTarget("@TabbatCheck"), null);
  const ask = { text: `@TabbatCheck ${code}` }, bot = { text: "answer", bot: true };
  assert.deepEqual(codeNotes([ask]), { bareCode: true });
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck still?" }, bot, ask]), { bareCode: true });
  assert.deepEqual(codeNotes([{ text: "@TabbatCheck still?" }, bot, ask, { text: "INEC says voting ends at noon." }]), {});
});
