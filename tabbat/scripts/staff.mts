/**
 * Staff accounts from the command line. Run it where the server's data folder is,
 * with the same TABBAT_DATA_DIR and TABBAT_KEY_ENCRYPTION_KEY as the server.
 * Stop Tabbat first (or restart it after): a running server does not see the change,
 * and its next key save would write over it.
 *
 *   npm run staff -- add --username ada --name "Ada Obi" --roles admin
 *   npm run staff -- add --username tunde --name "Tunde Bello" --roles reviewer,approver
 *   npm run staff -- add --username lagos1 --name "Kemi Ade" --roles issuer --issuer inec-lagos
 *   npm run staff -- list
 *   npm run staff -- demo      (local copies only: sample accounts with random passwords)
 *
 * The password is asked for and not shown while typed. To pass it from another
 * program, send it on standard input instead. There is no default password.
 * The first account must be an admin; admins add everyone else on the Staff page.
 */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import type { StaffRole } from "../src/lib/accounts";

const { createUser, hasUsers, listUsers, ROLES } = await import("../src/lib/accounts");
const { issuersPublic } = await import("../src/lib/tabbat");

const [cmd, ...rest] = process.argv.slice(2);

function flag(name: string): string | undefined {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Reads one line. On a terminal the typed characters are not shown. */
function ask(question: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY) {
    return new Promise((ok) => {
      let text = "";
      input.setEncoding("utf8");
      input.on("data", (c) => (text += c));
      input.on("end", () => ok(text.split(/\r?\n/)[0] ?? ""));
    });
  }
  return new Promise((ok) => {
    const rl = createInterface({ input, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let muted = false;
    out._writeToOutput = (s: string) => {
      if (!muted || s.includes(question)) out.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      ok(answer);
    });
    muted = true;
  });
}

async function add() {
  const username = flag("username") ?? fail("Give --username.");
  const name = flag("name") ?? fail('Give --name, for example --name "Ada Obi".');
  const roles = (flag("roles") ?? fail(`Give --roles, one or more of: ${ROLES.join(", ")}`)).split(",").map((r) => r.trim()) as StaffRole[];
  const issuerId = flag("issuer");
  if (!hasUsers() && !roles.includes("admin")) fail("The first account must be an admin: add --roles admin.");
  const password = await ask(`Password for ${username} (12 or more characters): `);
  if (process.stdin.isTTY && (await ask("Type it again: ")) !== password) fail("The two passwords are not the same. Nothing was saved.");
  const u = await createUser({ username, name, roles, issuerId, password }, "cli");
  console.log(`Added ${u.username} (${u.roles.join(", ")}${u.issuerId ? `, signs for ${u.issuerId}` : ""}).`);
}

function list() {
  const users = listUsers();
  if (!users.length) return console.log("No staff accounts yet. Add the first admin with: npm run staff -- add --username <name> --name \"<full name>\" --roles admin");
  for (const u of users) console.log(`${u.username.padEnd(20)} ${u.name.padEnd(28)} ${u.roles.join(",")}${u.issuerId ? ` (${u.issuerId})` : ""}${u.disabled ? "  [off]" : ""}`);
}

/** Sample accounts for a local copy, each with a new random password, printed once. */
async function demo() {
  if (process.env.NODE_ENV === "production" || process.env.TABBAT_PUBLIC_DEMO === "true") fail("Sample accounts are for local copies only.");
  if (hasUsers()) fail("There are accounts already. Use `add` instead.");
  const people: { username: string; name: string; roles: StaffRole[]; issuerId?: string }[] = [
    { username: "admin", name: "Demo admin", roles: ["admin"] },
    { username: "amina", name: "Amina (fact-checker, demo)", roles: ["reviewer"] },
    { username: "tunde", name: "Tunde (fact-checker and approver, demo)", roles: ["reviewer", "approver"] },
    ...issuersPublic().map((i) => ({ username: i.id.replace(/[^a-z0-9._-]/g, "-").slice(0, 40), name: `${i.name} (demo signer)`, roles: ["issuer"] as StaffRole[], issuerId: i.id })),
    // A second signer for the first issuer, so the two-person rule (TABBAT_TWO_PERSON_RULE=true) can be shown on a local copy.
    ...issuersPublic().slice(0, 1).map((i) => ({ username: `${i.id.replace(/[^a-z0-9._-]/g, "-").slice(0, 36)}-2`, name: `${i.name} (second demo signer)`, roles: ["issuer"] as StaffRole[], issuerId: i.id })),
  ];
  console.log("Sample accounts (invented people, for a local copy only). Passwords are shown once:\n");
  for (const p of people) {
    const password = randomBytes(12).toString("base64url");
    await createUser({ ...p, password }, "cli");
    console.log(`  ${p.username.padEnd(20)} ${password}   ${p.roles.join(", ")}`);
  }
}

try {
  if (cmd === "add") await add();
  else if (cmd === "list") list();
  else if (cmd === "demo") await demo();
  else fail("Use: npm run staff -- add | list | demo   (see scripts/staff.mts)");
} catch (e) {
  fail(`Not saved: ${(e as Error).message}`);
}
process.exit(0);
