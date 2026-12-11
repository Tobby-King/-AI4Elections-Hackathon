/**
 * Staff sign-in with one account per person (see accounts.ts).
 *
 * Sessions are HMAC-signed, HttpOnly, SameSite=Strict cookies that expire
 * after 8 hours. The cookie only names the account and the session; roles
 * and names are read fresh from the account on every request, so a change
 * of roles, or turning an account off, takes effect at once. The server
 * keeps a list of open sessions, so signing out ends one at once everywhere;
 * a restart signs everyone out. Sign-in is closed in the public demo.
 */
import { cookies } from "next/headers";
import { findUser, authenticate, ROLE_LABELS, type StaffRole, type StaffUser } from "./accounts";
import { hmac, randomId, safeEqual } from "./crypto";
import { publicDemo } from "./llm";
import { db } from "./tabbat";
import { checkSecondStep, CodeNeeded, mustEnrol, TooManyCodes, TWO_STEP_ROLES, WrongCode } from "./two-step";

export type Role = StaffRole;
export interface Session {
  /** The person's account id. Audit entries and approvals record it. */
  id: string;
  username: string;
  name: string;
  roles: Role[];
  /** For issuers: the issuer this person signs for. */
  issuerId?: string;
  /** Two-step sign-in is on for this account. */
  twoStep?: boolean;
  /** TABBAT_REQUIRE_2FA is on and this person has not set up two-step sign-in: approver, issuer and admin tools are closed. */
  needsTwoStep?: boolean;
  exp: number;
  /** Id in the server's list of open sessions. */
  sid: string;
}

const COOKIE = "tabbat_session";
const HOURS = 8;

function secret(): string {
  const env = process.env.TABBAT_SESSION_SECRET ?? "";
  return env.length >= 32 ? env : db().keys.sessionSecret;
}

// Open sessions (id -> account and expiry). Held in memory: after a restart nobody is signed in.
const MAX_SESSIONS = 500;
const g = globalThis as unknown as { __tabbatSessions?: Map<string, { uid: string; exp: number }> };
const open = (g.__tabbatSessions ??= new Map());

/** The session for this account now, or null when the account is gone or turned off. */
function current(uid: string, sid: string, exp: number): Session | null {
  const u = findUser(uid);
  if (!u || u.disabled) return null;
  return { id: u.id, username: u.username, name: u.name, roles: [...u.roles], ...(u.issuerId ? { issuerId: u.issuerId } : {}), twoStep: Boolean(u.totp), ...(mustEnrol(u) ? { needsTwoStep: true } : {}), exp, sid };
}

/** True while this session has not ended, been signed out, been closed by demo mode, or lost its account. */
export function stillOpen(s: Session): boolean {
  const o = open.get(s.sid);
  return !publicDemo() && s.exp > Date.now() && o?.uid === s.id && current(s.id, s.sid, s.exp) !== null;
}

/** Ends every open session of one person, for example after a password change. */
export function endSessionsFor(uid: string): void {
  for (const [sid, o] of open) if (o.uid === uid) open.delete(sid);
}

/**
 * Signs in. For an account with two-step sign-in on, `code` must be the
 * current 6-digit code or an unused recovery code: without it the answer is
 * CodeRequired (401, and the password is not counted as wrong).
 */
export async function signIn(username: string, password: string, code?: string): Promise<Session> {
  if (publicDemo()) throw new HttpError(403, DEMO_OFF);
  const u: StaffUser | null = await authenticate(username, password);
  if (!u) throw new WrongPassword();
  try {
    checkSecondStep(u, code);
  } catch (e) {
    if (e instanceof CodeNeeded) throw new CodeRequired();
    if (e instanceof WrongCode) throw new WrongTwoStepCode();
    if (e instanceof TooManyCodes) throw new HttpError(429, "too many wrong codes for this account, try again in 15 minutes");
    throw e;
  }
  const exp = Date.now() + HOURS * 3600_000;
  const sid = randomId("s", 16);
  for (const [k, o] of open) if (o.exp <= Date.now()) open.delete(k);
  if (open.size >= MAX_SESSIONS) open.delete(open.keys().next().value!);
  open.set(sid, { uid: u.id, exp });
  const payload = Buffer.from(JSON.stringify({ uid: u.id, sid, exp })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${hmac(secret(), payload)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: HOURS * 3600,
  });
  return current(u.id, sid, exp)!;
}

