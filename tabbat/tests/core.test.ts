import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-test-"));

import { normalize, extractCheckCode, skeleton } from "../src/lib/normalize";
import { canonicalJson } from "../src/lib/crypto";
import { verifyChain } from "../src/lib/registry";
import * as T from "../src/lib/tabbat";
import { SEED_MESSAGES } from "../src/lib/seed-data";

const ELECTION = SEED_MESSAGES.find((m) => m.key === "election-date")!.text;

before(() => {
  T.db();
});

test("normalisation survives forwarding artefacts", () => {
  const forwarded = `Forwarded\n*INEC notice:* The Presidential and National Assembly elections will hold on 20/02/2027 🇳🇬🗳️. Polling units open at 8.30 a.m. and close at 2:30 PM.  Voters must present their “Permanent Voter Card” (PVC). Any voter on the queue by 2:30pm will be allowed to vote.`;
  assert.equal(normalize(forwarded), normalize(ELECTION));
});

test("a changed date changes the fingerprint", () => {
  assert.notEqual(normalize(ELECTION.replace("20 February", "27 February")), normalize(ELECTION));
});

test("check codes and lookalike issuer names", () => {
  assert.equal(extractCheckCode("blah\nCheck: tb-7k3q"), "TB-7K3Q");
  assert.equal(skeleton("lNEC"), skeleton("INEC"));
  assert.equal(skeleton("1NEC"), skeleton("inec"));
});

test("canonical JSON sorts keys", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [1, { f: 1, e: 2 }], c: null } }), '{"a":{"c":null,"d":[1,{"e":2,"f":1}]},"b":1}');
});

