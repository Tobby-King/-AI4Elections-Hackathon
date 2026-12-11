/**
 * Staff accounts: one per person, each with its own password and roles.
 *
 * Roles (a person can have several):
 * - reviewer: reads the review queue and monitoring, writes drafts, dismisses items.
 * - approver: publishes a fact-check (the human decision that makes it public).
 * - issuer: signs and withdraws notices for one issuer (issuerId).
 * - admin: adds people, changes roles, turns accounts off, reads the audit log.
 * Admin gives no other power on its own.
 *
 * Accounts are kept with the private keys (keys.db), never in the public
 * state, and are encrypted with them when TABBAT_KEY_ENCRYPTION_KEY is set.
 * There is no built-in account and no default password. The first admin is
 * made with `npm run staff -- add` (scripts/staff.mts), or on the Staff page
 * with a one-time setup code that only the server log shows (for Docker,
 * where the script is not in the image).
 */
import { randomBytes } from "node:crypto";
import { randomId, safeEqual } from "./crypto";
import { decoyHash, hashPassword, passwordProblem, verifyPassword } from "./passwords";
import { db, issuersPublic, logAudit } from "./tabbat";

export const ROLES = ["reviewer", "approver", "issuer", "admin"] as const;
export type StaffRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<StaffRole, string> = {
  reviewer: "Fact-checker",
  approver: "Approver",
  issuer: "Issuer",
  admin: "Admin",
};

export interface StaffUser {
  id: string;
  /** Used to sign in. Lower case letters, digits, ".", "_" or "-". */
  username: string;
  name: string;
  roles: StaffRole[];
  /** For the issuer role: which issuer this person signs for. */
  issuerId?: string;
  /** scrypt hash, see passwords.ts. */
  password: string;
  disabled?: boolean;
  createdAt: string;
  createdBy: string;
  passwordChangedAt: string;
  /** Two-step sign-in (see two-step.ts). The secret is kept like the password hash: in keys.db, never public. */
  totp?: { secret: string; enabledAt: string; recovery: string[]; lastStep?: number };
  /** A secret being set up, until the person types a first code from their app. */
  totpPending?: { secret: string; at: string };
}

/** What may leave the server: never the password hash, the two-step secret or the recovery code hashes. */
export type PublicUser = Omit<StaffUser, "password" | "totp" | "totpPending"> & { twoStep: boolean };

export const toPublicUser = ({ password: _hash, totp, totpPending: _p, ...u }: StaffUser): PublicUser => ({ ...u, twoStep: Boolean(totp) });

function users(): StaffUser[] {
  const k = db().keys;
  k.users ??= [];
  return k.users;
}

export const listUsers = (): PublicUser[] => users().map(toPublicUser);
export const findUser = (id: string): StaffUser | undefined => users().find((u) => u.id === id);
export const hasUsers = (): boolean => users().length > 0;
const activeAdmins = () => users().filter((u) => !u.disabled && u.roles.includes("admin"));

/** The name to show for an audit actor or reviewer id. Ids that are not people (system, bot, issuers) are shown as they are. */
export function staffName(id: string): string {
  return findUser(id)?.name ?? id;
}

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

function checkRoles(roles: unknown, issuerId: unknown): { roles: StaffRole[]; issuerId?: string } {
  if (!Array.isArray(roles) || !roles.length || !roles.every((r) => (ROLES as readonly string[]).includes(r))) throw new Error(`roles must be one or more of: ${ROLES.join(", ")}`);
  const list = ROLES.filter((r) => roles.includes(r));
  if (!list.includes("issuer")) return { roles: list };
  if (typeof issuerId !== "string" || !issuersPublic().some((i) => i.id === issuerId)) throw new Error("the issuer role needs a known issuer");
  return { roles: list, issuerId };
}

function cleanName(name: unknown): string {
  const n = typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";
  if (!n || n.length > 80) throw new Error("the name must have 1 to 80 characters");
  return n;
}

export interface NewUser {
  username: string;
  name: string;
  roles: StaffRole[];
  issuerId?: string;
  password: string;
}

/** Adds a person. `actor` is the admin's id, or "cli" for the command-line script. */
export async function createUser(input: NewUser, actor: string): Promise<PublicUser> {
  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  if (!USERNAME.test(username)) throw new Error("the username must be 3 to 40 lower-case letters, digits, '.', '_' or '-'");
  const name = cleanName(input.name);
  const r = checkRoles(input.roles, input.issuerId);
  if (!hasUsers() && !r.roles.includes("admin")) throw new Error("the first account must be an admin");
  const problem = passwordProblem(input.password);
  if (problem) throw new Error(problem);
  const password = await hashPassword(input.password);
  // Checked again after the slow hash, in case someone else took the name meanwhile.
  if (users().some((u) => u.username === username)) throw new Error("that username is taken");
  const now = new Date().toISOString();
  const u: StaffUser = { id: randomId("u", 6), username, name, ...r, password, createdAt: now, createdBy: actor, passwordChangedAt: now };
  users().push(u);
  logAudit(actor, "user.create", u.id, `${username} (${u.roles.join(", ")}${u.issuerId ? ` for ${u.issuerId}` : ""})`);
  return toPublicUser(u);
}

