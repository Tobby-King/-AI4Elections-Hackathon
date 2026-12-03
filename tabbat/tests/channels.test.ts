import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-ch-"));
process.env.WHATSAPP_APP_SECRET = "test-app-secret";
process.env.WHATSAPP_VERIFY_TOKEN = "test-verify";

import * as T from "../src/lib/tabbat";
import { oauthHeader, xLiveConfig } from "../src/lib/x-live";
import { handlePayload, replyFor, validSignature, verifySubscription } from "../src/lib/whatsapp";
import { SEED_MESSAGES } from "../src/lib/seed-data";

const ELECTION = SEED_MESSAGES.find((m) => m.key === "election-date")!.text;

test("X mention as a reply checks the parent post (Grok-style)", async () => {
  const { post: rumour } = await T.xCreatePost("BREAKING: INEC has moved the presidential election to next week, stay home on Saturday. RT!");
  const r = await T.xCreatePost("@TabbatCheck is this true?", { replyTo: rumour.id });
  assert.equal(r.result?.outcome, "factcheck");
  assert.equal(r.reply?.replyTo, r.post.id);
  assert.ok(r.reply?.bot);
});

test("X mention in a top-level post checks the post's own text", async () => {
  const r = await T.xCreatePost(`@TabbatCheck ${ELECTION}`);
  assert.equal(r.result?.outcome, "verified");
});

test("X bare mention gets help, a mention under Tabbat's reply re-checks the original", async () => {
  const help = await T.xCreatePost("@TabbatCheck");
  assert.ok(!help.result);
  assert.match(help.reply!.text, /Reply to any election post/);
  const { post: altered } = await T.xCreatePost(ELECTION.replace("20 February 2027", "27 February 2027").slice(0, 270));
  const first = await T.xCreatePost("@TabbatCheck?", { replyTo: altered.id });
  const again = await T.xCreatePost("@TabbatCheck still?", { replyTo: first.reply!.id });
  assert.equal(again.result?.outcome, "altered");
});

test("posts without a mention get no bot reply", async () => {
  const r = await T.xCreatePost("Just collected my PVC today");
  assert.equal(r.reply, undefined);
});

test("OAuth 1.0a signature matches the published X/Twitter example", () => {
  const h = oauthHeader(
    "POST",
    "https://api.twitter.com/1.1/statuses/update.json",
    { include_entities: "true", status: "Hello Ladies + Gentlemen, a signed OAuth request!" },
    { consumerKey: "xvz1evFS4wEEPTGEFPHBog", consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw", token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb", tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE" },
    "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
    "1318622958",
  );
  assert.match(h, /oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"/);
});

test("live X stays off and needs an allowlist by default", () => {
  const c = xLiveConfig();
  assert.equal(c.ready, false);
  assert.ok(c.problems.some((p) => p.includes("X_LIVE_ALLOWED_AUTHOR_IDS")));
});

test("WhatsApp webhook handshake and signature", () => {
  assert.equal(verifySubscription(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "test-verify", "hub.challenge": "42" })), "42");
  assert.equal(verifySubscription(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "42" })), null);
  const body = '{"object":"whatsapp_business_account"}';
  const sig = `sha256=${createHmac("sha256", "test-app-secret").update(body).digest("hex")}`;
  assert.equal(validSignature(body, sig), true);
  assert.equal(validSignature(body + " ", sig), false);
  assert.equal(validSignature(body, null), false);
});

test("WhatsApp messages get Tabbat replies, quoted, retries ignored", async () => {
  const sent: { to: string; body: string; ctx: string }[] = [];
  const send = async (to: string, body: string, ctx: string) => void sent.push({ to, body, ctx });
  const payload = {
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { messages: [
      { id: "wamid.A", from: "2348000000000", type: "text", text: { body: `Forwarded\n${ELECTION.replace("20 February 2027", "27 February 2027")}` } },
      { id: "wamid.B", from: "2348000000000", type: "audio" },
      { id: "wamid.C", from: "2348000000000", type: "text", text: { body: "hi" } },
    ] } }] }],
  };
  assert.equal(await handlePayload(payload, send), 3);
  assert.equal(await handlePayload(payload, send), 0, "retry deliveries ignored");
  assert.match(sent[0].body, /Altered official message/);
  assert.match(sent[0].body, /Your copy says:\* 27/);
  assert.equal(sent[0].ctx, "wamid.A");
  assert.match(sent[1].body, /Voice notes/);
  assert.match(sent[2].body, /Welcome to Tabbat/);
});

test("WhatsApp check code and ticket status", async () => {
  const v = await T.verify(ELECTION, { channel: "api", enqueue: false });
  assert.match(await replyFor(v.checkCode!), /Verified official message/);
  const q = await T.verify("INEC says voting in Jos will hold at night this year, share", { channel: "whatsapp" });
  assert.match(await replyFor(`STATUS ${q.ticket}`), /still with fact-checkers/);
});