test("seeded registry chain verifies", () => {
  const r = verifyChain(T.db().state.registry);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test("tampering with history is detected", () => {
  const copy = structuredClone(T.db().state.registry);
  const e = copy.find((x) => x.type === "message.sign" && String((x.body as any).text).includes("20 February"))!;
  (e.body as any).text = String((e.body as any).text).replace("20 February", "27 February");
  const r = verifyChain(copy);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((x) => x.seq === e.seq));
});

test("layer 1: verified, altered, outdated", async () => {
  const v = await T.verify(ELECTION, { channel: "api", enqueue: false });
  assert.equal(v.outcome, "verified");
  const a = await T.verify(ELECTION.replace("20 February 2027", "27 February 2027"), { channel: "api", enqueue: false });
  assert.equal(a.outcome, "altered");
  assert.ok(a.diff!.some((d) => d.op === "added" && d.text.includes("27")));
  const old = SEED_MESSAGES.find((m) => m.key === "offcycle-postponed")!.text;
  const o = await T.verify(old, { channel: "api", enqueue: false });
  assert.equal(o.outcome, "outdated");
  assert.equal(o.outdatedReason, "expired");
  const sup = SEED_MESSAGES.find((m) => m.key === "pvc-lagos-old")!.text;
  const s = await T.verify(sup, { channel: "api", enqueue: false });
  assert.equal(s.outcome, "outdated");
  assert.equal(s.outdatedReason, "superseded");
  assert.ok(s.current, "links current notice");
  const rv = await T.verify(SEED_MESSAGES.find((m) => m.key === "withdrawn")!.text, { channel: "api", enqueue: false });
  assert.equal(rv.outdatedReason, "revoked");
});

test("bare check code works over SMS", async () => {
  const v = await T.verify(ELECTION, { channel: "api", enqueue: false });
  const r = await T.verify(v.checkCode!, { channel: "sms", lang: "ha", enqueue: false });
  assert.equal(r.outcome, "verified");
  assert.equal(r.lang, "ha");
  const bad = await T.verify("TB-ZZZZ", { channel: "sms", enqueue: false });
  assert.equal(bad.outcome, "unverified");
});

test("layer 2: Pidgin paraphrase matches a fact-check", async () => {
  const r = await T.verify("Abeg una hear say INEC don shift the presidential election go next week? make una no comot house saturday", { channel: "web", enqueue: false });
  assert.equal(r.outcome, "factcheck");
  assert.equal(r.factCheck!.id, "fc-postponed");
});

test("layer 3 → verdict → next copy answered by layer 2", async () => {
  const rumour = "URGENT: INEC says all polling units in Ikorodu have moved to the LGA secretariat this Saturday. Forward to everyone!";
  const r = await T.verify(rumour, { channel: "telegram" });
  assert.equal(r.outcome, "unverified");
  assert.ok(r.ticket?.startsWith("TQ-"));
  assert.ok(r.triage!.score >= 0.5, "a claim that voting has moved ranks in the top half");
  assert.match(r.triage!.reasons.join(" | "), /voting date, time or place has changed/);
  const r2 = await T.verify(rumour.replace("URGENT: ", ""), { channel: "web" });
  assert.equal(r2.ticket, r.ticket, "same claim clusters into one ticket");
  const item = T.queue().find((q) => q.ticket === r.ticket)!;
  assert.equal(item.copies, 2);
  const draft = await T.draftFor(item.id, "reviewer-1");
  assert.ok(draft.summaryEn.length > 10);
  T.approve(item.id, "reviewer-1", { claim: "Polling units in Ikorodu have moved to the LGA secretariat.", rating: "false", summary: { en: "No signed notice moves any Ikorodu polling unit." } });
  const r3 = await T.verify("INEC says all polling units in Ikorodu have moved to the LGA secretariat on Saturday", { channel: "sms" });
  assert.equal(r3.outcome, "factcheck");
  assert.equal(T.ticketStatus(r.ticket!).status, "resolved");
});

test("signing, superseding and revoking from the issuer console", async () => {
  const m = T.signMessage("inec-lagos", { title: "Test", text: "INEC Lagos: Training of ad hoc staff holds at Ikeja on 30 January 2027.", lang: "en", validFrom: "2026-11-01", validUntil: "2027-02-01" });
  assert.match(m.checkCode, /^TB-[0-9A-Z]{4}$/);
  assert.equal((await T.verify(m.text, { channel: "api", enqueue: false })).outcome, "verified");
  assert.throws(() => T.signMessage("inec-kano", { title: "x", text: "Some other text long enough to sign here.", lang: "en", validFrom: "2026-11-01", validUntil: "2027-02-01", supersedes: m.messageId }));
  T.revokeMessage("inec-lagos", m.messageId, "mistake");
  assert.equal((await T.verify(m.text, { channel: "api", enqueue: false })).outcome, "outdated");
  assert.equal(T.chainReport().ok, true);
});

test("key rotation keeps chain valid; compromised key revokes its messages", async () => {
  const m = T.signMessage("observers", { title: "t", text: "Civic Observers Network: our volunteer briefing holds online on 12 January 2027.", lang: "en", validFrom: "2026-11-01", validUntil: "2027-02-01" });
  T.rotateKey("observers", true);
  assert.equal(T.chainReport().ok, true);
  assert.equal((await T.verify(m.text, { channel: "api", enqueue: false })).outdatedReason, "revoked");
  const m2 = T.signMessage("observers", { title: "t2", text: "Civic Observers Network: the volunteer briefing has moved to 19 January 2027.", lang: "en", validFrom: "2026-11-01", validUntil: "2027-02-01" });
  assert.equal((await T.verify(m2.text, { channel: "api", enqueue: false })).outcome, "verified");
});

test("redaction strips phone numbers, emails and handles", () => {
  assert.equal(T.redact("call 08031234567 or mail a@b.com @someone"), "call [phone] or mail [email] [handle]");
});

test("X: tag-to-check never says false without proof", async () => {
  const { post: p } = await T.xCreatePost("Heard the governorship election in Delta will now be on a Tuesday?? anyone know");
  const { reply, result } = await T.xTagToCheck(p.id);
  assert.equal(result.outcome, "unverified");
  assert.match(reply.text, /fact-checkers/);
  assert.doesNotMatch(reply.text, /\bfalse\b|\bfake\b/i);
});

test("the page never shows the tuning result without the weaker fresh one", async () => {
  const { evaluationSummary } = await import("../src/lib/tabbat");
  const ev = evaluationSummary()!;
  assert.ok(ev.fresh, "fresh results present");
  assert.ok(ev.fresh.organisers.claims === 300 && ev.fresh.organisers.answered >= ev.fresh.organisers.close);
  assert.ok(ev.fresh.heldOut.n > 0);
});

test("every language has every big answer word, and all five count as reviewed (10 Dec 2026)", async () => {
  const { BIG_WORDS, REVIEWED_LANGS } = await import("../src/lib/i18n");
  const keys = Object.keys(BIG_WORDS.en).sort();
  for (const l of ["pcm", "ha", "yo", "ig"] as const) {
    assert.deepEqual(Object.keys(BIG_WORDS[l]).sort(), keys);
    for (const k of keys) assert.ok(BIG_WORDS[l][k as keyof typeof BIG_WORDS.en].trim());
  }
  assert.deepEqual([...REVIEWED_LANGS], ["en", "pcm", "ha", "yo", "ig"]);
});

test("fonts are stored in the app and no page loads them from outside", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const css = readFileSync("src/styles/fonts.css", "utf8");
  const files = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
  assert.equal(files.length, 6);
  for (const f of files) assert.ok(existsSync(`public${f}`), f);
  assert.doesNotMatch(readFileSync("src/app/layout.tsx", "utf8") + css, /googleapis|gstatic/);
});