export interface UserChange {
  name?: string;
  roles?: StaffRole[];
  issuerId?: string;
  disabled?: boolean;
  /** Turns off this person's two-step sign-in, for a lost phone. Another admin must do it. */
  resetTwoStep?: boolean;
}

/**
 * Changes roles, name, or turns an account off or on. The last active admin
 * cannot be removed. Nobody can change their own roles or issuer.
 */
export function updateUser(id: string, change: UserChange, actor: string): PublicUser {
  const u = findUser(id);
  if (!u) throw new Error("account not found");
  const next = { ...u };
  if (change.name !== undefined) next.name = cleanName(change.name);
  if (change.roles !== undefined || change.issuerId !== undefined) {
    const r = checkRoles(change.roles ?? u.roles, change.issuerId ?? u.issuerId);
    next.roles = r.roles;
    next.issuerId = r.issuerId;
  }
  if (change.disabled !== undefined) next.disabled = Boolean(change.disabled);
  const wasAdmin = !u.disabled && u.roles.includes("admin");
  const staysAdmin = !next.disabled && next.roles.includes("admin");
  if (wasAdmin && !staysAdmin && activeAdmins().length <= 1) throw new Error("this is the last admin: add another admin first");
  // Admin gives no other power on its own, so nobody may change their own roles or issuer.
  if (actor === u.id && (next.roles.join() !== u.roles.join() || next.issuerId !== u.issuerId)) throw new Error("you cannot change your own roles: another admin must change them");
  if (change.resetTwoStep && actor === u.id) throw new Error("you cannot reset your own two-step sign-in: another admin must do it");
  const reset = Boolean(change.resetTwoStep && (u.totp || u.totpPending));
  const what = [
    next.name !== u.name && `name: ${next.name}`,
    next.roles.join() !== u.roles.join() && `roles: ${next.roles.join(", ")}`,
    next.issuerId !== u.issuerId && `issuer: ${next.issuerId ?? "none"}`,
    Boolean(next.disabled) !== Boolean(u.disabled) && (next.disabled ? "turned off" : "turned on"),
    reset && "two-step sign-in reset",
  ].filter(Boolean);
  if (!what.length) return toPublicUser(u);
  Object.assign(u, next);
  if (reset) {
    delete u.totp;
    delete u.totpPending;
  }
  if (!next.issuerId) delete u.issuerId;
  logAudit(actor, "user.update", u.id, `${u.username}: ${what.join("; ")}`);
  return toPublicUser(u);
}

/** Sets a new password. Callers should end the person's open sessions. */
export async function setPassword(id: string, password: string, actor: string): Promise<void> {
  const u = findUser(id);
  if (!u) throw new Error("account not found");
  const hash = await hashPassword(password);
  u.password = hash;
  u.passwordChangedAt = new Date().toISOString();
  logAudit(actor, "user.password", u.id, u.username);
}

/**
 * The account for this username and password, or null. An unknown username
 * still costs one full hash check, so timing does not tell which names exist.
 */
export async function authenticate(username: string, password: string): Promise<StaffUser | null> {
  const name = typeof username === "string" ? username.trim().toLowerCase() : "";
  const u = users().find((x) => x.username === name);
  const ok = await verifyPassword(password, u?.password ?? (await decoyHash()));
  return u && ok && !u.disabled ? u : null;
}

// ---------------------------------------------------------------------------
// First admin without the command line: a one-time code, shown only in the server log.

const g = globalThis as unknown as { __tabbatSetupCode?: string };

/** Makes the setup code (once per start) and prints it to the server log. Only while there are no accounts. */
export function announceSetupCode(): void {
  if (hasUsers() || g.__tabbatSetupCode) return;
  g.__tabbatSetupCode = randomBytes(15).toString("base64url");
  console.warn(`[tabbat] No staff accounts yet. To make the first admin, open /staff and enter this one-time setup code: ${g.__tabbatSetupCode}  (or run: npm run staff -- add)`);
}

/** Makes the first admin, if the code matches the one in the server log. The code then stops working. */
export async function createFirstAdmin(code: string, input: Omit<NewUser, "roles">): Promise<PublicUser> {
  if (hasUsers()) throw new Error("there are accounts already: an admin adds people on the Staff page");
  const want = g.__tabbatSetupCode;
  if (!want || !safeEqual(code, want)) throw new WrongSetupCode();
  const u = await createUser({ ...input, roles: ["admin"] }, "setup");
  g.__tabbatSetupCode = undefined;
  return u;
}

export class WrongSetupCode extends Error {}
