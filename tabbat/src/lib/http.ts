import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { HttpError } from "./auth";
import { isDataError, isTooLong } from "./message";
import { TwoPersonError } from "./two-person";

/**
 * Wraps a route handler: blocks other websites from sending changes, returns
 * JSON errors, and never leaks file paths, stack traces or library messages.
 */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      const req = args[0] as Request | undefined;
      if (req?.method) checkOrigin(req);
      const out = await fn(...args);
      return out instanceof Response ? out : NextResponse.json(out, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      const { status, message } = safeError(e);
      return NextResponse.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
    }
  };
}

/** What may be told to the caller. Only messages written for people pass through. */
export function safeError(e: unknown): { status: number; message: string } {
  if (e instanceof HttpError || e instanceof TwoPersonError) return { status: e.status, message: e.message };
  if (isTooLong(e)) return { status: 413, message: (e as Error).message };
  if (isDataError(e)) return { status: 503, message: (e as Error).message };
  // Plain `new Error("...")` is how the app words its own refusals. TypeError, file and network errors are not.
  const written = e instanceof Error && e.constructor === Error && !("code" in e) && !("cause" in e && e.cause);
  if (written) return { status: 400, message: (e as Error).message.slice(0, 300) };
  console.error("[tabbat] request failed:", e instanceof Error ? e.name : typeof e);
  return { status: 400, message: "request failed" };
}

/**
 * Refuses changes sent by another website. Browsers add these headers and web
 * pages cannot remove them. Servers (SMS gateway, pollers) send neither.
 * If a proxy changes the Host header, set TABBAT_PUBLIC_URL to the public address.
 */
export function checkOrigin(req: Request): void {
  if (/^(GET|HEAD|OPTIONS)$/.test(req.method)) return;
  const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") throw new HttpError(403, "requests from other sites are not allowed");
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = (u: string) => {
    try {
      return new URL(u).host;
    } catch {
      return "";
    }
  };
  const ours = [req.headers.get("host"), req.headers.get("x-forwarded-host"), host(process.env.TABBAT_PUBLIC_URL ?? "")].filter(Boolean);
  if (!ours.includes(host(origin))) throw new HttpError(403, "requests from other sites are not allowed");
}

// ---------------------------------------------------------------------------
// Reading request bodies. Counts real bytes: a caller can leave out content-length.

const MAX_BODY = 64_000;

