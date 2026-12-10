/**
 * Checks that an SMS or USSD callback really came from our gateway.
 *
 * The gateway (or a small signing proxy in front of it) shares a secret with
 * Tabbat, TABBAT_CALLBACK_SECRET. Each call carries three headers:
 *   X-Tabbat-Timestamp: seconds since 1970 (Unix time)
 *   X-Tabbat-Nonce: 8 to 64 random letters, digits, "-" or "_", new for every call
 *   X-Tabbat-Signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<nonce>.<raw body>">
 * HMAC is a keyed hash: only someone with the secret can make it.
 * Calls older or newer than 5 minutes are refused, and each nonce works
 * once, so a copied call cannot be sent again.
 *
 * Unsigned calls are refused. For local testing only, set
 * TABBAT_ALLOW_UNSIGNED_CALLBACKS=true; it has no effect in production.
 * The in-app phone simulator does not need it: it uses /api/phone.
 */
import { createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "./crypto";
import { HttpError } from "./auth";

export const WINDOW_SECONDS = 300;
const MIN_SECRET = 16;
const MAX_SEEN = 10_000;

const g = globalThis as unknown as { __tabbatCallbackSeen?: Map<string, number> };
const seen = (g.__tabbatCallbackSeen ??= new Map());

/** True when unsigned callbacks are allowed: only by explicit choice, and never in production. */
export function unsignedAllowed(): boolean {
  return process.env.TABBAT_ALLOW_UNSIGNED_CALLBACKS === "true" && process.env.NODE_ENV !== "production";
}

function secret(): string | null {
  const s = process.env.TABBAT_CALLBACK_SECRET ?? "";
  return s.length >= MIN_SECRET ? s : null;
}

export function callbacksReady(): boolean {
  return Boolean(secret()) || unsignedAllowed();
}

/** The headers a gateway must send. Used by tests and by anyone writing a signing proxy. */
export function signCallback(key: string, rawBody: string, now = Date.now(), nonce = randomBytes(12).toString("base64url")): Record<string, string> {
  const t = String(Math.floor(now / 1000));
  const mac = createHmac("sha256", key).update(`${t}.${nonce}.${rawBody}`, "utf8").digest("hex");
  return { "x-tabbat-timestamp": t, "x-tabbat-nonce": nonce, "x-tabbat-signature": `sha256=${mac}` };
}

/** Throws unless the call is signed, fresh and new. Read the body (with a size limit) first. */
export function checkCallback(req: Request, rawBody: string, now = Date.now()): void {
  const key = secret();
  const h = (n: string) => req.headers.get(n);
  const [t, nonce, sig] = [h("x-tabbat-timestamp"), h("x-tabbat-nonce"), h("x-tabbat-signature")];
  if (!t && !nonce && !sig && unsignedAllowed()) return;
  if (!key) throw new HttpError(503, "callbacks are not set up: set TABBAT_CALLBACK_SECRET (16 or more characters)");
  if (!t || !nonce || !sig || !/^\d{1,12}$/.test(t) || !/^[\w-]{8,64}$/.test(nonce)) throw new HttpError(401, "unsigned callback");
  if (Math.abs(now / 1000 - Number(t)) > WINDOW_SECONDS) throw new HttpError(401, "callback too old or from the future");
  if (!safeEqual(sig, signCallback(key, rawBody, Number(t) * 1000, nonce)["x-tabbat-signature"])) throw new HttpError(401, "bad callback signature");
  for (const [k, at] of seen) if (now - at > WINDOW_SECONDS * 2000) seen.delete(k);
  if (seen.has(nonce)) throw new HttpError(409, "callback already received");
  seen.set(nonce, now);
  if (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value!);
}

/** Test helper. */
export function resetCallbackMemory(): void {
  seen.clear();
}
