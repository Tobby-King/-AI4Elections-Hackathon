/**
 * Demo sign-in for issuers and fact-checkers. Sessions are HMAC-signed,
 * HttpOnly, SameSite=Strict cookies that expire after 8 hours.
 * Production would replace the shared demo passcode with per-person
 * credentials (and hardware keys for issuers); see docs/threat-model.md.
 */
import { cookies } from "next/headers";
import { hmac, safeEqual } from "./crypto";
import { db, issuersPublic } from "./tabbat";

export type Role = "issuer" | "reviewer";
export interface Session {
  role: Role;
  id: string;
  name: string;
  exp: number;
}

const COOKIE = "tabbat_session";

export const REVIEWERS = [
  { id: "reviewer-amina", name: "Amina (fact-checker, demo)" },
  { id: "reviewer-tunde", name: "Tunde (fact-checker, demo)" },
];

export function demoPasscode(): string {
  return process.env.TABBAT_DEMO_PASSCODE || "tabbat-demo";
}

function secret(): string {
  return db().keys.sessionSecret;
}

export function accounts() {
  return {
    issuer: issuersPublic().map((i) => ({ id: i.id, name: i.name })),
    reviewer: REVIEWERS,
  };
}

export async function signIn(role: Role, id: string, passcode: string): Promise<Session> {
  if (!safeEqual(passcode, demoPasscode())) throw new Error("wrong passcode");
  const acct = accounts()[role]?.find((a) => a.id === id);
  if (!acct) throw new Error("unknown account");
  const s: Session = { role, id, name: acct.name, exp: Date.now() + 8 * 3600_000 };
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
  (await cookies()).delete(COOKIE);
}

export async function session(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig || !safeEqual(sig, hmac(secret(), payload))) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export async function requireRole(role: Role): Promise<Session> {
  const s = await session();
  if (!s || s.role !== role) throw new HttpError(401, `sign in as ${role === "issuer" ? "an issuer" : "a fact-checker"} first`);
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
