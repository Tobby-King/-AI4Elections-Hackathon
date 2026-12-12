/** Fixes found while taking the staff safety screenshots, and the public staff safety panel. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-vis-"));
process.env.MONITOR_SCHEDULER = "off";
for (const k of ["TABBAT_PUBLIC_DEMO", "TABBAT_REQUIRE_2FA", "TABBAT_TWO_PERSON_RULE"]) delete process.env[k];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

test("every audit action the code writes has a plain-words label", async () => {
  const { AUDIT_ACTIONS } = await import("../src/lib/audit-labels");
  const found = new Set<string>();
  for (const f of files("src")) {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      if (!/\b(audit|logAudit)\(/.test(line) || /function (audit|logAudit)/.test(line)) continue;
      for (const m of line.matchAll(/["`]([a-z0-9]+(?:\.[a-z0-9]+)+)["`]/g)) found.add(m[1]);
      if (/"seed"/.test(line)) found.add("seed");
    }
  }
  for (const a of ["verdict.propose", "verdict.publish", "message.sign", "issuer.propose", "user.2fa.on", "x.post"]) assert.ok(found.has(a), `scan finds ${a}`);
  for (const a of found) assert.ok(AUDIT_ACTIONS[a], `no label for audit action ${a}`);
});

test("the staff pages show labels, not raw action names", () => {
  for (const f of ["src/app/staff/StaffClient.tsx", "src/app/review/ReviewClient.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /auditLabel\(a\.action\)/, f);
    assert.doesNotMatch(s, /<\/strong> \{a\.action\}/, f);
  }
});

test("/account is a staff page: closed in the public demo", async () => {
  const { STAFF_PAGES } = await import("../src/lib/staff-page");
  assert.ok((STAFF_PAGES as readonly string[]).includes("/account"));
});

test("account page: no useless code box when two-step sign-in is required and on; long setup link wraps", () => {
  const s = readFileSync("src/app/account/AccountClient.tsx", "utf8");
  assert.match(s, /\(setup \|\| \(st\.enabled && !st\.required\)\) &&/);
  assert.match(s, /overflowWrap: "anywhere"/);
});

test("transparency reports the staff safety settings, and sign-in closed in the public demo", async () => {
  const { staffSafety } = await import("../src/lib/staff-safety");
  process.env.TABBAT_TWO_PERSON_RULE = "true";
  process.env.TABBAT_REQUIRE_2FA = "true";
  assert.deepEqual(staffSafety(), { twoPersonRule: true, twoStepRequired: true, staffSignIn: true });
  process.env.TABBAT_TWO_PERSON_RULE = "false";
  delete process.env.TABBAT_REQUIRE_2FA;
  process.env.TABBAT_PUBLIC_DEMO = "true";
  try {
    assert.deepEqual(staffSafety(), { twoPersonRule: false, twoStepRequired: false, staffSignIn: false });
    const { GET } = (await import(path.join(process.cwd(), "src/app/api/transparency/route.ts"))) as { GET: (r: Request) => Promise<Response> };
    const body = (await (await GET(new Request("http://localhost/api/transparency", { headers: { host: "localhost" } }))).json()) as { staffSafety: { staffSignIn: boolean } };
    assert.equal(body.staffSafety.staffSignIn, false);
    assert.ok(!JSON.stringify(body.staffSafety).includes("u_"), "no account ids");
  } finally {
    delete process.env.TABBAT_PUBLIC_DEMO;
    delete process.env.TABBAT_TWO_PERSON_RULE;
  }
});

test("the staff safety panel's pictures exist and it links to no staff tool", () => {
  const s = readFileSync("src/app/transparency/TransparencyClient.tsx", "utf8");
  const shots = [...s.matchAll(/src: "(\/staff-safety\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(shots.length, 4);
  for (const p of shots) assert.ok(existsSync(path.join("public", p)), p);
  const panel = s.slice(s.indexOf("function StaffSafety"), s.indexOf("function Fold"));
  assert.doesNotMatch(panel, /href="\/(review|issuer|staff|account|monitor)/);
});
