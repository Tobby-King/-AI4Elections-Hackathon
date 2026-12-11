// Issuer onboarding: the public sandbox (nothing saved) and the operator's real path.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-onboard-"));

import * as T from "../src/lib/tabbat";
import { alteredCopy, runSandbox, SANDBOX_ISSUERS } from "../src/lib/onboarding";
import { verifyChain } from "../src/lib/registry";
import { resetLimits } from "../src/lib/http";

const root = path.join(__dirname, "..");
after(() => { delete process.env.TABBAT_PUBLIC_DEMO; });

test("every sample issuer goes through all eight steps with the chain intact", () => {
  for (const iss of SANDBOX_ISSUERS) {
    const r = runSandbox(iss.id);
    assert.deepEqual(r.steps.map((s) => s.id), ["create", "keygen", "register", "sign", "publish", "verify", "rotate", "revoke"]);
    assert.ok(r.steps.every((s) => s.chainOk), `${iss.id}: a step broke the chain`);
    assert.equal(r.chain.ok, true);
    // The run's entries check out with the same verifier the real registry uses.
    assert.equal(verifyChain(r.entries).ok, true);
    assert.deepEqual(r.entries.map((e) => e.type), ["registry.genesis", "issuer.register", "message.sign", "key.rotate", "message.sign", "key.rotate", "key.revoke"]);
    // First notice: signed by the retired key, still valid. Second: signed by the stolen key, revoked.
    assert.deepEqual(r.notices.map((n) => n.status), ["current", "revoked"]);
    // A fake signed with the stolen key is refused.
    assert.equal(r.forgery.ok, false);
    assert.ok(r.forgery.problems.includes("signed with a revoked key"));
    // The voter's four checks.
    assert.deepEqual(r.checks.map((c) => c.answer), ["signed", "signed", "altered", "unknown"], iss.id);
    assert.equal(r.checks[0].status, "current");
    assert.ok(r.checks[2].changed!.added.length > 0, `${iss.id}: the edit should be shown`);
  }
});

test("no private key ever leaves the sandbox", () => {
  const out = JSON.stringify(runSandbox(SANDBOX_ISSUERS[1].id));
  assert.doesNotMatch(out, /PRIVATE KEY|privateKeyPem/);
});

test("sample issuers are invented and none is a party or campaign", () => {
  for (const i of SANDBOX_ISSUERS) {
    assert.match(i.name, /fictional/i);
    assert.ok(["electoral-body", "observer", "newsroom"].includes(i.role));
    assert.doesNotMatch(`${i.name} ${i.sample.text}`, /\b(INEC|APC|PDP|LP|NNPP|ADC|party|candidate|campaign)\b/i);
  }
});

test("a visitor's own notice is used, and bad input is refused", () => {
  const r = runSandbox("sandbox-newsroom", { title: "Polling unit moved", text: "Harmattan Desk: Polling unit 004 in our invented ward has moved to the primary school hall, 200 metres east." });
  assert.equal(r.entries[2].body.title, "Polling unit moved");
  assert.deepEqual(r.checks.map((c) => c.answer), ["signed", "signed", "altered", "unknown"]);
  assert.throws(() => runSandbox("inec-hq"), /sample issuers/);
  assert.throws(() => runSandbox("sandbox-newsroom", { text: "too short" }), /too short/);
  assert.throws(() => runSandbox("sandbox-newsroom", { text: "x".repeat(1600) }), /too long/);
});

test("edited copies differ from the notice", () => {
  for (const i of SANDBOX_ISSUERS) assert.notEqual(alteredCopy(i.sample.text), i.sample.text);
  assert.equal(alteredCopy("Open on 14 August"), "Open on 21 August");
  assert.equal(alteredCopy("We have NOT said so"), "We have now said so");
});

test("the sandbox route is open in the public demo and leaves the shared registry alone", async () => {
  process.env.TABBAT_PUBLIC_DEMO = "true";
  resetLimits();
  const before = T.db().state.registry.length;
  const auditBefore = T.db().state.audit.length;
  const route = await import("../src/app/api/onboard/route");
  const list = await (await route.GET(new Request("http://localhost/api/onboard"))).json();
  assert.equal(list.issuers.length, SANDBOX_ISSUERS.length);
  const post = (b: object) => route.POST(new Request("http://localhost/api/onboard", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));
  const res = await post({ issuer: "sandbox-pu-watch" });
  assert.equal(res.status, 200);
  const r = await res.json();
  assert.equal(r.sandbox, true);
  assert.equal(r.chain.ok, true);
  assert.equal((await post({ issuer: "nope" })).status, 400);
  assert.equal(T.db().state.registry.length, before, "the shared registry must not change");
  assert.equal(T.db().state.audit.length, auditBefore);
  // Ten runs a minute per caller, then "please wait".
  const codes = [];
  for (let i = 0; i < 10; i++) codes.push((await post({ issuer: "sandbox-pu-watch" })).status);
  assert.ok(codes.includes(429));
  resetLimits();
  delete process.env.TABBAT_PUBLIC_DEMO;
});

test("the onboarding page is in the navigation and not closed in the public demo", () => {
  assert.match(readFileSync(path.join(root, "src/components/AppShell.tsx"), "utf8"), /href: "\/onboard"/);
  assert.doesNotMatch(readFileSync(path.join(root, "src/app/onboard/page.tsx"), "utf8"), /closedInPublicDemo/);
});

test("the operator registers a real issuer, which signs, rotates and revokes on the shared registry", () => {
  const r = T.registerIssuer({ id: "okan-room", name: "Okan Civic Situation Room (test)", shortName: "Okan Room", role: "observer", aliases: ["Okan Room", " ", "Okan Room"] });
  assert.match(r.keyId, /^k_/);
  const iss = T.issuersPublic().find((i) => i.id === "okan-room")!;
  assert.ok(iss, "the new issuer is public");
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  const m = T.signMessage("okan-room", { title: "Not a boycott", text: "Okan Room: We have not called for any boycott. Ignore voice notes that say so.", lang: "en", validFrom: day(-1), validUntil: day(30) });
  assert.equal(m.status, "current");
  assert.equal(m.issuer.id, "okan-room");
  T.rotateKey("okan-room");
  assert.equal(T.issuerMessages("okan-room")[0].status, "current", "a scheduled rotation keeps old notices valid");
  const m2 = T.signMessage("okan-room", { title: "Helpline", text: "Okan Room: Our incident desk is open from 7am to 10pm on election day.", lang: "en", validFrom: day(-1), validUntil: day(30) });
  T.rotateKey("okan-room", true);
  const now = T.issuerMessages("okan-room");
  assert.equal(now.find((x) => x.messageId === m.messageId)!.status, "current", "revoking the new key leaves notices from the old one alone");
  assert.equal(now.find((x) => x.messageId === m2.messageId)!.status, "revoked", "notices signed with a stolen key show as revoked");
  assert.equal(T.chainReport().ok, true);
  assert.throws(() => T.registerIssuer({ id: "okan-room", name: "Again", role: "observer" }), /already exists/);
  assert.throws(() => T.registerIssuer({ id: "some-party", name: "Some Party", role: "party" }), /cannot sign/);
  assert.throws(() => T.registerIssuer({ id: "X!", name: "Bad id", role: "newsroom" }), /issuer id/);
});
