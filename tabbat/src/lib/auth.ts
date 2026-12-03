/**
 * Demo sign-in for issuers and fact-checkers. Sessions are HMAC-signed,
 * HttpOnly, SameSite=Strict cookies that expire after 8 hours. The server also
 * keeps a list of open sessions, so signing out ends one at once everywhere;
 * a restart signs everyone out. Sign-in is closed in the public demo.
 * Production would replace the shared demo passcode with per-person
 * credentials (and hardware keys for issuers); see docs/threat-model.md.
 */
import { cookies } from "next/headers";
import { hmac, randomId, safeEqual } from "./crypto";
import { publicDemo } from "./llm";
import { db, issuersPublic } from "./tabbat";

export type Role = "issuer" | "reviewer";
export interface Session {
  role: Role;
  id: string;
  name: string;
  exp: number;
  /** Id in the server's list of open sessions. */
  sid: string;
}

const COOKIE = "tabbat_session";

export const REVIEWERS = [
  { id: "reviewer-amina", name: "Amina (fact-checker, demo)" },
  { id: "reviewer-tunde", name: "Tunde (fact-checker, demo)" },
];

const DEFAULT_PASSCODE = "tabbat-demo";

export function demoPasscode(): string {
  return process.env.TABBAT_DEMO_PASSCODE || DEFAULT_PASSCODE;
}

/** The sign-in page may show the well-known demo passcode, never one an operator chose. */
export function passcodeToShow(): string | null {
  const open = !publicDemo() && !weakPasscodeBlocked() && !process.env.TABBAT_HIDE_PASSCODE;
  return open && demoPasscode() === DEFAULT_PASSCODE ? DEFAULT_PASSCODE : null;
}

/** With TABBAT_REQUIRE_STRONG_PASSCODE=true (set in the Docker image) the demo passcode and short ones cannot sign in. */
function weakPasscodeBlocked(): boolean {
  return process.env.TABBAT_REQUIRE_STRONG_PASSCODE === "true" && (demoPasscode() === DEFAULT_PASSCODE || demoPasscode().length < 12);
}

function secret(): string {
  const env = process.env.TABBAT_SESSION_SECRET ?? "";
  return env.length >= 32 ? env : db().keys.sessionSecret;
}

// Open sessions (id -> expiry). Held in memory: after a restart nobody is signed in.
const MAX_SESSIONS = 500;
const g = globalThis as unknown as { __tabbatSessions?: Map<string, number> };
const open = (g.__tabbatSessions ??= new Map());

/** True while this session has not ended, been signed out or been closed by demo mode. */
export function stillOpen(s: Session): boolean {
  return !publicDemo() && s.exp > Date.now() && open.has(s.sid);
}

export function accounts() {
  return {
    issuer: issuersPublic().map((i) => ({ id: i.id, name: i.name })),
    reviewer: REVIEWERS,
  };
}

export async function signIn(role: Role, id: string, passcode: string): Promise<Session> {
  if (publicDemo()) throw new HttpError(403, DEMO_OFF);
  if (weakPasscodeBlocked()) throw new HttpError(403, "sign-in is off until the operator sets a passcode of 12 or more characters");
  if (!safeEqual(passcode, demoPasscode())) throw new WrongPasscode();
  const acct = role === "issuer" || role === "reviewer" ? accounts()[role].find((a) => a.id === id) : undefined;
  if (!acct) throw new HttpError(400, "unknown account");
  const s: Session = { role, id, name: acct.name, exp: Date.now() + 8 * 3600_000, sid: randomId("s", 16) };
  for (const [k, exp] of open) if (exp <= Date.now()) open.delete(k);
  if (open.size >= MAX_SESSIONS) open.delete(open.keys().next().value!);
  open.set(s.sid, s.exp);
  const payload = Buffer.from(JSON.stringify(s)).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${hmac(secret(), payload)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 3600,
  });
  return s;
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
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    return stillOpen(s) ? s : null;
  } catch {
    return null;
  }
}

/** What the browser needs to know. The session id stays on the server and in the cookie. */
export function publicSession(s: Session | null): Omit<Session, "sid"> | null {
  return s && { role: s.role, id: s.id, name: s.name, exp: s.exp };
}

export const DEMO_OFF = "This is a public demo. Staff tools, posting and paid services are switched off.";

/** Stops a route in the public demo. */
export function notInPublicDemo(): void {
  if (publicDemo()) throw new HttpError(403, DEMO_OFF);
}

export async function requireRole(role: Role): Promise<Session> {
  notInPublicDemo();
  const s = await session();
  if (!s || s.role !== role) throw new HttpError(401, `sign in as ${role === "issuer" ? "an issuer" : "a fact-checker"} first`);
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export class WrongPasscode extends HttpError {
  constructor() {
    super(401, "wrong passcode");
  }
}
