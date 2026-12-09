/** Staff accounts: password hashing, roles and the audit log. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const DATA = (process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-accounts-")));
process.env.MONITOR_SCHEDULER = "off";

import * as T from "../src/lib/tabbat";
import { authenticate, createUser, hasUsers, listUsers, setPassword, staffName, updateUser } from "../src/lib/accounts";
import { hashPassword, passwordProblem, verifyPassword } from "../src/lib/passwords";

const PW = "a-long-test-password-1";

test("a password hash uses scrypt with its own salt, and only the right password matches", async () => {
  const a = await hashPassword(PW);
  const b = await hashPassword(PW);
  assert.match(a, /^scrypt\$32768\$8\$1\$[A-Za-z0-9+/=]{20,}\$[A-Za-z0-9+/=]{40,}$/);
  assert.notEqual(a, b, "a new random salt each time");
  assert.equal(await verifyPassword(PW, a), true);
  assert.equal(await verifyPassword(PW, b), true);
  for (const wrong of ["", "a-long-test-password-2", PW.toUpperCase(), `${PW} `, PW.slice(0, -1)]) assert.equal(await verifyPassword(wrong, a), false, wrong);
});

test("a damaged or weakened stored hash never matches", async () => {
  const good = await hashPassword(PW);
  const parts = good.split("$");
  const bad = [
    "",
    "plain-text-password",
    parts.slice(0, 5).join("$"),
    ["bcrypt", ...parts.slice(1)].join("$"),
    ["scrypt", 1024, ...parts.slice(2)].join("$"), // too cheap to guess at
    ["scrypt", 1 << 24, ...parts.slice(2)].join("$"), // would stall the server
    [...parts.slice(0, 5), Buffer.from("x").toString("base64")].join("$"),
    [...parts.slice(0, 5), Buffer.alloc(32).toString("base64")].join("$"),
  ];
  for (const stored of bad) assert.equal(await verifyPassword(PW, stored), false, stored.slice(0, 40));
});

test("short or repetitive passwords are refused", async () => {
  for (const pw of ["", "short", "elevenchars", "aaaaaaaaaaaaaaaa", "x".repeat(201)]) assert.ok(passwordProblem(pw), pw);
  assert.equal(passwordProblem(PW), null);
  await assert.rejects(hashPassword("short"), /12 or more/);
});

test("there is no account to start with, and the first one must be an admin", async () => {
  T.db();
  assert.equal(hasUsers(), false);
  assert.equal(await authenticate("admin", "tabbat-demo"), null);
  await assert.rejects(createUser({ username: "amina", name: "Amina", roles: ["reviewer"], password: PW }, "cli"), /first account must be an admin/);
  const admin = await createUser({ username: "Ada", name: "Ada Obi", roles: ["admin"], password: PW }, "cli");
  assert.equal(admin.username, "ada", "usernames are kept in lower case");
  assert.ok(!("password" in admin), "the hash never leaves the server");
  assert.ok(listUsers().every((u) => !("password" in u)));
});

test("sign-in checks the password; a wrong one, an unknown name or an account that is off gets nothing", async () => {
  assert.equal((await authenticate("ada", PW))?.username, "ada");
  assert.equal((await authenticate(" ADA ", PW))?.username, "ada");
  assert.equal(await authenticate("ada", "a-long-test-password-2"), null);
  assert.equal(await authenticate("nobody", PW), null);
  const id = listUsers()[0].id;
  await createUser({ username: "ada2", name: "Second admin", roles: ["admin"], password: PW }, id);
  const other = listUsers().find((u) => u.username === "ada2")!;
  updateUser(other.id, { disabled: true }, id);
  assert.equal(await authenticate("ada2", PW), null);
  updateUser(other.id, { disabled: false }, id);
  await setPassword(other.id, "a-brand-new-password", id);
  assert.equal(await authenticate("ada2", PW), null);
  assert.ok(await authenticate("ada2", "a-brand-new-password"));
});

test("roles are checked: known roles only, issuers need an issuer, the last admin stays", async () => {
  const admin = listUsers().find((u) => u.username === "ada")!;
  const bad: [Parameters<typeof createUser>[0], RegExp][] = [
    [{ username: "xyz1", name: "X", roles: [], password: PW }, /roles must be/],
    [{ username: "xyz1", name: "X", roles: ["superuser" as never], password: PW }, /roles must be/],
    [{ username: "xyz1", name: "X", roles: ["issuer"], password: PW }, /needs a known issuer/],
    [{ username: "xyz1", name: "X", roles: ["issuer"], issuerId: "made-up", password: PW }, /needs a known issuer/],
    [{ username: "no", name: "X", roles: ["reviewer"], password: PW }, /username/],
    [{ username: "has space", name: "X", roles: ["reviewer"], password: PW }, /username/],
    [{ username: "ada", name: "X", roles: ["reviewer"], password: PW }, /taken/],
    [{ username: "xyz1", name: "", roles: ["reviewer"], password: PW }, /name/],
    [{ username: "xyz1", name: "X", roles: ["reviewer"], password: "short" }, /12 or more/],
  ];
  for (const [input, why] of bad) await assert.rejects(createUser(input, admin.id), why, input.username);
  const issuer = T.issuersPublic()[0].id;
  const kemi = await createUser({ username: "kemi", name: "Kemi", roles: ["issuer", "reviewer"], issuerId: issuer, password: PW }, admin.id);
  assert.deepEqual(kemi.roles, ["reviewer", "issuer"]);
  assert.equal(kemi.issuerId, issuer);
  // The last admin who is on cannot lose the role or be turned off.
  const second = listUsers().find((u) => u.username === "ada2")!;
  updateUser(second.id, { roles: ["reviewer"] }, admin.id);
  assert.throws(() => updateUser(admin.id, { roles: ["reviewer"] }, admin.id), /last admin/);
  assert.throws(() => updateUser(admin.id, { disabled: true }, admin.id), /last admin/);
  assert.ok(listUsers().find((u) => u.id === admin.id)!.roles.includes("admin"));
});

test("an admin cannot give itself other roles or another issuer; another admin can", async () => {
  const ada = listUsers().find((u) => u.username === "ada")!;
  const issuers = T.issuersPublic().map((i) => i.id);
  const own = /cannot change your own roles: another admin/;
  assert.throws(() => updateUser(ada.id, { roles: ["admin", "approver"] }, ada.id), own);
  assert.throws(() => updateUser(ada.id, { roles: ["admin", "issuer"], issuerId: issuers[0] }, ada.id), own);
  assert.deepEqual(listUsers().find((u) => u.id === ada.id)!.roles, ["admin"]);
  // Its name can change, and sending its roles unchanged is fine.
  updateUser(ada.id, { name: "Ada Obi", roles: ["admin"] }, ada.id);
  const bea = await createUser({ username: "bea", name: "Bea", roles: ["admin"], password: PW }, ada.id);
  updateUser(ada.id, { roles: ["admin", "issuer"], issuerId: issuers[0] }, bea.id);
  assert.throws(() => updateUser(ada.id, { issuerId: issuers[1] }, ada.id), own);
  assert.throws(() => updateUser(bea.id, { roles: ["admin", "approver"] }, bea.id), own);
  updateUser(ada.id, { roles: ["admin"] }, bea.id);
  assert.deepEqual(listUsers().find((u) => u.id === ada.id)!.roles, ["admin"]);
  assert.equal(listUsers().find((u) => u.id === ada.id)!.issuerId, undefined);
});

test("account changes go in the audit log with who did it and when", async () => {
  const admin = listUsers().find((u) => u.username === "ada")!;
  const kemi = listUsers().find((u) => u.username === "kemi")!;
  const t0 = Date.now();
  updateUser(kemi.id, { roles: ["reviewer"] }, admin.id);
  await setPassword(kemi.id, "kemi-new-password-9", admin.id);
  const log = T.auditLog(10);
  const upd = log.find((a) => a.action === "user.update" && a.ref === kemi.id)!;
  assert.equal(upd.actor, admin.id);
  assert.match(upd.detail!, /roles: reviewer/);
  assert.ok(Date.parse(upd.at) >= t0 - 1000);
  const pw = log.find((a) => a.action === "user.password" && a.ref === kemi.id)!;
  assert.equal(pw.actor, admin.id);
  assert.doesNotMatch(JSON.stringify(log), /kemi-new-password-9|scrypt\$/, "never the password or its hash");
  assert.equal(staffName(admin.id), "Ada Obi");
  assert.equal(staffName("system"), "system");
  const created = T.auditLog(100).find((a) => a.action === "user.create" && a.ref === listUsers()[0].id)!;
  assert.equal(created.actor, "cli");
});

test("approvals and rejections record the person", async () => {
  const tunde = await createUser({ username: "tunde", name: "Tunde", roles: ["reviewer", "approver"], password: PW }, "cli");
  const a = await T.verify("INEC says all voters in Bauchi must bring two passport photos to vote, share this", { channel: "web" });
  const b = await T.verify("INEC says voting in Oyo will be by text message only this year, share this", { channel: "web" });
  const ia = T.queue("open").find((q) => q.ticket === a.ticket)!;
  const ib = T.queue("open").find((q) => q.ticket === b.ticket)!;
  const fc = T.approve(ia.id, tunde.id, { claim: "Voters must bring two passport photos.", rating: "false", summary: { en: "No photos are needed." } });
  T.dismiss(ib.id, tunde.id, "Not election-related");
  assert.equal(fc.reviewerId, tunde.id);
  const log = T.auditLog(20);
  assert.equal(log.find((x) => x.action === "verdict.publish" && x.ref === ia.ticket)!.actor, tunde.id);
  assert.equal(log.find((x) => x.action === "queue.dismiss" && x.ref === ib.ticket)!.actor, tunde.id);
});

test("accounts are kept with the keys, never in the public state", () => {
  T.db().save();
  const state = ["state.db", "state.db-wal"].map((f) => path.join(DATA, f)).filter(existsSync).map((f) => readFileSync(f).toString("latin1")).join("");
  assert.doesNotMatch(state, /scrypt\$|"username"/);
  assert.ok(T.db().keys.users!.length >= 4);
});

test("the first admin can also be made with the one-time code from the server log, once", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tabbat-setup-"));
  const { resetDbCache } = await import("../src/lib/store");
  const { announceSetupCode, createFirstAdmin } = await import("../src/lib/accounts");
  process.env.TABBAT_DATA_DIR = dir;
  resetDbCache();
  try {
    T.db();
    const said: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => void said.push(m);
    try {
      announceSetupCode();
    } finally {
      console.warn = warn;
    }
    const code = said.join(" ").match(/setup code: (\S+)/)![1];
    const input = { username: "first", name: "First admin", password: PW };
    await assert.rejects(createFirstAdmin("", input));
    await assert.rejects(createFirstAdmin(`${code}x`, input));
    const u = await createFirstAdmin(code, input);
    assert.deepEqual(u.roles, ["admin"]);
    await assert.rejects(createFirstAdmin(code, { ...input, username: "second" }), /accounts already/);
  } finally {
    process.env.TABBAT_DATA_DIR = DATA;
    resetDbCache();
  }
});
