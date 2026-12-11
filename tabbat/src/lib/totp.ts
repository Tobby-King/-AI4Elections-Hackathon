/**
 * Time-based one-time codes (TOTP, RFC 6238) for two-step sign-in.
 *
 * Built on node:crypto only: HMAC-SHA1 over a 30-second counter, cut to 6
 * digits (RFC 4226 "dynamic truncation"). This is what Google Authenticator,
 * Microsoft Authenticator, 1Password, Aegis and similar apps use. No outside
 * service is called.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error("not base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const STEP_SECONDS = 30;
export const DIGITS = 6;
/** Codes from one step before or after are accepted, for clocks that are a little off. */
export const WINDOW = 1;

/** The code for one 30-second step. `algo` and `digits` are here for the RFC test vectors. */
export function hotp(key: Buffer, counter: number, digits = DIGITS, algo: "sha1" | "sha256" | "sha512" = "sha1"): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac(algo, key).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const stepAt = (ms: number) => Math.floor(ms / 1000 / STEP_SECONDS);

export function totp(secretB32: string, ms = Date.now()): string {
  return hotp(base32Decode(secretB32), stepAt(ms));
}

/**
 * The step a code belongs to, or null. A code from a step at or before
 * `lastStep` is refused, so a code that was seen cannot be used twice.
 */
export function checkTotp(secretB32: string, code: string, ms = Date.now(), lastStep = -1): number | null {
  const c = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const key = base32Decode(secretB32);
  const now = stepAt(ms);
  let hit: number | null = null;
  // Every step in the window is checked, so the time taken does not show which one matched.
  for (let s = now - WINDOW; s <= now + WINDOW; s++) {
    if (timingSafeEqual(Buffer.from(hotp(key, s)), Buffer.from(c)) && s > lastStep && hit === null) hit = s;
  }
  return hit;
}

/** A new random secret: 20 bytes (160 bits), as RFC 4226 recommends. */
export const newSecret = (): string => base32Encode(randomBytes(20));

/** The link authenticator apps read (also shown as text to type in). */
export function otpauthUri(account: string, secretB32: string, issuer = "Tabbat"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// ---------------------------------------------------------------------------
// Recovery codes: for a lost phone. Each works once.

export const RECOVERY_COUNT = 10;

/** 10 random codes of 16 base32 characters (80 bits each), shown as xxxx-xxxx-xxxx-xxxx. */
export function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_COUNT }, () => base32Encode(randomBytes(10)).toLowerCase().match(/.{4}/g)!.join("-"));
}

/**
 * Stored form of a recovery code: SHA-256 of the code with dashes and case
 * removed. The codes carry 80 random bits, so a slow hash adds nothing.
 */
export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(String(code ?? "").toLowerCase().replace(/[^a-z2-7]/g, "")).digest("hex");
}
