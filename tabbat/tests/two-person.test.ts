/**
 * The two-person rule: one person proposes, a different person approves.
 * Calls the real API handlers with a pretend cookie jar, as security.test.ts does.
 */
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-2p-"));
process.env.MONITOR_SCHEDULER = "off";
process.env.TABBAT_TWO_PERSON_RULE = "true";
for (const k of ["TABBAT_PUBLIC_DEMO", "TABBAT_REQUIRE_2FA", "TABBAT_SESSION_SECRET"]) delete process.env[k];

const jar = new Map<string, string>();
const nextHeaders = createRequire(path.join(process.cwd(), "package.json"))("next/headers") as Record<string, unknown>;
nextHeaders.cookies = async () => ({
  get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n) } : undefined),
  set: (n: string, v: string) => void jar.set(n, v),
  delete: (n: string) => void jar.delete(n),
});

import * as T from "../src/lib/tabbat";
import * as H from "../src/lib/http";
import * as M from "../src/lib/monitor";
import { createUser, findUser } from "../src/lib/accounts";
import { twoPersonRule } from "../src/lib/two-person";

const API = path.join(process.cwd(), "src/app/api");
type Handler = (req: Request, ctx?: unknown) => Promise<Response>;
const load = (p: string) => import(path.join(API, p, "route.ts")) as Promise<Record<string, Handler>>;
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });
const req = (url: string, json?: unknown) =>
  new Request(`http://localhost${url}`, { method: json === undefined ? "GET" : "POST", body: json === undefined ? undefined : JSON.stringify(json), headers: { host: "localhost", "content-type": "application/json", "x-forwarded-for": "10.2.2.2" } });

const PW = "correct-horse-battery-staple";
const ids: Record<string, string> = {};
before(async () => {
  const kano = T.issuersPublic()[0].id;
  const people: [string, string[], string?][] = [["admin", ["admin"]], ["amina", ["reviewer"]], ["tunde", ["reviewer", "approver"]], ["bisi", ["approver"]], ["iss1", ["issuer"], kano], ["iss2", ["issuer"], kano]];
  for (const [username, roles, issuerId] of people) ids[username] = (await createUser({ username, name: `${username} (test)`, roles: roles as never, password: PW, ...(issuerId ? { issuerId } : {}) }, "test")).id;
});
beforeEach(() => {
  jar.clear();
  H.resetLimits();
});
async function as(username: string) {
  jar.clear();
  const r = await (await load("session")).POST(req("/api/session", { username, password: PW }));
  assert.equal(r.status, 200, `sign in as ${username}`);
}

const VERDICT = { claim: "Polling units in Ilorin close at noon.", rating: "false", summary: { en: "No signed notice changes the closing time." } };

async function openItem(text: string) {
  const q = await T.verify(text, { channel: "web" });
  return T.queue("open").find((x) => x.ticket === q.ticket)!;
}

test("the rule is read from TABBAT_TWO_PERSON_RULE, and is on by default only in production", () => {
  assert.equal(twoPersonRule(), true);
  const was = { rule: process.env.TABBAT_TWO_PERSON_RULE, env: process.env.NODE_ENV };
  const env = process.env as Record<string, string | undefined>;
  try {
    delete env.TABBAT_TWO_PERSON_RULE;
    env.NODE_ENV = "development";
    assert.equal(twoPersonRule(), false);
    env.NODE_ENV = "production";
    assert.equal(twoPersonRule(), true);
    env.TABBAT_TWO_PERSON_RULE = "false";
    assert.equal(twoPersonRule(), false);
  } finally {
    env.TABBAT_TWO_PERSON_RULE = was.rule;
    env.NODE_ENV = was.env;
  }
});

