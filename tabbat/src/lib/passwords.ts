/**
 * Password hashing for staff accounts.
 *
 * scrypt (from node:crypto): a slow, memory-hungry hash, so a stolen copy of
 * the hashes is costly to guess at. Each password gets its own random salt
 * (extra random bytes mixed in), so two people with the same password get
 * different hashes. Checking compares in constant time.
 *
 * Stored form: scrypt$<N>$<r>$<p>$<salt, base64>$<hash, base64>
 * The settings are stored with each hash, so they can be raised later
 * without breaking old ones.
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (pw: string, salt: Buffer, len: number, o: ScryptOptions) =>
  new Promise<Buffer>((ok, fail) => scryptCb(pw, salt, len, o, (e, key) => (e ? fail(e) : ok(key))));

/** N = 2^15, r = 8, p = 1: about 32 MB and a few tens of milliseconds per check. */
const COST = { N: 1 << 15, r: 8, p: 1 };
const KEY_LEN = 32;
const SALT_LEN = 16;

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;

/** Why a new password is not allowed, or null when it is fine. */
export function passwordProblem(pw: string): string | null {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `the password must have ${MIN_PASSWORD} or more characters`;
  if (pw.length > MAX_PASSWORD) return `the password must have ${MAX_PASSWORD} characters or fewer`;
  if (new Set(pw).size < 5) return "the password repeats too few characters";
  return null;
}

const maxmem = (N: number, r: number) => 128 * N * r * 2;

export async function hashPassword(pw: string): Promise<string> {
  const problem = passwordProblem(pw);
  if (problem) throw new Error(problem);
  const salt = randomBytes(SALT_LEN);
  const key = await scrypt(pw.normalize("NFC"), salt, KEY_LEN, { ...COST, maxmem: maxmem(COST.N, COST.r) });
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

/** True only when `pw` matches. A damaged or unknown stored form never matches. */
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const parts = typeof stored === "string" ? stored.split("$") : [];
  if (parts.length !== 6 || parts[0] !== "scrypt" || typeof pw !== "string" || pw.length > MAX_PASSWORD) return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  // Refuse settings that are too weak, or so large that checking would stall the server.
  if (![N, r, p].every(Number.isInteger) || N < 1 << 14 || N > 1 << 20 || (N & (N - 1)) !== 0 || r < 8 || r > 32 || p < 1 || p > 4) return false;
  const salt = Buffer.from(parts[4], "base64");
  const want = Buffer.from(parts[5], "base64");
  if (salt.length < SALT_LEN || want.length < KEY_LEN) return false;
  const got = await scrypt(pw.normalize("NFC"), salt, want.length, { N, r, p, maxmem: maxmem(N, r) });
  return timingSafeEqual(got, want);
}

/** A hash of a random password. Checked against when the username is unknown, so both take the same time. */
let decoy: Promise<string> | undefined;
export function decoyHash(): Promise<string> {
  return (decoy ??= hashPassword(randomBytes(24).toString("base64url")));
}
