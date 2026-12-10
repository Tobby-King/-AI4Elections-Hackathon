/** Faults found by a tester in the voter, ticket, signing and storage flows. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import path from "node:path";

const DATA = (process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-flow-")));
const CALLBACK_KEY = (process.env.TABBAT_CALLBACK_SECRET = "flow-callback-secret-0123456789");
const TELEGRAM_KEY = (process.env.TELEGRAM_WEBHOOK_SECRET = "flow-telegram-secret");

import * as T from "../src/lib/tabbat";
import { smsReply, ussdReply } from "../src/lib/channels";
import { generateEd25519, sha256Hex } from "../src/lib/crypto";
import { resetLimits } from "../src/lib/http";
import { LABELS } from "../src/lib/i18n";
import { isBlank, parseTicket, ticketInput } from "../src/lib/message";
import { buildIndex, currentVersion, makeEntry, messageStatus, verifyChain } from "../src/lib/registry";
import { loadDb, resetDbCache } from "../src/lib/store";
import { LANGS, type SignedMessage } from "../src/lib/types";
import { replyFor } from "../src/lib/whatsapp";
import { SEED_MESSAGES } from "../src/lib/seed-data";
import { signCallback } from "../src/lib/callback-auth";

const ELECTION = SEED_MESSAGES.find((m) => m.key === "election-date")!.text;
const LIE = " THIS NOTICE IS CANCELLED. DO NOT VOTE.";
const web = (text: string) => T.verify(text, { channel: "web", lang: "en" });
const code = async () => (await T.verify(ELECTION, { channel: "api", enqueue: false })).checkCode!;
const post = async (route: string, body: unknown) => {
  resetLimits();
  const { POST } = await import(`../src/app/api/${route}/route`);
  const raw = JSON.stringify(body);
  // SMS and USSD gateways sign their calls; Telegram sends the webhook secret.
  const signed = /^(sms|ussd)$/.test(route) ? signCallback(CALLBACK_KEY, raw) : route === "telegram" ? { "x-telegram-bot-api-secret-token": TELEGRAM_KEY } : {};
  return POST(new Request(`http://localhost/api/${route}`, { method: "POST", headers: { "content-type": "application/json", ...signed }, body: raw })) as Promise<Response>;
};
const queued = () => T.queue("all").length;

test("text is never cut before it is checked, on any channel", async () => {
  const c = await code();
  const before = queued();
  for (const n of [1600, 5000, 10_000, 59_000, 61_000]) for (const start of [ELECTION, c, "Voting has been shifted by one week, INEC announced"]) {
    const text = start + " ".repeat(n) + LIE;
    const v = await post("verify", { text });
    const j = await v.json();
    assert.ok(v.status === 413 || (v.status === 200 && !["verified", "factcheck"].includes(j.outcome)), `${n} ${j.outcome}`);
    const sms = (await (await post("sms", { text, lang: "en" })).json()).reply ?? "refused";
    assert.doesNotMatch(sms, /✅|🔎/);
    const tg = (await (await post("telegram", { message: { chat: { id: 1 }, text } })).json()).text ?? "refused";
    assert.doesNotMatch(tg, /✅|🔎/);
    assert.doesNotMatch(await replyFor(text), /✅|🔎/);
    assert.doesNotMatch(await ussdReply(`1*${c}${" ".repeat(n)}x`), /✅/);
    await assert.rejects(T.xCreatePost(`@TabbatCheck ${text}`), /280/);
  }
  assert.equal(await smsReply(c + " ".repeat(61_000) + LIE, "en"), LABELS.en.tooLong);
  const form = new URLSearchParams({ text: ELECTION + " ".repeat(1600) + LIE });
  const { POST } = await import("../src/app/api/sms/route");
  const r = (await POST(new Request("http://localhost/api/sms", { method: "POST", body: form, headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", ...signCallback(CALLBACK_KEY, form.toString()) } }))) as Response;
  assert.match((await r.json()).reply, /⛔/);
  assert.ok(T.queue("all").every((q) => !/shifted by one week/.test(q.text) || /DO NOT VOTE/.test(q.text)), "no part-read text was queued");
  assert.ok(queued() >= before);
  assert.equal((await post("insights", { question: "x".repeat(2001) })).status, 413);
});

test("different messages never share a ticket; the same message does", async () => {
  const base = "Voters in Enugu must wear a red wristband before they vote";
  const t = async (s: string) => (await web(s)).ticket!;
  const pairs: [string, string][] = [
    ["INEC has cancelled the governorship election in Rivers State because of flooding in many wards", "INEC has not cancelled the governorship election in Rivers State because of flooding in many wards"],
    ["All polling units in Ikeja have been moved to the stadium today", "All polling units in Epe have been moved to the stadium today"],
    [base, `Is it true that ${base}?`],
    [base, `${base}?`],
    ["Soldiers will stop voters at Oshodi bridge on election day", "It is a lie that soldiers will stop voters at Oshodi bridge on election day"],
    ["Ballot boxes for ward 4 are missing in Aba", "Ballot boxes for ward 5 are missing in Aba"],
    ["Collation in Badagry holds on Saturday", "Collation in Badagry holds on Sunday"],
    ["Masu zabe a Dala za su biya kudi kafin jefa kuria", "Masu zabe a Dala ba za su biya kudi kafin jefa kuria ba"],
    ["Awon oludibo ni Iseyin yoo san owo ki won to dibo", "Awon oludibo ni Iseyin ko ni san owo ki won to dibo"],
    ["Ndi na-etu vootu na Nnewi ga-akwu ugwo tupu ha etuo", "Ndi na-etu vootu na Nnewi agaghi akwu ugwo tupu ha etuo"],
    ["Voters for Warri go pay money before dem vote", "Voters for Warri no go pay money before dem vote"],
    ["Call 08031234567 to book your voting slot in Uyo", "Call 08031234568 to book your voting slot in Uyo"],
  ];
  for (const [a, b] of pairs) assert.notEqual(await t(a), await t(b), b);
  const one = await t(base);
  for (const same of [`URGENT: ${base}`, `  ${base.toUpperCase()}  `, `*${base}*`, `${base}. Please share!`]) assert.equal(await t(same), one, same);
  assert.equal(await t("Call +234 803 123 4567 to book your voting slot in Uyo"), await t("Call 08031234567 to book your voting slot in Uyo"));
});

test("a ticket answer names the claim that was checked", async () => {
  const v = await web("Canoe voters in Lokoja must pay a river fee to vote");
  const item = T.queue().find((q) => q.ticket === v.ticket)!;
  T.approve(item.id, "reviewer-amina", { claim: "Canoe voters in Lokoja must pay a river fee.", rating: "false", summary: { en: "No fee is charged to vote." } });
  for (const l of LANGS) {
    const start = LABELS[l].claimChecked.split("{")[0];
    const sms = await smsReply(`STATUS ${v.ticket}`, l);
    const ussd = await ussdReply(`3*${LANGS.indexOf(l) + 1}*2*${v.ticket}`);
    for (const s of [sms, ussd]) assert.ok(s.includes(start) && s.includes("Canoe voters in Lokoja") && s.includes("No fee"), s);
    assert.ok(sms.length <= 459 && ussd.length <= 179);
  }
  assert.match(await replyFor(v.ticket!), /Claim checked: “Canoe/);
  const { GET } = await import("../src/app/api/ticket/[code]/route");
  const j = await ((await GET(new Request("http://localhost/api/ticket/x"), { params: Promise.resolve({ code: v.ticket! }) })) as Response).json();
  assert.match(j.answer.claim, /^Canoe/);
});

test("USSD asks again instead of looping, failing or opening a ticket", async () => {
  const c = await code();
  const before = queued();
  assert.match(await ussdReply("9*1"), /^CON Enter the check code/);
  assert.match(await ussdReply("9*0*1"), /^CON Enter the check code/);
  for (const s of ["3", "3*", "3*x", "3*6", "3*0", "3*-1"]) assert.match(await ussdReply(s), /^CON Choose language/, s);
  assert.match(await ussdReply("3*x*3"), /^CON Tabbat binciken/);
  assert.match(await ussdReply("3*3*9*1"), /^CON Shigar da lambar/);
  for (const s of ["1*", "1**"]) assert.match(await ussdReply(s), /^CON Enter the check code/, s);
  for (const s of ["1*TB12", "1*TB7K3", "1*TBOPEN", "1*🤔", `1*${"A".repeat(300)}`]) assert.equal(await ussdReply(s), `CON ${LABELS.en.badCode}`, s);
  assert.match(await ussdReply(`1*TB12*${c}`), /^END ✅/);
  assert.match(await ussdReply(`1*${c.slice(3)}`), /^END ✅/);
  assert.match(await ussdReply("2*"), /^CON Enter your ticket/);
  assert.match(await ussdReply("2*x*TQZZZZ"), /^END Tabbat: no ticket TQ-ZZZZ/);
  assert.equal(queued(), before);
});

test("a mistyped code is asked for again and opens no ticket", async () => {
  const before = queued();
  for (const c of ["TB-123", "TB-12345", "TB-7O3Q"]) {
    for (const l of LANGS) {
      const r = await T.verify(c, { channel: "web", lang: l });
      assert.equal(r.body, LABELS[l].badCode);
      assert.equal(r.ticket, undefined);
      assert.equal(await smsReply(c, l), `❌ ${LABELS[l].badCode}`);
      assert.ok(LABELS[l].badCode.length <= 175);
    }
    assert.match(await replyFor(c), /incomplete or mistyped/);
    assert.match((await (await post("telegram", { message: { chat: { id: 3 }, text: c } })).json()).text, /incomplete or mistyped/);
    const x = await T.xCreatePost(`@TabbatCheck ${c}`);
    assert.match(x.reply!.text, /incomplete or mistyped/);
  }
  assert.equal(queued(), before);
  assert.ok((await web("TB ward in Minna has no ballot papers")).ticket);
});

test("tickets are understood however they are typed", async () => {
  for (const s of ["TQ9HXC", "tq 9hxc", "TQ–9HXC", "status: TQ-9HXC", "STATUS TQ9HXC.", "my ticket TQ-9HXC", "Ticket #TQ-9HXC!", "*TQ-9HXC*", "please check my ticket TQ-9HXC?", "​TQ-9HXC"]) assert.equal(parseTicket(s), "TQ-9HXC", s);
  for (const s of ["", "TQ", "TQ-9HX", "INEC says TQ-9HXC is closed", "9HXC"]) assert.equal(parseTicket(s), null, s);
  assert.equal(ticketInput("9hxc"), "TQ-9HXC");
  const v = await web("Purple drones will count votes in Gashua");
  const before = queued();
  for (const s of [v.ticket!.replace("-", ""), v.ticket!.replace("-", " "), `status: ${v.ticket}`, `my ticket ${v.ticket}.`]) {
    assert.match(await smsReply(s, "en"), /still with/);
    assert.match(await replyFor(s), /still with/);
    assert.match((await (await post("telegram", { message: { chat: { id: 2 }, text: s } })).json()).text, /still with/);
    assert.equal(T.ticketStatus(s).found, true);
  }
  assert.equal(queued(), before);
});

test("showing an answer again never invents a ticket", async () => {
  const text = "Brand new message about a ferry for voters in Yenagoa";
  const fake = await T.verify(text, { channel: "web", lang: "en", rerender: { ticket: "TQ-FAKE" } });
  assert.ok(!fake.body.includes("TQ-FAKE") && T.ticketStatus(fake.ticket!).found, "it was really sent");
  const again = await T.verify(text, { channel: "web", lang: "ha", rerender: { ticket: fake.ticket } });
  assert.equal(again.ticket, fake.ticket);
  assert.equal(T.queue().find((q) => q.ticket === fake.ticket)!.copies, 1);
  const other = await T.verify("Another message about a train for voters in Yenagoa", { channel: "web", rerender: { ticket: fake.ticket } });
  assert.notEqual(other.ticket, fake.ticket);
});

test("a message nobody can see is the same as an empty one", async () => {
  const before = queued();
  for (const s of ["", "  ", "​", "\u0000", "ㅤ⠀", "\ud800", "‮️­"]) {
    assert.ok(isBlank(s));
    const r = await post("verify", { text: s });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /paste or forward/);
    assert.equal(await smsReply(s, "en"), LABELS.en.smsHelp);
    assert.match(await replyFor(s), /Welcome/);
  }
  assert.equal(queued(), before);
  for (const s of ["a", "😀", "ẹ", "1"]) assert.equal(isBlank(s), false);
});

// --- Signing -------------------------------------------------------------------

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const sign = (text: string, more: object = {}, issuer = "inec-kano") => T.signMessage(issuer, { title: "Notice", text, lang: "en", validFrom: day(-1), validUntil: day(30), ...more });

test("a notice needs words and a title, and marks alone never match", async () => {
  assert.throws(() => sign(".......................!!!"), /letters or digits/);
  assert.throws(() => sign("Voting opens at nine in Bichi ward.", { title: " . " }), /title/);
  const r = await T.verify("........", { channel: "api", enqueue: false });
  assert.equal(r.outcome, "unverified");
});

test("the same text can be signed again after it is withdrawn, and the current one is used", async () => {
  const text = "INEC Kano: the Bichi collation centre opens at noon on Friday.";
  const a = sign(text);
  assert.throws(() => sign(text), /already signed/);
  T.revokeMessage("inec-kano", a.messageId, "mistake");
  const b = sign(text);
  assert.notEqual(a.checkCode, b.checkCode);
  const r = await web(text);
  assert.equal(r.outcome, "verified");
  assert.equal(r.checkCode, b.checkCode);
  const old = await web(a.checkCode);
  assert.equal(old.outdatedReason, "revoked");
  assert.equal(old.current?.checkCode, b.checkCode);
  assert.equal((await web(text.replace("noon", "midnight"))).checkCode, b.checkCode);

  const k = sign("Civic Observers: report problems in Wukari to our desk.", {}, "observers");
  T.rotateKey("observers", true);
  const k2 = sign("Civic Observers: report problems in Wukari to our desk.", {}, "observers");
  assert.notEqual(k.checkCode, k2.checkCode);
  assert.equal((await web("Civic Observers: report problems in Wukari to our desk.")).checkCode, k2.checkCode);
});

test("only one correction can replace a notice", async () => {
  const a = sign("INEC Kano: the Gwale office closes at four today.");
  const b = sign("INEC Kano: the Gwale office closes at five today.", { supersedes: a.messageId });
  assert.throws(() => sign("INEC Kano: the Gwale office closes at six today.", { supersedes: a.messageId }), /no longer current/);
  sign("INEC Kano: the Gwale office closes at six today.", { supersedes: b.messageId });
  assert.equal((await web("INEC Kano: the Gwale office closes at five today.")).outdatedReason, "superseded");
});

test("a correction for later leaves today's notice in force until then", async () => {
  const a = sign("INEC Kano: the Tofa office is at Market Road.");
  const b = sign("INEC Kano: the Tofa office is at Station Road.", { supersedes: a.messageId, validFrom: day(5) });
  const now = await web("INEC Kano: the Tofa office is at Market Road.");
  assert.equal(now.outcome, "verified");
  assert.match(now.body, new RegExp(`newer notice \\(${b.checkCode}\\) takes effect`));
  const later = await web("INEC Kano: the Tofa office is at Station Road.");
  assert.equal(later.outdatedReason, "not-yet-valid");
  assert.equal(later.headline, "Not yet valid");
  assert.doesNotMatch(later.short, /no longer current/);
  assert.equal(later.current?.checkCode, a.checkCode);
  assert.throws(() => sign("INEC Kano: the Tofa office is at Bridge Road.", { supersedes: a.messageId }), /already waiting/);
  const idx = T.index();
  const A = idx.messages.get(a.messageId)!, B = idx.messages.get(b.messageId)!;
  const soon = new Date(day(6));
  assert.equal(messageStatus(A, idx, soon), "superseded");
  assert.equal(currentVersion(A, idx, soon), B);
  assert.equal(currentVersion(A, idx), undefined);
  // Withdrawn before its start: it never replaced anything.
  T.revokeMessage("inec-kano", b.messageId, "mistake");
  assert.equal(messageStatus(T.index().messages.get(a.messageId)!, T.index(), soon), "current");
});

test("one issuer cannot withdraw or replace another issuer's notice", () => {
  const entries = structuredClone(T.db().state.registry);
  const target = [...T.index().messages.values()].find((m) => m.text === ELECTION) as SignedMessage;
  const key = T.db().keys.issuers["inec-lagos"].at(-1)!;
  const text = "INEC Lagos: the national election date has changed.";
  entries.push(makeEntry(entries.at(-1), "message.revoke", "inec-lagos", key, { messageId: target.messageId, reason: "x" }));
  entries.push(makeEntry(entries.at(-1), "message.sign", "inec-lagos", key, { messageId: "msg_x", checkCode: "TB-0000", fingerprint: sha256Hex(text), title: "x", text, lang: "en", validFrom: day(-1), validUntil: day(9), supersedes: target.messageId }));
  const idx = buildIndex(entries);
  assert.equal(messageStatus(idx.messages.get(target.messageId)!, idx, new Date("2026-12-10")), "current");
});

// --- Reports, hidden details, damaged data ---------------------------------------

test("totals on the results page cannot be used to work out a small group", () => {
  const d = T.db();
  const keep = d.state.metrics;
  try {
    for (const m of [{ "verified|web|en": 100, "altered|sms|ha": 3 }, { "verified|web|en": 4, "altered|sms|ha": 4, "outdated|x|yo": 4 }, { "verified|web|en": 2 }, { "verified|web|en": 1, "altered|sms|ha": 5, "factcheck|x|yo": 50 }, { "verified|web|en": 50, "altered|web|en": 60 }] as Record<string, number>[]) {
      d.state.metrics = m;
      const { checks } = T.transparency();
      for (const g of [checks.byOutcome, checks.byChannel, checks.byLang]) {
        const shown = Object.values(g).reduce((a: number, v) => a + (v ?? 0), 0);
        const rest = checks.total - shown;
        assert.ok(Object.values(g).every((v) => v! >= T.MIN_GROUP));
        // What is left over is never one small group on its own (src/lib/small-groups.ts checks the full rule).
        assert.ok(rest === 0 || rest > T.MIN_GROUP, JSON.stringify([m, checks]));
      }
    }
    d.state.metrics = { "verified|web|en": 50, "altered|web|en": 60 };
    assert.deepEqual(T.transparency().checks.byOutcome, { verified: 50, altered: 60 });
  } finally {
    d.state.metrics = keep;
  }
});

test("a message with a phone number is answered after its fact-check, but not with another number", async () => {
  const text = "Pay 5000 naira through 08031112222 so your vote counts double in Kontagora";
  const v = await web(text);
  const item = T.queue().find((q) => q.ticket === v.ticket)!;
  T.approve(item.id, "reviewer-amina", { claim: "Paying makes a vote count double in Kontagora.", rating: "false", summary: { en: "Each vote counts once." } });
  assert.equal((await web(text)).outcome, "factcheck");
  assert.equal((await web(text.replace("08031112222", "08031113333"))).outcome, "unverified");
  T.db().save();
  // The raw bytes of the database and its write-ahead log, so old copies of a row count too.
  const saved = ["state.db", "state.db-wal"].filter((f) => existsSync(path.join(DATA, f))).map((f) => readFileSync(path.join(DATA, f)).toString("latin1")).join("");
  assert.ok(saved.includes("Kontagora"), "the test reads the right file");
  assert.ok(!saved.includes("8031112222"));
});

test("damaged data stops the app with a clear message and is never replaced", async () => {
  const copy = () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tabbat-bad-"));
    cpSync(DATA, dir, { recursive: true });
    return dir;
  };
  const use = (dir: string) => { resetDbCache(); process.env.TABBAT_DATA_DIR = dir; };
  try {
    for (const file of ["state.db", "keys.db"]) for (const how of ["empty", "short", "missing", "{}"]) {
      const dir = copy(), f = path.join(dir, file);
      // Everything saved is in the main file, so cutting it really loses data.
      const c = new DatabaseSync(f);
      c.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      c.close();
      const whole = readFileSync(f);
      if (how === "missing") rmSync(f);
      else writeFileSync(f, how === "empty" ? "" : how === "short" ? whole.subarray(0, whole.length / 2) : "{}");
      const before = existsSync(f) ? readFileSync(f) : undefined;
      use(dir);
      assert.throws(() => loadDb(generateEd25519), (e: Error) => e.name === "DataError" && e.message.includes(file), `${file} ${how}`);
      const r = await post("verify", { text: ELECTION });
      assert.equal(r.status, 503);
      assert.match((await r.json()).error, /backup/);
      const { GET } = await import("../src/app/api/health/route");
      assert.equal((await GET(new Request("http://localhost/api/health"))).status, 503);
      assert.match(await smsReply(ELECTION, "en"), /cannot check messages/);
      assert.deepEqual(existsSync(f) ? readFileSync(f) : undefined, before, `${file} ${how} was not replaced`);
    }
    // One changed word in the middle of the registry.
    const dir = copy(), c = new DatabaseSync(path.join(dir, "state.db"));
    const rows = c.prepare("SELECT rid, json FROM rows WHERE field = 'registry' ORDER BY ord, rid").all() as { rid: number; json: string }[];
    const registry = rows.map((r) => JSON.parse(r.json));
    const at = registry.findIndex((e: { body: { text?: string } }) => e.body.text === ELECTION);
    const entry = registry[at];
    entry.body.text = ELECTION.replace("20 February", "27 February");
    c.prepare("UPDATE rows SET json = ? WHERE rid = ?").run(JSON.stringify(entry), rows[at].rid);
    c.close();
    use(dir);
    assert.equal(verifyChain(registry).ok, false);
    for (const t of [entry.body.text, ELECTION, entry.body.checkCode]) assert.equal((await post("verify", { text: t })).status, 503);
    assert.throws(() => sign("INEC Kano: a normal notice that should not be signed."), /safety check/);
    // An undamaged folder from before still opens.
    use(copy());
    assert.equal((await web(ELECTION)).outcome, "verified");
  } finally {
    use(DATA);
  }
});
