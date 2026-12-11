/**
 * Security checks on our own code. They call the real API handlers in this
 * process, with a pretend cookie jar. Nothing is sent over the network.
 */
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac } from "node:crypto";

const DATA = mkdtempSync(path.join(tmpdir(), "tabbat-sec-"));
/** The raw bytes of the public database and its write-ahead log, so old copies of a row count too. */
const savedState = () => ["state.db", "state.db-wal"].filter((f) => existsSync(path.join(DATA, f))).map((f) => readFileSync(path.join(DATA, f)).toString("latin1")).join("");
process.env.TABBAT_DATA_DIR = DATA;
process.env.MONITOR_SCHEDULER = "off";
process.env.WHATSAPP_APP_SECRET = "test-app-secret";
process.env.TABBAT_TRUSTED_PROXY_HOPS = "1";
process.env.TABBAT_CALLBACK_SECRET = "test-callback-secret-0123456789";
delete process.env.TABBAT_ALLOW_UNSIGNED_CALLBACKS;
for (const k of ["TABBAT_PUBLIC_DEMO", "TABBAT_DEMO_PASSCODE", "TABBAT_SESSION_SECRET", "TELEGRAM_WEBHOOK_SECRET", "MONITOR_LIVE_SEARCH"]) delete process.env[k];

// A pretend cookie jar, because there is no web server here.
const jar = new Map<string, string>();
let lastCookie: { name: string; opts: Record<string, unknown> } | undefined;
const nextHeaders = createRequire(path.join(process.cwd(), "package.json"))("next/headers") as Record<string, unknown>;
nextHeaders.cookies = async () => ({
  get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n) } : undefined),
  set: (n: string, v: string, o: Record<string, unknown>) => { jar.set(n, v); lastCookie = { name: n, opts: o }; },
  delete: (n: string) => void jar.delete(n),
});

import * as T from "../src/lib/tabbat";
import * as H from "../src/lib/http";
import { HttpError } from "../src/lib/auth";
import { createUser, findUser } from "../src/lib/accounts";
import { loadDb, MAX_AUDIT, MAX_BOT_AUDIT, MAX_POSTS, MAX_QUEUE, retentionDays, tidy } from "../src/lib/store";
import { dropPaidServices, llmConfig, publicDemo } from "../src/lib/llm";
import { listVoices } from "../src/lib/tts";
import { handlePayload, sendText, validSignature, verifySubscription } from "../src/lib/whatsapp";
import { workerAuthorized } from "../src/lib/monitor/worker-auth";
import { checkCallback, resetCallbackMemory, signCallback } from "../src/lib/callback-auth";

const API = path.join(process.cwd(), "src/app/api");
type Handler = (req: Request, ctx?: unknown) => Promise<Response>;
const load = (p: string) => import(path.join(API, p, "route.ts")) as Promise<Record<string, Handler>>;
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });

// Calls to the SMS and USSD gateway routes are signed like a real gateway would, unless a test says otherwise.
const GATEWAY = /^\/api\/(sms|ussd)$/;
function req(url: string, init: { method?: string; json?: unknown; raw?: BodyInit; headers?: Record<string, string>; ip?: string; unsigned?: boolean } = {}) {
  const raw = init.raw ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined);
  const signed = GATEWAY.test(url) && !init.unsigned && typeof raw === "string" ? signCallback(process.env.TABBAT_CALLBACK_SECRET ?? "", raw) : {};
  return new Request(`http://localhost${url}`, {
    method: init.method ?? (raw === undefined ? "GET" : "POST"),
    body: raw,
    headers: { host: "localhost", "content-type": "application/json", "x-forwarded-for": init.ip ?? "10.1.1.1", ...signed, ...init.headers },
    ...(raw instanceof ReadableStream ? { duplex: "half" } : {}),
  } as RequestInit);
}

// Test accounts, one per person. Made once, before the tests; there is no built-in account.
const PW = "correct-horse-battery-staple";
const PEOPLE = { admin: ["admin"], tunde: ["reviewer", "approver"], amina: ["reviewer"], approver: ["approver"], issuer0: ["issuer"], issuer1: ["issuer"] } as const;
before(async () => {
  for (const [username, roles] of Object.entries(PEOPLE)) {
    const n = username.match(/^issuer(\d)$/)?.[1];
    await createUser({ username, name: `${username} (test)`, roles: [...roles], password: PW, ...(n ? { issuerId: T.issuersPublic()[Number(n)].id } : {}) }, "test");
  }
});

const login = async (username = "tunde", password = PW, ip = "10.1.1.1") =>
  (await load("session")).POST(req("/api/session", { json: { username, password }, ip }));
const queueStatus = async () => (await (await load("queue")).GET(req("/api/queue"))).status;

const stream = (bytes: number) => {
  let left = bytes;
  return new ReadableStream({
    pull(c) {
      if (left <= 0) return c.close();
      c.enqueue(new Uint8Array(Math.min(left, 16_384)).fill(97));
      left -= 16_384;
    },
  });
};

async function inDemo<R>(fn: () => Promise<R>): Promise<R> {
  process.env.TABBAT_PUBLIC_DEMO = "true";
  try {
    return await fn();
  } finally {
    delete process.env.TABBAT_PUBLIC_DEMO;
  }
}

beforeEach(() => {
  jar.clear();
  H.resetLimits();
  resetCallbackMemory();
  T.db();
});

// --- Sign-in, sessions, sign-out -------------------------------------------

test("sign-in sets a locked-down cookie and the reply never holds the session id", async () => {
  const r = await login();
  assert.equal(r.status, 200);
  assert.ok(!("sid" in (await r.json()).session));
  assert.equal(lastCookie!.opts.httpOnly, true);
  assert.equal(lastCookie!.opts.sameSite, "strict");
  assert.equal(lastCookie!.opts.maxAge, 8 * 3600);
  assert.equal(await queueStatus(), 200);
});

test("a copied cookie stops working after sign-out", async () => {
  await login();
  const copy = jar.get("tabbat_session")!;
  await (await load("session")).DELETE(req("/api/session", { method: "DELETE" }));
  jar.set("tabbat_session", copy);
  assert.equal(await queueStatus(), 401);
});

