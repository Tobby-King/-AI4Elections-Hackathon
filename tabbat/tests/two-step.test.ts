/** Two-step sign-in (TOTP, RFC 6238) and recovery codes. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const DATA = (process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-2fa-")));
process.env.MONITOR_SCHEDULER = "off";
for (const k of ["TABBAT_PUBLIC_DEMO", "TABBAT_REQUIRE_2FA", "TABBAT_TWO_PERSON_RULE", "TABBAT_SESSION_SECRET"]) delete process.env[k];

const jar = new Map<string, string>();
const nextHeaders = createRequire(path.join(process.cwd(), "package.json"))("next/headers") as Record<string, unknown>;
nextHeaders.cookies = async () => ({
  get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n) } : undefined),
  set: (n: string, v: string) => void jar.set(n, v),
  delete: (n: string) => void jar.delete(n),
});

import * as T from "../src/lib/tabbat";
import * as H from "../src/lib/http";
import { createUser, findUser, listUsers, updateUser } from "../src/lib/accounts";
import { base32Decode, base32Encode, checkTotp, hashRecoveryCode, hotp, totp } from "../src/lib/totp";
import { MAX_CODE_FAILS, resetCodeFails } from "../src/lib/two-step";

const API = path.join(process.cwd(), "src/app/api");
type Handler = (req: Request, ctx?: unknown) => Promise<Response>;
const load = (p: string) => import(path.join(API, p, "route.ts")) as Promise<Record<string, Handler>>;
const req = (url: string, json?: unknown, ip = "10.3.3.3") =>
  new Request(`http://localhost${url}`, { method: json === undefined ? "GET" : "POST", body: json === undefined ? undefined : JSON.stringify(json), headers: { host: "localhost", "content-type": "application/json", "x-forwarded-for": ip } });
const PW = "correct-horse-battery-staple";
const signIn = async (username: string, code?: string, ip?: string) => (await load("session")).POST(req("/api/session", { username, password: PW, ...(code ? { code } : {}) }, ip));
const twoStep = async (json?: unknown) => (await load("account/two-step"))[json === undefined ? "GET" : "POST"](req("/api/account/two-step", json));

beforeEach(() => {
  H.resetLimits();
  resetCodeFails();
});

test("TOTP matches the RFC 6238 test vectors (SHA-1, 8 digits)", () => {
  const key = Buffer.from("12345678901234567890");
  const cases: [number, string][] = [[59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"], [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"]];
  for (const [t, want] of cases) assert.equal(hotp(key, Math.floor(t / 30), 8), want, String(t));
  // RFC 4226 HOTP vectors, 6 digits.
  assert.deepEqual([0, 1, 2, 9].map((c) => hotp(key, c)), ["755224", "287082", "359152", "520489"]);
});

test("base32 round-trips, and codes from one step either side are accepted, once", () => {
  const raw = Buffer.from("any secret bytes!!!!");
  assert.deepEqual(base32Decode(base32Encode(raw)), raw);
  const secret = base32Encode(raw);
  const now = 1_800_000_000_000;
  const code = totp(secret, now);
  assert.notEqual(checkTotp(secret, code, now), null);
  assert.notEqual(checkTotp(secret, totp(secret, now - 30_000), now), null, "30 s slow");
  assert.notEqual(checkTotp(secret, totp(secret, now + 30_000), now), null, "30 s fast");
  assert.equal(checkTotp(secret, totp(secret, now - 90_000), now), null, "too old");
  const step = checkTotp(secret, code, now)!;
  assert.equal(checkTotp(secret, code, now, step), null, "a used code is refused");
  for (const bad of ["", "12345", "1234567", "abcdef", "000000x"]) assert.equal(checkTotp(secret, bad, now), null, bad);
});

test("setup, then sign-in needs the code; recovery codes work once and are only stored as hashes", async () => {
  T.db();
  await createUser({ username: "ada", name: "Ada", roles: ["admin"], password: PW }, "cli");
  await createUser({ username: "ngozi", name: "Ngozi", roles: ["approver", "reviewer"], password: PW }, "cli");
  jar.clear();
  assert.equal((await signIn("ngozi")).status, 200, "no two-step yet: password alone");
  assert.equal((await (await twoStep()).json()).enabled, false);
  const { secret, uri } = await (await twoStep({ action: "start" })).json();
  assert.match(uri, /^otpauth:\/\/totp\/Tabbat%3Angozi\?secret=[A-Z2-7]+&issuer=Tabbat/);
  assert.equal((await twoStep({ action: "confirm", code: "000000" === totp(secret) ? "111111" : "000000" })).status, 400, "a wrong first code");
  const done = await twoStep({ action: "confirm", code: totp(secret) });
  assert.equal(done.status, 200);
  const { recoveryCodes } = await done.json();
  assert.equal(recoveryCodes.length, 10);
  assert.ok(recoveryCodes.every((c: string) => /^[a-z2-7]{4}(-[a-z2-7]{4}){3}$/.test(c)));

  // Stored: hashes only; the public list shows a flag, never the secret.
  const u = findUser(listUsers().find((x) => x.username === "ngozi")!.id)!;
  assert.deepEqual(u.totp!.recovery, recoveryCodes.map(hashRecoveryCode));
  assert.ok(!JSON.stringify(u.totp).includes(recoveryCodes[0]));
  const pub = listUsers().find((x) => x.username === "ngozi")!;
  assert.equal(pub.twoStep, true);
  assert.ok(!JSON.stringify(pub).includes(secret));
  const state = ["state.db", "state.db-wal"].filter((f) => existsSync(path.join(DATA, f))).map((f) => readFileSync(path.join(DATA, f)).toString("latin1")).join("");
  assert.ok(!state.includes(secret), "the secret is not in the public state");

  jar.clear();
  const noCode = await signIn("ngozi");
  assert.equal(noCode.status, 401);
  assert.equal((await noCode.json()).needCode, true);
  assert.equal(jar.size, 0, "no session without the code");
  assert.equal((await signIn("ngozi", "123456")).status, 401);
  // The code from setup was already used, so the next valid one is needed: wait for no clock, use a recovery code.
  const rec = await signIn("ngozi", recoveryCodes[0].toUpperCase());
  assert.equal(rec.status, 200, "a recovery code works, case and dashes do not matter");
  jar.clear();
  assert.equal((await signIn("ngozi", recoveryCodes[0])).status, 401, "but only once");
  assert.equal(findUser(u.id)!.totp!.recovery.length, 9);
  assert.ok(T.auditLog(20).some((a) => a.action === "user.2fa.recovery" && a.actor === u.id));
});

test("wrong codes are limited per account, even from many addresses", async () => {
  jar.clear();
  for (let i = 0; i < MAX_CODE_FAILS; i++) assert.equal((await signIn("ngozi", "999999", `10.9.0.${i}`)).status, 401);
  const u = findUser(listUsers().find((x) => x.username === "ngozi")!.id)!;
  const blocked = await signIn("ngozi", totp(u.totp!.secret, Date.now() + 30_000), "10.9.1.1");
  assert.equal(blocked.status, 429, "the right code is refused after 5 wrong ones");
  assert.equal(jar.size, 0);
});

test("TABBAT_REQUIRE_2FA closes approver tools until two-step is on; reviewer tools stay open", async () => {
  await createUser({ username: "musa", name: "Musa", roles: ["approver", "reviewer"], password: PW }, "cli");
  process.env.TABBAT_REQUIRE_2FA = "true";
  try {
    jar.clear();
    assert.equal((await signIn("musa")).status, 200, "can still sign in, to set it up");
    const s = await (await (await load("session")).GET(req("/api/session"))).json();
    assert.equal(s.session.needsTwoStep, true);
    assert.equal((await (await load("queue")).GET(req("/api/queue"))).status, 200, "fact-checker tools open");
    const item = (await T.verify("INEC says voters in Lafia must queue from 4am, share this", { channel: "web" })).ticket;
    const id = T.queue("open").find((q) => q.ticket === item)!.id;
    const approve = await (await load("queue/[id]/approve")).POST(req("/api/queue/x/approve", { claim: "c", rating: "false", summary: { en: "s" } }), { params: Promise.resolve({ id }) });
    assert.equal(approve.status, 403);
    assert.match((await approve.json()).error, /two-step sign-in first/);
    // Set it up, sign in again with a code: approver tools open.
    const { secret } = await (await twoStep({ action: "start" })).json();
    assert.equal((await twoStep({ action: "confirm", code: totp(secret) })).status, 200);
    assert.equal((await twoStep({ action: "disable", code: totp(secret, Date.now() + 30_000) })).status, 400, "cannot turn off while required");
    jar.clear();
    assert.equal((await signIn("musa", totp(secret, Date.now() + 30_000))).status, 200);
    const s2 = await (await (await load("session")).GET(req("/api/session"))).json();
    assert.equal(s2.session.needsTwoStep, undefined);
  } finally {
    delete process.env.TABBAT_REQUIRE_2FA;
  }
});

test("only another admin can reset a lost phone; the reset ends sessions and is logged", async () => {
  const ada = listUsers().find((x) => x.username === "ada")!;
  const musa = listUsers().find((x) => x.username === "musa")!;
  assert.throws(() => updateUser(ada.id, { resetTwoStep: true }, ada.id), /another admin/);
  updateUser(musa.id, { resetTwoStep: true }, ada.id);
  assert.equal(findUser(musa.id)!.totp, undefined);
  assert.ok(T.auditLog(5).some((a) => a.action === "user.update" && a.detail?.includes("two-step sign-in reset")));
  jar.clear();
  assert.equal((await signIn("musa")).status, 200, "password alone again");
});

test("off by default: no flag, no code needed, so the local demo works", async () => {
  assert.equal(process.env.TABBAT_REQUIRE_2FA, undefined);
  await createUser({ username: "tolu", name: "Tolu", roles: ["admin", "approver"], password: PW }, "cli");
  jar.clear();
  assert.equal((await signIn("tolu")).status, 200);
  assert.equal((await (await load("audit")).GET(req("/api/audit"))).status, 200);
});