export async function signOut(): Promise<void> {
  const s = await session();
  if (s) open.delete(s.sid);
  (await cookies()).delete(COOKIE);
}

export async function session(): Promise<Session | null> {
  if (publicDemo()) return null;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig, extra] = raw.split(".");
  if (!payload || !sig || extra !== undefined || !safeEqual(sig, hmac(secret(), payload))) return null;
  try {
    const c = JSON.parse(Buffer.from(payload, "base64url").toString()) as { uid?: unknown; sid?: unknown; exp?: unknown };
    if (typeof c.uid !== "string" || typeof c.sid !== "string" || typeof c.exp !== "number") return null;
    const o = open.get(c.sid);
    if (!o || o.uid !== c.uid || o.exp !== c.exp || c.exp <= Date.now()) return null;
    return current(c.uid, c.sid, c.exp);
  } catch {
    return null;
  }
}

/** What the browser needs to know. The session id stays on the server and in the cookie. */
export function publicSession(s: Session | null): Omit<Session, "sid"> | null {
  return s && { id: s.id, username: s.username, name: s.name, roles: s.roles, ...(s.issuerId ? { issuerId: s.issuerId } : {}), twoStep: s.twoStep, ...(s.needsTwoStep ? { needsTwoStep: true } : {}), exp: s.exp };
}

/** The roles this session may use now. With TABBAT_REQUIRE_2FA on, approver, issuer and admin wait for two-step sign-in. */
export function can(s: Session, role: Role): boolean {
  return s.roles.includes(role) && !(s.needsTwoStep && TWO_STEP_ROLES.includes(role));
}

export const TWO_STEP_FIRST = "turn on two-step sign-in first: open /account. Approver, issuer and admin tools need it here.";

export const DEMO_OFF = "This is a public demo. Staff tools, posting and paid services are switched off.";

/** Stops a route in the public demo. */
export function notInPublicDemo(): void {
  if (publicDemo()) throw new HttpError(403, DEMO_OFF);
}

const A: Record<Role, string> = { reviewer: "a fact-checker", approver: "an approver", issuer: "an issuer", admin: "an admin" };

/**
 * The signed-in person, if they hold the role (or one of the roles).
 * Not signed in: 401 "sign in as ... first". Signed in without the role: 403.
 */
export async function requireRole(role: Role | Role[]): Promise<Session> {
  notInPublicDemo();
  const want = Array.isArray(role) ? role : [role];
  const s = await session();
  if (!s) throw new HttpError(401, `sign in as ${A[want[0]]} first`);
  if (!want.some((r) => s.roles.includes(r))) throw new HttpError(403, `your account does not have the ${want.map((r) => ROLE_LABELS[r].toLowerCase()).join(" or ")} role`);
  if (!want.some((r) => can(s, r))) throw new HttpError(403, TWO_STEP_FIRST);
  return s;
}

/** The issuer an issuer account signs for. */
export function issuerOf(s: Session): string {
  if (!s.issuerId) throw new HttpError(403, "your account is not linked to an issuer");
  return s.issuerId;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export class WrongPassword extends HttpError {
  constructor() {
    super(401, "wrong username or password");
  }
}

/** The password was right, and this account needs its two-step code. */
export class CodeRequired extends HttpError {
  constructor() {
    super(401, "enter the 6-digit code from your authenticator app, or a recovery code");
  }
}

/** Counted with wrong passwords for the per-caller limit, and per account in two-step.ts. */
export class WrongTwoStepCode extends HttpError {
  constructor() {
    super(401, "wrong or already used code");
  }
}