test("edited, forged, expired and padded cookies are refused", async () => {
  await login();
  const good = jar.get("tabbat_session")!;
  const [p, sig] = good.split(".");
  const s = JSON.parse(Buffer.from(p, "base64url").toString());
  const pack = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const sign = (x: string, key: string) => createHmac("sha256", key).update(x).digest("base64url");
  const secret = T.db().keys.sessionSecret;
  const expired = pack({ ...s, exp: Date.now() - 1 });
  const unknown = pack({ ...s, sid: "s_made_up" });
  // A real session id, signed, but naming someone else's account.
  const other = pack({ ...s, uid: [...T.db().keys.users!].find((u) => u.id !== s.uid)!.id });
  for (const bad of [`${other}.${sign(other, secret)}`, `${pack({ ...s, role: "issuer" })}.${sig}`, `${p}.`, `.${sig}`, `${good}.x`, "x", `${p}.${sign(p, "guess")}`, `${expired}.${sign(expired, secret)}`, `${unknown}.${sign(unknown, secret)}`]) {
    jar.set("tabbat_session", bad);
    assert.equal(await queueStatus(), 401, bad.slice(-20));
  }
  jar.set("tabbat_session", good);
  assert.equal(await queueStatus(), 200);
});

test("unknown or odd usernames never sign in, and get the same answer as a wrong password", async () => {
  for (const [username, password] of [["constructor", PW], ["__proto__", PW], ["nobody", PW], ["tunde", "tabbat-demo"], ["tunde", ""], ["tunde", PW + " "], ["", PW]]) {
    const r = await login(username, password);
    assert.equal(r.status, 401, `${username} / ${password}`);
    assert.equal((await r.json()).error, "wrong username or password");
    H.resetLimits();
  }
  assert.equal(jar.size, 0);
  assert.equal((await login(" TUNDE ")).status, 200, "usernames ignore case and spaces");
});

test("wrong passcodes are stopped after 10, even with the right one next", async () => {
  // Spread over many minutes so only the wrong-passcode rule can be what stops it.
  for (let i = 0; i < 10; i++) H.recordSignInFailure(req("/api/session", { ip: "10.2.2.2" }));
  assert.equal((await login("tunde", PW, "10.2.2.2")).status, 429);
  assert.equal((await login("tunde", PW, "10.2.2.3")).status, 200, "another caller is not locked out");
  const now = Date.now();
  assert.doesNotThrow(() => H.checkSignInAllowed(req("/api/session", { ip: "10.2.2.2" }), now + 16 * 60_000), "opens again after 15 minutes");
});

test("many addresses together are also stopped", async () => {
  for (let i = 0; i < 200; i++) H.recordSignInFailure(req("/api/session", { ip: `10.3.${i}.1` }));
  assert.equal((await login("tunde", PW, "10.9.9.9")).status, 429);
});