export async function readBytes(req: Request, max = MAX_BODY): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new HttpError(413, "request too large");
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => undefined);
      throw new HttpError(413, "request too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

export async function readText(req: Request, max = MAX_BODY): Promise<string> {
  return new TextDecoder().decode(await readBytes(req, max));
}

/** Reads a JSON object, up to `max` bytes. */
export async function body<T>(req: Request, max = MAX_BODY): Promise<T> {
  return parseJson<T>(await readText(req, max));
}

/** A JSON object from text already read. */
export function parseJson<T>(text: string): T {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new HttpError(400, "invalid JSON");
  return v as T;
}

/** Reads a form post (how SMS and USSD gateways call back), up to `max` bytes. */
export async function formBody(req: Request, max = MAX_BODY): Promise<FormData> {
  return parseForm(await readBytes(req, max), req.headers.get("content-type") ?? "");
}

/** A form from bytes already read. */
export async function parseForm(bytes: Uint8Array<ArrayBuffer>, contentType: string): Promise<FormData> {
  try {
    return await new Response(bytes, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new HttpError(400, "invalid form");
  }
}

/** Text to check, whole. It must never be cut: the missing part could change the answer. */
export const whole = (v: unknown): string => (typeof v === "string" ? v : "");

/** Any value as text: anything that is not a string becomes "". */
export const str = (v: unknown, max = 10_000): string => (typeof v === "string" ? v.slice(0, max) : "");

// ---------------------------------------------------------------------------
// Rate limits. Token buckets keyed by a salted hash, so no address is held in
// memory. The oldest bucket goes first when full, never all of them at once.

const MAX_BUCKETS = 10_000;
type Limits = { salt: string; buckets: Map<string, { tokens: number; at: number }>; fails: Map<string, number[]> };
const g = globalThis as unknown as { __tabbatLimits?: Limits };
const limits = (g.__tabbatLimits ??= { salt: randomBytes(16).toString("hex"), buckets: new Map(), fails: new Map() });

const hashed = (s: string) => createHash("sha256").update(limits.salt + s).digest("base64url").slice(0, 16);

/** Takes one token. False when the caller has none left. */
export function takeToken(name: string, perMinute: number, now = Date.now()): boolean {
  const key = hashed(`${perMinute}|${name}`);
  const b = limits.buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  const ok = b.tokens >= 1;
  if (ok) b.tokens -= 1;
  limits.buckets.delete(key);
  limits.buckets.set(key, b);
  if (limits.buckets.size > MAX_BUCKETS) limits.buckets.delete(limits.buckets.keys().next().value!);
  return ok;
}

export const bucketCount = () => limits.buckets.size;

/**
 * Who is calling. Anyone can write an X-Forwarded-For header, so it is trusted
 * only as far as TABBAT_TRUSTED_PROXY_HOPS says: the number of our own proxies
 * in front of the app (1 for Caddy). Each adds one address at the end. With no
 * proxy set, every caller shares one limit, which cannot be dodged.
 */
export function clientKey(req: Request): string {
  const hops = Math.min(5, Math.max(0, Math.floor(Number(process.env.TABBAT_TRUSTED_PROXY_HOPS ?? 0)) || 0));
  if (!hops) return "shared";
  const list = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  let ip = list.at(-hops) ?? "";
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));
  ip = ip.replace(/^\[(.*)\](:\d+)?$/, "$1").replace(/^::ffff:(?=\d+\.)/i, "");
  if (!isIP(ip)) return "shared";
  // One home or phone usually holds a whole IPv6 /64, so that counts as one caller.
  if (isIP(ip) === 6) {
    const [head, tail = ""] = ip.toLowerCase().split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    const full = ip.includes("::") ? [...h, ...new Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
    return full.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":");
  }
  return ip;
}

/** Per-caller limit. Routes with the same scope and rate share it; others are separate. */
export function rateLimit(req: Request, perMinute = 60, scope?: string): void {
  const name = scope ?? new URL(req.url).pathname.split("/").slice(0, 3).join("/");
  if (!takeToken(`${name}|${clientKey(req)}`, perMinute)) throw new HttpError(429, "too many checks, please wait a moment");
}

/** One limit for everybody together. Caps what the AI and voice services can be made to do. */
export function globalLimit(name: string, perMinute: number): void {
  if (!takeToken(`all|${name}`, perMinute)) throw new HttpError(429, "Tabbat is busy, please wait a moment");
}

// Wrong passwords: 10 from one caller, or 200 from everyone, in 15 minutes.
const WINDOW = 15 * 60_000;
const FAILS_EACH = 10;
const FAILS_ALL = 200;

function recentFails(key: string, now: number): number[] {
  const list = (limits.fails.get(key) ?? []).filter((t: number) => now - t < WINDOW);
  if (list.length) limits.fails.set(key, list);
  else limits.fails.delete(key);
  return list;
}

export function checkSignInAllowed(req: Request, now = Date.now()): void {
  if (recentFails(hashed(clientKey(req)), now).length >= FAILS_EACH || recentFails("all", now).length >= FAILS_ALL)
    throw new HttpError(429, "too many wrong passwords, try again in 15 minutes");
}

export function recordSignInFailure(req: Request, now = Date.now()): void {
  for (const key of [hashed(clientKey(req)), "all"]) limits.fails.set(key, [...recentFails(key, now), now].slice(-FAILS_ALL));
  if (limits.fails.size > MAX_BUCKETS) for (const k of limits.fails.keys()) if (k !== "all") { limits.fails.delete(k); break; }
}

export function clearSignInFailures(req: Request): void {
  limits.fails.delete(hashed(clientKey(req)));
}

/** Test helper: forget every limit. */
export function resetLimits(): void {
  limits.buckets.clear();
  limits.fails.clear();
}