test("verdict: a fact-checker proposes, the proposer cannot approve it, a different approver publishes it", async () => {
  const item = await openItem("INEC says polling units in Ilorin will close at noon on voting day, share this");
  const { POST } = await load("queue/[id]/approve");
  const go = (json: unknown) => POST(req("/api/queue/x/approve", json), ctx({ id: item.id }));

  await as("tunde");
  const p = await go(VERDICT);
  assert.equal(p.status, 200);
  assert.equal((await p.json()).pending, true, "saved as a proposal, not published");
  assert.ok(T.queue("open").some((x) => x.id === item.id), "still open");
  // Self-approval, both ways: sending the same words again, or confirming.
  const self = await go(VERDICT);
  assert.equal(self.status, 403);
  assert.match((await self.json()).error, /two-person rule: you proposed/);
  assert.equal((await go({ confirm: true })).status, 403);
  assert.ok(T.queue("open").some((x) => x.id === item.id), "self-approval published nothing");

  // A fact-checker without the approver role cannot approve someone else's proposal.
  await as("amina");
  assert.equal((await go({ confirm: true })).status, 403);

  await as("bisi");
  const ok = await go({ confirm: true });
  assert.equal(ok.status, 200);
  const fc = await ok.json();
  assert.equal(fc.reviewerId, ids.bisi);
  assert.equal(fc.proposedBy, ids.tunde);
  const entry = T.auditLog(50).find((a) => a.action === "verdict.publish" && a.ref === item.ticket)!;
  assert.equal(entry.actor, ids.bisi, "the log names the approver");
  assert.equal(entry.proposer, ids.tunde, "and the proposer");
  assert.ok(T.auditLog(50).some((a) => a.action === "verdict.propose" && a.ref === item.ticket && a.actor === ids.tunde));

  // The audit page shows both names.
  await as("admin");
  const shown = await (await (await load("audit")).GET(req("/api/audit"))).json();
  const row = shown.find((a: { action: string; ref?: string }) => a.action === "verdict.publish" && a.ref === item.ticket);
  assert.equal(row.actorName, "bisi (test)");
  assert.equal(row.proposerName, "tunde (test)");
});

test("verdict: changing the words makes a new proposal by the person who changed them", async () => {
  const item = await openItem("INEC says voters in Offa must bring two photos to vote, share this");
  const { POST } = await load("queue/[id]/approve");
  const go = (json: unknown) => POST(req("/api/queue/x/approve", json), ctx({ id: item.id }));
  await as("amina");
  assert.equal((await (await go(VERDICT)).json()).pending, true);
  await as("bisi");
  const edited = { ...VERDICT, rating: "misleading" };
  assert.equal((await (await go(edited)).json()).pending, true, "bisi's own version waits for someone else");
  assert.equal((await go(edited)).status, 403, "and bisi cannot approve it");
  await as("tunde");
  const r = await go(edited);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).proposedBy, ids.bisi);
});

test("verdict: the library refuses too, not only the page", () => {
  return openItem("INEC says ballots in Jebba will be counted next week, share this").then((item) => {
    assert.throws(() => T.approve(item.id, ids.bisi, VERDICT as T.Approval), /must first be proposed/);
    T.proposeVerdict(item.id, ids.bisi, VERDICT as T.Approval);
    assert.throws(() => T.approve(item.id, ids.bisi, VERDICT as T.Approval), /you proposed/);
    assert.throws(() => T.approve(item.id, ids.tunde, { ...VERDICT, claim: "Something else" } as T.Approval), /not the verdict that was proposed/);
    assert.equal(T.approve(item.id, ids.tunde, VERDICT as T.Approval).proposedBy, ids.bisi);
  });
});