test("no shared or default passcode: the old demo passcode and its settings open nothing", async () => {
  const info = await (await (await load("session")).GET(req("/api/session"))).json();
  assert.ok(!("demoPasscode" in info) && !("accounts" in info), "no passcode and no account list are given out");
  process.env.TABBAT_DEMO_PASSCODE = "a-long-private-passcode";
  try {
    for (const username of ["tunde", "reviewer-amina", "inec-hq"]) for (const password of ["tabbat-demo", "a-long-private-passcode"]) {
      H.resetLimits();
      assert.equal((await login(username, password)).status, 401, `${username} ${password}`);
    }
  } finally {
    delete process.env.TABBAT_DEMO_PASSCODE;
  }
  const src = readdirSync("src", { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(path.join("src", f), "utf8")).join("\n");
  assert.doesNotMatch(src, /tabbat-demo|TABBAT_DEMO_PASSCODE/);
});

test("turning an account off, or a new password, ends its sessions at once", async () => {
  await login("amina");
  assert.equal(await queueStatus(), 200);
  const amina = T.db().keys.users!.find((u) => u.username === "amina")!;
  await login("admin");
  const admin = jar.get("tabbat_session")!;
  const patch = (json: unknown) => load("staff/users/[id]").then((m) => m.PATCH(req(`/api/staff/users/${amina.id}`, { method: "PATCH", json }), ctx({ id: amina.id })));
  // Amina signs in again in another browser; the admin turns her off.
  jar.clear();
  await login("amina");
  const hers = jar.get("tabbat_session")!;
  jar.set("tabbat_session", admin);
  assert.equal((await patch({ disabled: true })).status, 200);
  jar.set("tabbat_session", hers);
  assert.equal(await queueStatus(), 401);
  assert.equal((await login("amina")).status, 401, "an account that is off cannot sign in");
  jar.set("tabbat_session", admin);
  assert.equal((await patch({ disabled: false })).status, 200);
  jar.clear();
  await login("amina");
  const again = jar.get("tabbat_session")!;
  jar.set("tabbat_session", admin);
  assert.equal((await patch({ password: "another-long-password-1" })).status, 200);
  jar.set("tabbat_session", again);
  assert.equal(await queueStatus(), 401, "a new password ends the old sessions");
  assert.equal((await login("amina")).status, 401, "the old password no longer works");
  assert.equal((await login("amina", "another-long-password-1")).status, 200);
  jar.set("tabbat_session", admin);
  await patch({ password: PW });
  assert.equal(findUser(amina.id)!.disabled, false);
});

// --- Rate limits ------------------------------------------------------------

test("a made-up X-Forwarded-For does not give a fresh limit", () => {
  // Behind one proxy the last address is the real one; the caller controls the rest.
  let stopped = 0;
  for (let i = 0; i < 40; i++) try { H.rateLimit(req("/api/x", { ip: `9.9.9.${i}, 10.5.5.5` }), 10); } catch { stopped++; }
  assert.equal(stopped, 30);
  // With no proxy set, the header is ignored and everyone shares a limit.
  process.env.TABBAT_TRUSTED_PROXY_HOPS = "0";
  try {
    H.resetLimits();
    stopped = 0;
    for (let i = 0; i < 40; i++) try { H.rateLimit(req("/api/x", { ip: `9.9.9.${i}`, headers: { "x-real-ip": `8.8.8.${i}` } }), 10); } catch { stopped++; }
    assert.equal(stopped, 30);
  } finally {
    process.env.TABBAT_TRUSTED_PROXY_HOPS = "1";
  }
});

test("addresses are read carefully", () => {
  const k = (ip: string) => H.clientKey(req("/api/x", { ip }));
  assert.equal(k("1.2.3.4:5678"), "1.2.3.4");
  assert.equal(k("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(k("2001:db8:0:1::1"), k("2001:db8:0:1:ffff::9"), "one IPv6 /64 is one caller");
  assert.notEqual(k("2001:db8:0:1::1"), k("2001:db8:0:2::1"));
  assert.equal(k("<script>"), "shared");
});

test("a generous route cannot refill a strict one, and filling the list clears nobody", () => {
  for (let i = 0; i < 10; i++) H.rateLimit(req("/api/session"), 10);
  for (let i = 0; i < 50; i++) H.rateLimit(req("/api/verify"), 60);
  assert.throws(() => H.rateLimit(req("/api/session"), 10), HttpError);
  for (let i = 0; i < 9_000; i++) H.takeToken(`filler-${i}`, 5);
  assert.throws(() => H.rateLimit(req("/api/session"), 10), HttpError);
  for (let i = 0; i < 3_000; i++) H.takeToken(`more-${i}`, 5);
  assert.ok(H.bucketCount() <= 10_000);
});

test("AI and voice have one limit for everybody", async () => {
  for (let i = 0; i < 120; i++) H.globalLimit("tts", 120);
  const r = await (await load("tts")).POST(req("/api/tts", { json: { text: "hi", voice: "x" }, ip: "10.7.7.7" }));
  assert.equal(r.status, 429);
});

// --- Request size and shape -------------------------------------------------

test("an oversized body is cut off even when its size is not declared", async () => {
  for (const p of ["verify", "x", "sms", "ussd", "telegram", "tts", "insights", "insights/stream", "insights/render", "session"]) {
    // Telegram is closed without its secret, so give it one: the body must still be cut off.
    const headers: Record<string, string> = p === "telegram" ? { "x-telegram-bot-api-secret-token": (process.env.TELEGRAM_WEBHOOK_SECRET = "size-test-secret") } : {};
    const r = await (await load(p)).POST(req(`/api/${p}`, { raw: stream(2_000_000), headers }));
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    if (p === "ussd") assert.match(await r.text(), /^END Tabbat is busy/);
    else assert.equal(r.status, 413, p);
  }
  assert.equal((await (await load("whatsapp")).POST(req("/api/whatsapp", { raw: stream(2_000_000) }))).status, 413);
  await login();
  assert.equal((await (await load("monitor/ingest")).POST(req("/api/monitor/ingest", { raw: stream(14_000_000) }))).status, 413);
});

test("odd JSON gets a plain 400 and no internal detail", async () => {
  for (const raw of ["null", "[]", "5", "{", ""]) {
    for (const p of ["verify", "x", "sms", "session", "insights", "insights/render"]) {
      const r = await (await load(p)).POST(req(`/api/${p}`, { raw }));
      assert.ok([400, 401].includes(r.status), `${p} ${raw}`);
      assert.doesNotMatch(await r.text(), /Cannot read|undefined|\/Users|\bat /);
    }
  }
  const r = await (await load("insights/render")).POST(req("/api/insights/render", { json: { plans: [null, 1, { dataset: "checks", groupBy: "x" }] } }));
  assert.equal(r.status, 200);
});

test("file and library errors are hidden; our own words are kept", () => {
  assert.equal(H.safeError(new TypeError("x is not a function")).message, "request failed");
  assert.equal(H.safeError(Object.assign(new Error("ENOENT /secret/path"), { code: "ENOENT" })).message, "request failed");
  assert.equal(H.safeError(new Error("post not found")).message, "post not found");
  assert.equal(H.safeError(new HttpError(403, "no")).status, 403);
});

// --- Other websites ---------------------------------------------------------

test("other websites cannot send changes", () => {
  const post = (headers: Record<string, string>) => () => H.checkOrigin(req("/api/x", { json: {}, headers }));
  assert.throws(post({ "sec-fetch-site": "cross-site" }));
  assert.throws(post({ "sec-fetch-site": "same-site" }));
  assert.throws(post({ origin: "https://evil.example" }));
  assert.throws(post({ origin: "null" }));
  assert.throws(post({ origin: "http://localhost.evil.example" }));
  assert.doesNotThrow(post({ origin: "http://localhost", "sec-fetch-site": "same-origin" }));
  assert.doesNotThrow(post({}), "servers send no origin");
  assert.doesNotThrow(() => H.checkOrigin(req("/api/x", { headers: { origin: "https://evil.example" } })), "reading is allowed");
});

test("every changing route is guarded against other websites, or needs a shared secret", () => {
  const SECRET_ONLY = ["telegram", "whatsapp", "x/live/poll"];
  const files = readdirSync(API, { recursive: true }).map(String).filter((f) => f.endsWith("route.ts"));
  assert.ok(files.length >= 40);
  let changing = 0;
  for (const f of files) {
    const s = readFileSync(path.join(API, f), "utf8");
    for (const m of s.matchAll(/export (?:const|async function) (POST|PUT|PATCH|DELETE)\b([^\n]*)/g)) {
      changing++;
      const name = path.dirname(f);
      if (!SECRET_ONLY.includes(name)) assert.ok(/= route\(/.test(m[2]) || s.includes("checkOrigin(req)"), `${m[1]} ${name}`);
      if (/= route\(async \(\)/.test(m[2])) assert.fail(`${m[1]} ${name} must receive the request so its origin is checked`);
    }
  }
  assert.ok(changing >= 25, String(changing));
});

// --- Who may call what --------------------------------------------------------

/** Route, method, the roles that may call it (any one of them), params. */
const STAFF: [string, string, string, Record<string, string>?][] = [
  ["audit", "GET", "reviewer|admin"], ["queue", "GET", "reviewer"],
  ["account/two-step", "GET", "reviewer|approver|issuer|admin"], ["account/two-step", "POST", "reviewer|approver|issuer|admin"], ["staff/users", "GET", "admin"], ["staff/users", "POST", "admin"], ["staff/users/[id]", "PATCH", "admin", { id: "u_1" }],
  ["queue/[id]/approve", "POST", "approver", { id: "q_1" }], ["queue/[id]/dismiss", "POST", "reviewer", { id: "q_1" }], ["queue/[id]/draft", "POST", "reviewer", { id: "q_1" }],
  ["issuer/messages", "GET", "issuer"], ["issuer/sign", "POST", "issuer"], ["issuer/revoke", "POST", "issuer"], ["issuer/rotate", "POST", "issuer"], ["issuer/pending", "GET", "issuer"], ["issuer/pending", "POST", "issuer"],
  ["monitor", "GET", "reviewer"], ["monitor/alerts", "GET", "reviewer"], ["monitor/alerts", "POST", "reviewer"], ["monitor/ingest", "POST", "reviewer"], ["monitor/run", "POST", "reviewer"],
  ["monitor/stream", "GET", "reviewer"], ["monitor/image/[file]", "GET", "reviewer", { file: "x" }],
  ["monitor/rumours/[id]", "GET", "reviewer", { id: "r" }], ["monitor/rumours/[id]", "POST", "reviewer", { id: "r" }],
  ["monitor/rumours/[id]/drafts", "POST", "reviewer", { id: "r" }], ["monitor/rumours/[id]/drafts/[draftId]", "PATCH", "reviewer", { id: "r", draftId: "d" }], ["monitor/rumours/[id]/drafts/[draftId]", "POST", "approver", { id: "r", draftId: "d" }],
  ["monitor/watchlists", "POST", "reviewer"], ["monitor/watchlists/[id]", "PUT", "reviewer", { id: "w" }], ["monitor/watchlists/[id]", "DELETE", "reviewer", { id: "w" }],
];
const PUBLIC = ["staff/setup", "channels", "health", "insights", "insights/render", "insights/stream", "issuers", "monitor/sample/[kind]/[file]", "onboard", "phone", "registry", "session", "sms", "telegram", "ticket/[code]", "transparency", "trends", "tts", "tts/voices", "ussd", "verify", "whatsapp", "x", "x/[id]/check"];
const SECRET = ["monitor/worker", "x/live/poll"];

async function callStaff([p, method, , params]: (typeof STAFF)[number]) {
  return (await load(p))[method](req(`/api/${p}`, { method, ...(method === "GET" ? {} : { json: {} }) }), ctx(params ?? {}));
}

test("every route is on the staff, secret or public list", () => {
  const all = readdirSync(API, { recursive: true }).map(String).filter((f) => f.endsWith("route.ts")).map((f) => path.dirname(f));
  const known = new Set([...STAFF.map((s) => s[0]), ...PUBLIC, ...SECRET]);
  assert.deepEqual(all.filter((x) => !known.has(x)), []);
});

test("staff routes refuse strangers, and people without the role", async () => {
  for (const s of STAFF) assert.equal((await callStaff(s)).status, 401, `${s[1]} ${s[0]} as a stranger`);
  for (const [username, roles] of Object.entries(PEOPLE)) {
    H.resetLimits();
    assert.equal((await login(username)).status, 200);
    const refused = STAFF.filter((x) => !x[2].split("|").some((r) => (roles as readonly string[]).includes(r)));
    assert.ok(refused.length > 0);
    for (const s of refused) assert.equal((await callStaff(s)).status, 403, `${s[1]} ${s[0]} as ${username}`);
    jar.clear();
  }
});

test("only an approver can publish, and the approval names the person", async () => {
  const q = await T.verify("INEC will move every polling unit in Ekiti to the river bank on voting day, share this", { channel: "web" });
  const item = T.queue("open").find((x) => x.ticket === q.ticket)!;
  const { POST } = await load("queue/[id]/approve");
  const go = () => POST(req("/api/queue/x/approve", { json: { claim: "Polling units are moving to the river bank.", rating: "false", summary: { en: "No polling unit is moving." } } }), ctx({ id: item.id }));
  await login("amina");
  assert.equal((await go()).status, 403, "a fact-checker without the approver role");
  assert.equal(T.queue("open").some((x) => x.id === item.id), true, "still waiting for a person to approve");
  jar.clear();
  await login("approver");
  const r = await go();
  assert.equal(r.status, 200);
  const who = T.db().keys.users!.find((u) => u.username === "approver")!;
  assert.equal((await r.json()).reviewerId, who.id);
  const entry = T.auditLog(50).find((a) => a.action === "verdict.publish" && a.ref === item.ticket)!;
  assert.equal(entry.actor, who.id, "the audit log records the person");
  assert.ok(Date.now() - Date.parse(entry.at) < 60_000, "and when");
  await login("admin");
  const shown = await (await (await load("audit")).GET(req("/api/audit"))).json();
  assert.equal(shown.find((a: { ref?: string; action: string }) => a.ref === item.ticket && a.action === "verdict.publish").actorName, "approver (test)");
});

test("an issuer signs for their own issuer only, and the log names the person", async () => {
  const me = T.db().keys.users!.find((u) => u.username === "issuer1")!;
  await login("issuer1");
  const r = await (await load("issuer/sign")).POST(req("/api/issuer/sign", { json: { title: "Test notice", text: "Collection of voter cards continues at ward offices until Friday.", lang: "en", validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 864e5).toISOString() } }));
  assert.equal(r.status, 200);
  const m = await r.json();
  assert.equal(m.issuer.id, me.issuerId);
  assert.equal(T.auditLog(5).find((a) => a.action === "message.sign" && a.ref === m.checkCode)!.actor, me.id);
});

test("an issuer cannot withdraw another issuer's notice", async () => {
  const [a, b] = T.issuersPublic();
  const mine = T.issuerMessages(b.id)[0] ?? T.issuerMessages(a.id)[0];
  const other = mine.issuer.id === a.id ? b : a;
  await login(other.id === T.issuersPublic()[0].id ? "issuer0" : "issuer1");
  const r = await (await load("issuer/revoke")).POST(req("/api/issuer/revoke", { json: { messageId: mine.messageId, reason: "x" } }));
  assert.equal(r.status, 400);
  assert.ok(T.issuerMessages(mine.issuer.id).some((m) => m.messageId === mine.messageId && m.status === mine.status));
});

test("published fields are text with a limit, and odd types are refused", async () => {
  const q = await T.verify("INEC will close every polling unit in Gombe before sunrise on voting day, share this", { channel: "web" });
  const item = T.queue("open").find((x) => x.ticket === q.ticket)!;
  await login();
  const { POST } = await load("queue/[id]/approve");
  const go = (json: unknown) => POST(req("/api/queue/x/approve", { json }), ctx({ id: item.id }));
  assert.equal((await go({ claim: { a: 1 }, rating: "false", summary: { en: "x" } })).status, 400);
  assert.equal((await go({ claim: "c", rating: "constructor", summary: { en: "x" } })).status, 400);
  const r = await (await go({ claim: "c".repeat(5000), rating: "misleading", summary: { en: "s".repeat(9000), zz: "junk" }, sourceName: "n".repeat(900) })).json();
  assert.ok(r.claim.length <= 300 && r.summary.en.length <= 2000 && r.source.name.length <= 120 && !("zz" in r.summary));
});

// --- Webhooks -----------------------------------------------------------------

test("WhatsApp: only correctly signed messages, only once, never old ones", async () => {
  const sign = (b: string) => `sha256=${createHmac("sha256", "test-app-secret").update(b).digest("hex")}`;
  const body = "{}";
  assert.ok(validSignature(body, sign(body)));
  for (const bad of [null, "", "sha256=", sign("x"), sign(body).toUpperCase(), sign(body).slice(7)]) assert.equal(validSignature(body, bad), false);
  const r = await (await load("whatsapp")).POST(req("/api/whatsapp", { raw: body, headers: { "x-hub-signature-256": sign("other") } }));
  assert.equal(r.status, 401);
  let sent = 0;
  const send = async () => void sent++;
  const msg = (id: string, timestamp?: string) => ({ entry: [{ changes: [{ value: { messages: [{ id, from: "2348000000001", type: "text", timestamp, text: { body: "hi" } }] } }] }] });
  const now = Math.floor(Date.now() / 1000);
  assert.equal(await handlePayload(msg("s1", String(now)), send), 1);
  assert.equal(await handlePayload(msg("s1", String(now)), send), 0, "repeat");
  assert.equal(await handlePayload(msg("s2", String(now - 25 * 3600)), send), 0, "over a day old");
  assert.equal(await handlePayload(msg("s3", "soon"), send), 0);
  for (let i = 0; i < 40; i++) await handlePayload(msg(`f${i}`, String(now)), send);
  assert.ok(sent <= 21, `one sender is limited (${sent})`);
});

test("WhatsApp: the handshake echoes only plain codes, and errors never hold a phone number", async () => {
  process.env.WHATSAPP_VERIFY_TOKEN = "vt";
  const ask = (c: string) => verifySubscription(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "vt", "hub.challenge": c }));
  assert.equal(ask("12345"), "12345");
  assert.equal(ask("<script>alert(1)</script>"), null);
  Object.assign(process.env, { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" });
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response('{"error":"to 2348012345678 failed"}', { status: 400 });
  try {
    await assert.rejects(sendText("2348012345678", "x", ""), (e: Error) => !/\d{6}/.test(e.message));
  } finally {
    globalThis.fetch = real;
    for (const k of ["WHATSAPP_VERIFY_TOKEN", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];
  }
});

test("Telegram: closed in production without a secret, checks it, ignores repeats, limits one chat", async () => {
  const { POST } = await load("telegram");
  const go = (id: number, headers = {}, chat = 5) => POST(req("/api/telegram", { json: { update_id: id, message: { chat: { id: chat }, text: "/start" } }, headers }));
  const env = process.env as Record<string, string | undefined>;
  const was = env.NODE_ENV;
  env.NODE_ENV = "production";
  assert.equal((await go(1)).status, 503);
  env.TABBAT_ALLOW_UNSIGNED_CALLBACKS = "true";
  assert.equal((await go(1)).status, 503, "the local-test flag never opens it in production");
  if (was === undefined) delete env.NODE_ENV; else env.NODE_ENV = was;
  assert.equal((await (await go(4, {}, 6)).json()).method, "sendMessage", "local test flag, not production");
  delete env.TABBAT_ALLOW_UNSIGNED_CALLBACKS;
  assert.equal((await go(5)).status, 503, "no secret and no flag: closed, even on a local copy");
  process.env.TELEGRAM_WEBHOOK_SECRET = "a-telegram-secret";
  try {
    assert.equal((await go(2)).status, 403);
    const ok = { "x-telegram-bot-api-secret-token": "a-telegram-secret" };
    assert.equal((await (await go(3, ok)).json()).method, "sendMessage");
    assert.deepEqual(await (await go(3, ok)).json(), {});
    let answered = 0;
    for (let i = 100; i < 140; i++) if ((await (await go(i, ok, 77)).json()).method) answered++;
    assert.equal(answered, 20);
  } finally {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
  }
});

test("SMS and USSD callbacks: only signed, fresh, once", async () => {
  const sms = (json: unknown, extra: { headers?: Record<string, string>; unsigned?: boolean } = {}) => load("sms").then((m) => m.POST(req("/api/sms", { json, ...extra })));
  const ussd = (json: unknown, extra: { headers?: Record<string, string>; unsigned?: boolean } = {}) => load("ussd").then((m) => m.POST(req("/api/ussd", { json, ...extra })));
  assert.equal((await sms({ text: "help" })).status, 200, "signed");
  assert.equal((await sms({ text: "help" }, { unsigned: true })).status, 401, "unsigned");
  const u = await ussd({ text: "" }, { unsigned: true });
  assert.equal(u.status, 401);
  assert.match(await u.text(), /^END /);
  assert.match(await (await ussd({ text: "" })).text(), /^CON/);
  // Signed with another secret, or for another body.
  const body = JSON.stringify({ text: "help" });
  assert.equal((await sms({ text: "help" }, { headers: signCallback("another-secret-0123456789", body) })).status, 401);
  assert.equal((await sms({ text: "help" }, { headers: signCallback(process.env.TABBAT_CALLBACK_SECRET!, JSON.stringify({ text: "menu" })) })).status, 401);
  // Too old, from the future, or a copy.
  assert.equal((await sms({ text: "help" }, { headers: signCallback(process.env.TABBAT_CALLBACK_SECRET!, body, Date.now() - 6 * 60_000) })).status, 401);
  assert.equal((await sms({ text: "help" }, { headers: signCallback(process.env.TABBAT_CALLBACK_SECRET!, body, Date.now() + 6 * 60_000) })).status, 401);
  const once = signCallback(process.env.TABBAT_CALLBACK_SECRET!, body);
  assert.equal((await sms({ text: "help" }, { headers: once })).status, 200);
  assert.equal((await sms({ text: "help" }, { headers: once })).status, 409, "the same call sent again");
  // A form post (how Africa's Talking calls) is signed over its raw body too.
  const form = new URLSearchParams({ from: "+2348012345678", text: "help" }).toString();
  assert.equal((await (await load("sms")).POST(req("/api/sms", { raw: form, headers: { "content-type": "application/x-www-form-urlencoded" } }))).status, 200);
  assert.equal((await (await load("sms")).POST(req("/api/sms", { raw: form, unsigned: true, headers: { "content-type": "application/x-www-form-urlencoded" } }))).status, 401);
});

test("SMS and USSD callbacks: junk from the gateway's address does not use up the gateway's limit", async () => {
  const gw = "10.9.9.9";
  const sms = await load("sms"), ussd = await load("ussd");
  const smsStatus = async (extra: { unsigned?: boolean; headers?: Record<string, string> } = {}) => (await sms.POST(req("/api/sms", { json: { text: "help" }, ip: gw, ...extra }))).status;
  // Unsigned junk, and calls with a bad signature, share a small limit per address.
  const junk = [];
  for (let i = 0; i < 20; i++) junk.push(await smsStatus({ unsigned: true }));
  for (let i = 0; i < 20; i++) junk.push(await smsStatus({ headers: signCallback("another-secret-0123456789", "{}") }));
  assert.deepEqual([...new Set(junk.slice(0, 30))], [401]);
  assert.deepEqual([...new Set(junk.slice(30))], [429]);
  // Signed calls from the same address still go through, more than the small limit.
  for (let i = 0; i < 80; i++) assert.equal(await smsStatus(), 200, `signed call ${i}`);
  for (let i = 0; i < 70; i++) await ussd.POST(req("/api/ussd", { json: { text: "" }, ip: gw, unsigned: true }));
  assert.equal(await (await ussd.POST(req("/api/ussd", { json: { text: "" }, ip: gw, unsigned: true }))).text(), "END Tabbat is busy, please try again.");
  for (let i = 0; i < 100; i++) assert.match(await (await ussd.POST(req("/api/ussd", { json: { text: "" }, ip: gw }))).text(), /^CON/, `signed USSD call ${i}`);
  // Signed calls have a limit too, shared by everyone.
  H.resetLimits();
  // The limit refills at 600 a minute (10 a second), so a slow machine earns a few
  // more calls while the test runs. Count those, and still require the stop.
  const start = Date.now();
  const many: number[] = [];
  for (let i = 0; i < 700 && many.at(-1) !== 429; i++) many.push(await smsStatus());
  const refilled = Math.ceil(((Date.now() - start) / 60_000) * 600);
  assert.deepEqual([...new Set(many.slice(0, 600))], [200], "the first 600 signed calls go through");
  assert.equal(many.at(-1), 429, "then the shared limit stops them");
  assert.ok(many.length <= 601 + refilled, `stopped after ${many.length} calls; refill allows ${refilled} more`);
});

test("SMS and USSD callbacks without a secret still answer 503", async () => {
  const env = process.env as Record<string, string | undefined>;
  const key = env.TABBAT_CALLBACK_SECRET;
  try {
    delete env.TABBAT_CALLBACK_SECRET;
    assert.equal((await (await load("sms")).POST(req("/api/sms", { json: { text: "help" }, unsigned: true }))).status, 503);
    const u = await (await load("ussd")).POST(req("/api/ussd", { json: { text: "" }, unsigned: true }));
    assert.equal(u.status, 503);
    assert.match(await u.text(), /^END callbacks are not set up/);
  } finally {
    env.TABBAT_CALLBACK_SECRET = key;
  }
});

test("SMS callbacks: no secret means closed; the local-test flag never works in production", async () => {
  const env = process.env as Record<string, string | undefined>;
  const key = env.TABBAT_CALLBACK_SECRET;
  const call = (r: Request) => () => checkCallback(r, "{}");
  const unsigned = new Request("http://localhost/api/sms", { method: "POST" });
  try {
    delete env.TABBAT_CALLBACK_SECRET;
    assert.throws(call(unsigned), (e: HttpError) => e.status === 503);
    env.TABBAT_CALLBACK_SECRET = "short";
    assert.throws(call(unsigned), (e: HttpError) => e.status === 503, "a short secret counts as none");
    env.TABBAT_ALLOW_UNSIGNED_CALLBACKS = "true";
    assert.doesNotThrow(call(unsigned), "local test flag");
    const was = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      assert.throws(call(unsigned), HttpError, "flag ignored in production");
    } finally {
      if (was === undefined) delete env.NODE_ENV; else env.NODE_ENV = was;
    }
  } finally {
    env.TABBAT_CALLBACK_SECRET = key;
    delete env.TABBAT_ALLOW_UNSIGNED_CALLBACKS;
  }
});

test("X poller and browser collector need a secret of 16 or more characters", async () => {
  const poll = (s?: string) => load("x/live/poll").then((m) => m.POST(req("/api/x/live/poll", { method: "POST", headers: s ? { authorization: `Bearer ${s}` } : {} })));
  assert.equal((await poll()).status, 403);
  process.env.X_POLL_SECRET = "short";
  assert.equal((await poll("short")).status, 403);
  delete process.env.X_POLL_SECRET;
  process.env.MONITOR_WORKER_SECRET = "0123456789abcdef";
  assert.equal(workerAuthorized(req("/api/monitor/worker", { headers: { authorization: "Bearer 0123456789abcdeX" } })), false);
  assert.equal(workerAuthorized(req("/api/monitor/worker", { headers: { authorization: "Bearer 0123456789abcdef" } })), true);
  delete process.env.MONITOR_WORKER_SECRET;
});

// --- Files, pictures, HTML --------------------------------------------------

test("picture routes refuse paths outside their folder and made-up names", async () => {
  await login();
  const img = await load("monitor/image/[file]");
  for (const file of ["../keys.json", "..%2fkeys.json", "/etc/passwd", "keys.json", `${"a".repeat(24)}.svg`, `${"a".repeat(24)}.png/../../keys.json`]) assert.equal((await img.GET(req("/i"), ctx({ file }))).status, 404);
  const sample = await load("monitor/sample/[kind]/[file]");
  const get = (kind: string, file: string) => sample.GET(req("/s"), ctx({ kind, file }));
  for (const [k, f] of [["post", "constructor.svg"], ["post", "__proto__.svg"], ["post", "random123.svg"], ["post", "<script>.svg"], ["avatar", "notice.svg"], ["post", "notice"]]) assert.equal((await get(k, f)).status, 404, f);
  const ok = await get("post", "notice.svg");
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-security-policy")!, /default-src 'none'/);
});

test("HTML in a message comes back as JSON only, and no page inserts raw HTML", async () => {
  const r = await (await load("verify")).POST(req("/api/verify", { json: { text: "<img src=x onerror=alert(1)> INEC says voting in Yobe is by email this year" } }));
  assert.match(r.headers.get("content-type")!, /application\/json/);
  const pages = ["src/app", "src/components"].flatMap((d) => readdirSync(d, { recursive: true }).map((f) => path.join(d, String(f)))).filter((f) => f.endsWith(".tsx"));
  const raw = pages.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(readFileSync(f, "utf8")));
  assert.deepEqual(raw, ["src/app/layout.tsx"], "only the fixed display-preference script");
  assert.match(readFileSync("src/app/layout.tsx", "utf8"), /const prefs = `(?:(?!\$\{)[^`])*`;/, "which holds no inserted value");
});

// --- Keys and stored data ---------------------------------------------------

test("saved files are private to the server's user and the state holds no private key", () => {
  T.db().save();
  const files = readdirSync(DATA).filter((f) => /^(state|keys)\.db(-wal|-shm)?$/.test(f));
  assert.ok(files.includes("state.db") && files.includes("keys.db"), files.join());
  for (const f of files) assert.equal(statSync(path.join(DATA, f)).mode & 0o077, 0, f);
  assert.match(savedState(), /registry/, "the test reads the right file");
  assert.doesNotMatch(savedState(), /PRIVATE KEY|sessionSecret/);
  assert.match(readFileSync(path.join(DATA, "keys.db")).toString("latin1") + (existsSync(path.join(DATA, "keys.db-wal")) ? readFileSync(path.join(DATA, "keys.db-wal")).toString("latin1") : ""), /PRIVATE KEY/, "the keys are in keys.db");
});

test("public answers hold no key, secret, cookie or someone else's message", async () => {
  const q = await T.verify("INEC go use WhatsApp group take count vote for Zamfara this time, tell everybody", { channel: "web" });
  const t = await (await load("ticket/[code]")).GET(req("/api/ticket/x"), ctx({ code: q.ticket! }));
  const tj = await t.json();
  assert.equal(tj.found, true);
  assert.ok(!("text" in tj));
  const secret = T.db().keys.sessionSecret;
  for (const p of ["registry", "issuers", "channels", "session", "transparency", "trends", "x", "insights", "x/live/poll"]) {
    const s = await (await (await load(p)).GET(req(`/api/${p}`))).text();
    assert.ok(!s.includes("PRIVATE KEY") && !s.includes(secret) && !s.includes("lastError"), p);
  }
});

test("storage is capped, and strangers cannot push staff actions out of the log", () => {
  const d = loadDb(() => { throw new Error("already loaded"); });
  const s = structuredClone(d.state);
  const base = s.queue[0];
  const at = (n: number) => new Date(Date.now() - n * 1000).toISOString();
  s.queue = Array.from({ length: MAX_QUEUE + 300 }, (_, i) => ({ ...base, id: `q${i}`, status: i < 100 ? ("dismissed" as const) : ("open" as const), score: i === 500 ? 0.99 : 0.1, lastSeenAt: at(MAX_QUEUE + 300 - i) }));
  const newest = s.queue.at(-1)!.id;
  s.xPosts = [...s.xPosts, ...Array.from({ length: MAX_POSTS + 50 }, (_, i) => ({ ...s.xPosts[0], id: `x_ab${i}` }))];
  s.audit = [{ at: at(9e5), actor: "reviewer-amina", action: "verdict.publish" }, ...Array.from({ length: MAX_AUDIT + 900 }, () => ({ at: at(1), actor: "bot", action: "x.post" }))];
  assert.equal(tidy(s), true);
  assert.equal(s.queue.length, MAX_QUEUE);
  assert.ok(s.queue.some((q) => q.id === newest) && s.queue.some((q) => q.id === "q500") && !s.queue.some((q) => q.status === "dismissed"));
  assert.equal(s.xPosts.length, MAX_POSTS);
  assert.ok(s.xPosts.some((p) => p.id === "x_1"));
  assert.ok(s.audit.some((a) => a.action === "verdict.publish") && s.audit.filter((a) => a.actor === "bot").length === MAX_BOT_AUDIT);
});

test("old messages are deleted on save, not only when staff look", () => {
  const d = T.db();
  const s = structuredClone(d.state);
  const base = s.queue[0];
  s.queue = [{ ...base, id: "old", lastSeenAt: new Date(Date.now() - 31 * 86_400_000).toISOString() }, { ...base, id: "new", lastSeenAt: new Date().toISOString() }];
  tidy(s);
  assert.deepEqual(s.queue.map((q) => q.id), ["new"]);
  for (const [v, n] of [["", 30], ["abc", 30], ["-5", 30], ["7", 7]] as const) {
    process.env.TABBAT_RETENTION_DAYS = v;
    assert.equal(retentionDays(), n);
  }
  delete process.env.TABBAT_RETENTION_DAYS;
});

// --- Public demo -------------------------------------------------------------

test("public demo is off by default here, on in the container, and a typo fails safe", () => {
  assert.equal(publicDemo(), false);
  for (const v of ["true", "TRUE", "1", "yes", "ture"]) { process.env.TABBAT_PUBLIC_DEMO = v; assert.equal(publicDemo(), true, v); }
  for (const v of ["false", "0", "no", "off", ""]) { process.env.TABBAT_PUBLIC_DEMO = v; assert.equal(publicDemo(), false, v); }
  delete process.env.TABBAT_PUBLIC_DEMO;
  assert.match(readFileSync("Dockerfile", "utf8"), /TABBAT_PUBLIC_DEMO=true/);
  assert.match(readFileSync("docker-compose.yml", "utf8"), /TABBAT_PUBLIC_DEMO:-true/);
});

test("public demo: no sign-in, old cookies die, no staff route opens", async () => {
  await login();
  await inDemo(async () => {
    assert.equal(await queueStatus(), 403, "cookie from before");
    const info = await (await (await load("session")).GET(req("/api/session"))).json();
    assert.deepEqual([info.session, info.noAccounts, info.publicDemo], [null, false, true]);
    for (const pass of ["tabbat-demo", ""]) assert.equal((await login("tunde", pass)).status, 403);
    assert.equal((await login("issuer0", PW)).status, 403, "not even the right password");
    for (const s of STAFF) assert.ok([401, 403].includes((await callStaff(s)).status), `${s[1]} ${s[0]}`);
    process.env.MONITOR_WORKER_SECRET = "0123456789abcdef";
    assert.equal(workerAuthorized(req("/w", { headers: { authorization: "Bearer 0123456789abcdef" } })), false);
    delete process.env.MONITOR_WORKER_SECRET;
  });
});

test("public demo: nothing can be published", async () => {
  const before = JSON.stringify([T.db().state.registry.length, T.db().state.xPosts.length, T.db().state.factChecks.length]);
  await inDemo(async () => {
    assert.equal((await (await load("x")).POST(req("/api/x", { json: { text: "hello @TabbatCheck" } }))).status, 403);
    assert.equal((await (await load("x/[id]/check")).POST(req("/api/x/x_1/check", { method: "POST" }), ctx({ id: "x_1" }))).status, 403);
    assert.equal((await (await load("x")).GET(req("/api/x"))).status, 200);
  });
  assert.equal(JSON.stringify([T.db().state.registry.length, T.db().state.xPosts.length, T.db().state.factChecks.length]), before);
});

test("public demo: AI and voice are never called, even when fully set up", async () => {
  const keys = { ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "k", TABBAT_LLM_URL: "http://127.0.0.1:9/v1", TABBAT_TTS_URL: "http://127.0.0.1:9/v1", TABBAT_EMBEDDINGS_URL: "http://127.0.0.1:9", X_LIVE_ENABLED: "true" };
  Object.assign(process.env, keys);
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("network blocked"); };
  try {
    await inDemo(async () => {
      dropPaidServices();
      assert.equal(llmConfig().ready, false);
      assert.deepEqual((await listVoices()).available, false);
      assert.equal((await (await load("tts")).POST(req("/api/tts", { json: { text: "hi", voice: "af_heart" } }))).status, 503);
      assert.equal((await (await load("insights")).POST(req("/api/insights", { json: { question: "What did voters get told?" } }))).status, 200);
      const s = await (await load("insights/stream")).POST(req("/api/insights/stream", { json: { question: "Open claims by risk" } }));
      assert.match(await s.text(), /"engine":"rules"/);
      assert.equal((await load("x/live/poll").then((m) => m.POST(req("/p", { method: "POST" })))).status, 403);
      assert.equal((await (await load("health")).GET(req("/api/health"))).status, 200);
      for (const k of Object.keys(keys)) assert.equal(process.env[k], undefined, k);
    });
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = real;
    for (const k of Object.keys(keys)) delete process.env[k];
  }
});

test("public demo: voters can still check messages, look up tickets and read the registry", async () => {
  await inDemo(async () => {
    const notice = [...T.index().messages.values()][0];
    const { POST } = await load("verify");
    const v = await (await POST(req("/api/verify", { json: { text: notice.text } }))).json();
    assert.ok(["verified", "outdated"].includes(v.outcome));
    const u = await (await POST(req("/api/verify", { json: { text: "INEC will move all Ekiti polling units to Ondo on the eve of voting, please share widely" } }))).json();
    assert.equal(u.outcome, "unverified");
    assert.equal((await (await (await load("ticket/[code]")).GET(req("/t"), ctx({ code: u.ticket }))).json()).found, true);
    assert.equal((await (await load("registry")).GET(req("/api/registry"))).status, 200);
    assert.ok((await (await (await load("sms")).POST(req("/api/sms", { json: { text: notice.checkCode } }))).json()).reply.length > 10);
    assert.match(await (await (await load("ussd")).POST(req("/api/ussd", { json: { text: "" } }))).text(), /^CON/);
    const form = new URLSearchParams({ from: "+2348012345678", text: notice.checkCode }).toString();
    assert.ok((await (await (await load("sms")).POST(req("/api/sms", { raw: form, headers: { "content-type": "application/x-www-form-urlencoded" } }))).json()).reply.length > 10);
    // The basic-phone simulator on the website needs no gateway signature.
    assert.ok((await (await (await load("phone")).POST(req("/api/phone", { json: { channel: "sms", text: notice.checkCode } }))).json()).reply.length > 10);
    assert.match((await (await (await load("phone")).POST(req("/api/phone", { json: { channel: "ussd", text: "" } }))).json()).reply, /^CON/);
  });
  T.db().save();
  assert.doesNotMatch(savedState(), /2348012345678/);
});

// --- Build and deploy settings -------------------------------------------------

test("page rules, build and container settings", async () => {
  const cfg = (await import(path.join(process.cwd(), "next.config.mjs"))).default;
  const rules = (await cfg.headers()).flatMap((r: { headers: { key: string; value: string }[] }) => r.headers) as { key: string; value: string }[];
  const csp = rules.find((h) => h.key === "Content-Security-Policy")!.value;
  for (const part of ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"]) assert.ok(csp.includes(part), part);
  assert.doesNotMatch(csp, /https?:|\*/);
  assert.equal(rules.find((h) => h.key === "X-Content-Type-Options")!.value, "nosniff");
  assert.ok(cfg.outputFileTracingExcludes["/**"].includes("./data/**"), "private keys stay out of the build");
  const ignored = readFileSync(".dockerignore", "utf8").split("\n");
  assert.ok(ignored.includes("data") && ignored.includes(".env*"));
  assert.match(readFileSync("Dockerfile", "utf8"), /^USER tabbat$/m);
});

// --- Public demo: staff pages, channels and limits ------------------------------

test("public demo: staff pages send everyone to /staff-closed, signed in or not", async () => {
  const { STAFF_PAGES } = await import("../src/lib/staff-page");
  (globalThis as { React?: unknown }).React ??= (await import("react")).default; // the pages use JSX without importing React
  const pages = await Promise.all(STAFF_PAGES.map(async (p) => [p, (await import(path.join(process.cwd(), "src/app", p, "page.tsx"))).default as () => unknown] as const));
  const where = (fn: () => unknown): string | null => {
    try {
      fn();
      return null;
    } catch (e) {
      return String((e as { digest?: string }).digest ?? e);
    }
  };
  await login();
  for (const [p, Page] of pages) assert.equal(where(Page), null, `${p} opens outside the demo`);
  await inDemo(async () => {
    for (const [p, Page] of pages) assert.match(where(Page) ?? "", /NEXT_REDIRECT.*\/staff-closed/, p);
  });
  for (const p of STAFF_PAGES) assert.match(readFileSync(path.join("src/app", p, "page.tsx"), "utf8"), /force-dynamic/, `${p} is decided when it is opened, not at build time`);
});

test("public demo: WhatsApp and Telegram take nothing in and send nothing out", async () => {
  Object.assign(process.env, { WHATSAPP_TOKEN: "t", X_API_KEY: "k", X_ACCESS_TOKEN: "t", TELEGRAM_WEBHOOK_SECRET: "a-telegram-secret-123" });
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("network blocked"); };
  try {
    await inDemo(async () => {
      const wa = await load("whatsapp");
      assert.equal((await wa.POST(req("/api/whatsapp", { json: { entry: [] } }))).status, 403);
      assert.equal((await wa.GET(req("/api/whatsapp?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1"))).status, 403);
      const tg = { message: { chat: { id: 1 }, text: "hello" }, update_id: 99 };
      assert.equal((await (await load("telegram")).POST(req("/api/telegram", { json: tg, headers: { "x-telegram-bot-api-secret-token": "a-telegram-secret-123" } }))).status, 403);
      dropPaidServices();
      for (const k of ["WHATSAPP_TOKEN", "X_API_KEY", "X_ACCESS_TOKEN"]) assert.equal(process.env[k], undefined, k);
    });
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = real;
    for (const k of ["WHATSAPP_TOKEN", "X_API_KEY", "X_ACCESS_TOKEN", "TELEGRAM_WEBHOOK_SECRET"]) delete process.env[k];
  }
});

test("every public read has a per-visitor limit, and one visitor's limit does not block another", async () => {
  const cases: [string, string, number, unknown?][] = [
    ["issuers", "/api/issuers", 120],
    ["channels", "/api/channels", 60],
    ["tts/voices", "/api/tts/voices", 60],
    ["health", "/api/health", 120],
    ["monitor/sample/[kind]/[file]", "/api/monitor/sample/post/notice.svg", 120, ctx({ kind: "post", file: "notice.svg" })],
  ];
  for (const [p, url, n, c] of cases) {
    H.resetLimits();
    const { GET } = await load(p);
    for (let i = 0; i < n; i++) assert.notEqual((await GET(req(url, { ip: "10.7.7.7" }), c)).status, 429, `${p} ${i}`);
    // Slow handlers earn back a token or two while the loop runs, so allow a few more tries.
    let limited = false;
    for (let i = 0; i < 10 && !limited; i++) limited = (await GET(req(url, { ip: "10.7.7.7" }), c)).status === 429;
    assert.ok(limited, `${p} over the limit`);
    assert.notEqual((await GET(req(url, { ip: "10.8.8.8" }), c)).status, 429, `${p} another visitor`);
  }
});

test("the public demo compose file forces demo mode and runs no model, voices or secrets", () => {
  const y = readFileSync("docker-compose.demo.yml", "utf8");
  assert.match(y, /TABBAT_PUBLIC_DEMO: "true"/);
  assert.match(y, /TABBAT_TRUSTED_PROXY_HOPS: "1"/);
  assert.doesNotMatch(y, /TABBAT_PUBLIC_DEMO: \$\{/, "cannot be switched off from .env");
  assert.doesNotMatch(y, /^\s*(llm|tts):/m);
  assert.doesNotMatch(y, /env_file|API_KEY|TOKEN|DEMO_PASSCODE|SECRET/);
});
