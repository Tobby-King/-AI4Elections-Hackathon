/**
 * Two-step sign-in: a password plus a 6-digit code from an authenticator app
 * (TOTP, see totp.ts), or a one-time recovery code.
 *
 * - Anyone can turn it on for their own account. Once on, sign-in needs a code.
 * - With TABBAT_REQUIRE_2FA=true, approvers, issuers and admins must turn it on:
 *   until they do, their account can sign in and set it up, but every
 *   approver, issuer and admin tool answers 403. Off by default, so the local
 *   demo works without a phone. The public demo has no staff sign-in at all.
 * - Codes are refused after 5 wrong tries for one account in 15 minutes, on
 *   top of the per-caller and overall sign-in limits in http.ts.
 * - A code that was used once cannot be used again (the step is remembered).
 * - Recovery codes are stored only as SHA-256 hashes and work once each.
 * - The secret is stored with the password hash in keys.db, encrypted with
 *   TABBAT_KEY_ENCRYPTION_KEY when that is set. It never leaves the server
 *   after setup.
 */
import { findUser, type StaffRole, type StaffUser } from "./accounts";
import { db, logAudit } from "./tabbat";
import { checkTotp, hashRecoveryCode, newRecoveryCodes, newSecret, otpauthUri } from "./totp";
import { safeEqual } from "./crypto";

/** Roles that must have two-step sign-in when TABBAT_REQUIRE_2FA=true. */
export const TWO_STEP_ROLES: StaffRole[] = ["approver", "issuer", "admin"];

export function twoStepRequired(): boolean {
  return ["true", "1", "yes", "on"].includes((process.env.TABBAT_REQUIRE_2FA ?? "").trim().toLowerCase());
}

/** True when this person must set up two-step sign-in before using their approver, issuer or admin tools. */
export function mustEnrol(u: Pick<StaffUser, "roles" | "totp">): boolean {
  return twoStepRequired() && !u.totp && u.roles.some((r) => TWO_STEP_ROLES.includes(r));
}

// Wrong codes per account, in memory (like the other sign-in limits).
const WINDOW_MS = 15 * 60_000;
export const MAX_CODE_FAILS = 5;
const g = globalThis as unknown as { __tabbatCodeFails?: Map<string, number[]> };
const fails: Map<string, number[]> = (g.__tabbatCodeFails ??= new Map());
const recent = (uid: string, now: number): number[] => (fails.get(uid) ?? []).filter((t: number) => now - t < WINDOW_MS);

export class CodeNeeded extends Error {}
export class WrongCode extends Error {}
export class TooManyCodes extends Error {}

/**
 * Checks the second step for an account that has it on. Throws CodeNeeded
 * when no code was sent, WrongCode when it does not match, and TooManyCodes
 * after 5 wrong codes in 15 minutes. A used recovery code is removed.
 */
export function checkSecondStep(u: StaffUser, code: string | undefined, now = Date.now()): "totp" | "recovery" {
  if (!u.totp) return "totp";
  if (recent(u.id, now).length >= MAX_CODE_FAILS) throw new TooManyCodes();
  const c = (code ?? "").trim();
  if (!c) throw new CodeNeeded();
  const step = checkTotp(u.totp.secret, c, now, u.totp.lastStep ?? -1);
  if (step !== null) {
    u.totp.lastStep = step;
    fails.delete(u.id);
    db().save();
    return "totp";
  }
  // A recovery code: longer than 6 digits. Compared hash to hash; each works once.
  if (c.replace(/[^a-z2-7]/gi, "").length >= 16) {
    const h = hashRecoveryCode(c);
    const i = u.totp.recovery.findIndex((x) => safeEqual(x, h));
    if (i >= 0) {
      u.totp.recovery.splice(i, 1);
      fails.delete(u.id);
      logAudit(u.id, "user.2fa.recovery", u.id, `${u.username}: recovery code used, ${u.totp.recovery.length} left`);
      return "recovery";
    }
  }
  fails.set(u.id, [...recent(u.id, now), now]);
  if (fails.size > 2000) fails.delete(fails.keys().next().value!);
  throw new WrongCode();
}

/** Test helper. */
export function resetCodeFails(): void {
  fails.clear();
}

export function twoStepStatus(uid: string) {
  const u = findUser(uid);
  if (!u) throw new Error("account not found");
  return { enabled: Boolean(u.totp), recoveryLeft: u.totp?.recovery.length ?? 0, required: mustEnrol(u) || (twoStepRequired() && u.roles.some((r) => TWO_STEP_ROLES.includes(r))), settingUp: Boolean(u.totpPending) };
}

/** Starts setup: a new secret, kept aside until the person types a code from it. */
export function startTwoStep(uid: string): { secret: string; uri: string } {
  const u = findUser(uid);
  if (!u) throw new Error("account not found");
  if (u.totp) throw new Error("two-step sign-in is already on. Turn it off first to move to a new phone.");
  const secret = newSecret();
  u.totpPending = { secret, at: new Date().toISOString() };
  db().save();
  return { secret, uri: otpauthUri(u.username, secret) };
}

/** Finishes setup with a first code. Returns the recovery codes: shown once, then only their hashes are kept. */
export function confirmTwoStep(uid: string, code: string, now = Date.now()): { recoveryCodes: string[] } {
  const u = findUser(uid);
  if (!u) throw new Error("account not found");
  const p = u.totpPending;
  if (!p || now - Date.parse(p.at) > 15 * 60_000) throw new Error("start setup again: the setup ran out after 15 minutes");
  if (recent(u.id, now).length >= MAX_CODE_FAILS) throw new TooManyCodes();
  const step = checkTotp(p.secret, code, now);
  if (step === null) {
    fails.set(u.id, [...recent(u.id, now), now]);
    throw new WrongCode();
  }
  const codes = newRecoveryCodes();
  u.totp = { secret: p.secret, enabledAt: new Date(now).toISOString(), recovery: codes.map(hashRecoveryCode), lastStep: step };
  delete u.totpPending;
  logAudit(u.id, "user.2fa.on", u.id, u.username);
  return { recoveryCodes: codes };
}

/** Turns it off with a current code (or a recovery code). Refused while it is required for this person's roles. */
export function disableTwoStep(uid: string, code: string, now = Date.now()): void {
  const u = findUser(uid);
  if (!u?.totp) throw new Error("two-step sign-in is not on");
  if (twoStepRequired() && u.roles.some((r) => TWO_STEP_ROLES.includes(r))) throw new Error("two-step sign-in is required for your roles. An admin can reset it if you lost your phone.");
  checkSecondStep(u, code, now);
  delete u.totp;
  logAudit(u.id, "user.2fa.off", u.id, u.username);
}