test("notice: one issuer account proposes, the same account cannot approve, a second one signs it", async () => {
  const issuerId = T.issuersPublic()[0].id;
  const before = T.issuerMessages(issuerId).length;
  await as("iss1");
  const sign = await (await load("issuer/sign")).POST(req("/api/issuer/sign", { title: "Ward collation", text: "Ward collation centres open at 9am on Saturday.", lang: "en", validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 864e5).toISOString() }));
  assert.equal(sign.status, 200);
  const { pending } = await sign.json();
  assert.equal(pending.proposedBy, ids.iss1);
  assert.equal(T.issuerMessages(issuerId).length, before, "nothing signed yet");
  const pend = await load("issuer/pending");
  const self = await pend.POST(req("/api/issuer/pending", { id: pending.id, decision: "approve" }));
  assert.equal(self.status, 403);
  assert.equal(T.issuerMessages(issuerId).length, before);
  // The library refuses a direct signature too.
  assert.throws(() => T.signMessage(issuerId, pending.action.req, ids.iss1), /must first be proposed/);

  await as("iss2");
  const list = await (await pend.GET(req("/api/issuer/pending"))).json();
  assert.equal(list.pending[0].proposedByName, "iss1 (test)");
  const ok = await pend.POST(req("/api/issuer/pending", { id: pending.id, decision: "approve" }));
  assert.equal(ok.status, 200);
  const { result } = await ok.json();
  assert.equal(T.issuerMessages(issuerId).length, before + 1);
  const entry = T.auditLog(20).find((a) => a.action === "message.sign" && a.ref === result.checkCode)!;
  assert.equal(entry.actor, ids.iss2);
  assert.equal(entry.proposer, ids.iss1);
  assert.equal(T.pendingIssuerActions(issuerId).length, 0);
});

test("withdrawal and key change also wait for a second person; a proposal can be rejected", async () => {
  const issuerId = T.issuersPublic()[0].id;
  const target = T.issuerMessages(issuerId).find((m) => m.status !== "revoked")!;
  await as("iss1");
  const rv = await (await (await load("issuer/revoke")).POST(req("/api/issuer/revoke", { messageId: target.messageId, reason: "mistake" }))).json();
  assert.ok(rv.pending);
  const rot = await (await (await load("issuer/rotate")).POST(req("/api/issuer/rotate", { compromised: false }))).json();
  assert.ok(rot.pending);
  assert.ok(T.issuerMessages(issuerId).find((m) => m.messageId === target.messageId)!.status !== "revoked", "not withdrawn yet");
  await as("iss2");
  const pend = await load("issuer/pending");
  assert.equal((await pend.POST(req("/api/issuer/pending", { id: rot.pending.id, decision: "reject" }))).status, 200);
  assert.ok(T.auditLog(10).some((a) => a.action === "issuer.reject" && a.actor === ids.iss2 && a.proposer === ids.iss1));
  assert.equal((await pend.POST(req("/api/issuer/pending", { id: rv.pending.id, decision: "approve" }))).status, 200);
  assert.equal(T.issuerMessages(issuerId).find((m) => m.messageId === target.messageId)!.status, "revoked");
  assert.equal(T.auditLog(10).find((a) => a.action === "message.revoke")!.proposer, ids.iss1);
});

test("AI draft: whoever asked for it or last changed it cannot approve it", async () => {
  await M.ensureMonitor();
  const rumour = M.overview(undefined, "test").rumours[0];
  assert.ok(rumour, "the sample monitoring data has a rumour");
  const d = await M.createDraft(rumour.id, { action: "statement", instructions: "Say polling units open at 8am." }, ids.amina);
  await assert.rejects(M.approveDraft(rumour.id, d.id, ids.amina), /you proposed this draft/);
  // An approver who changes the words becomes the proposer of the new words.
  await assert.rejects(M.approveDraft(rumour.id, d.id, ids.bisi, { title: "Polling hours", body: "Polling units open at 8am. Bring your PVC." }), /you proposed this draft/);
  const ok = await M.approveDraft(rumour.id, d.id, ids.tunde);
  assert.equal(ok.status, "approved");
  const entry = T.auditLog(10).find((a) => a.action === "monitor.draft.approve")!;
  assert.equal(entry.actor, ids.tunde);
  assert.equal(entry.proposer, ids.bisi);
});

test("monitoring cannot publish a fact-check on one person's word", () => {
  assert.throws(() => T.publishFactCheck(ids.bisi, { claim: "c", rating: "false", summaryEn: "s", lang: "en", variants: [] }), /must first be proposed/);
  assert.throws(() => T.publishFactCheck(ids.bisi, { claim: "c", rating: "false", summaryEn: "s", lang: "en", variants: [] }, ids.bisi), /you proposed/);
  assert.equal(findUser(ids.bisi)?.username, "bisi");
});
