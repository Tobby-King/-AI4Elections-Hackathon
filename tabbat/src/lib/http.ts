import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { HttpError } from "./auth";

/** Wraps a route handler: JSON errors, no stack traces leaked. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : NextResponse.json(out);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 400;
      const message = e instanceof Error ? e.message : "request failed";
      return NextResponse.json({ error: message }, { status });
    }
  };
}

export async function body<T>(req: Request): Promise<T> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 64_000) throw new HttpError(413, "request too large");
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

// Token-bucket rate limit per client, keyed by a salted hash of the address
// so no raw IP is held in memory. Protects the public verify channel from floods.
const buckets = new Map<string, { tokens: number; at: number }>();
const SALT = Math.random().toString(36);

export function rateLimit(req: Request, perMinute = 60): void {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const key = createHash("sha256").update(SALT + ip).digest("base64url").slice(0, 16);
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  if (b.tokens < 1) throw new HttpError(429, "too many checks, please wait a moment");
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 10_000) buckets.clear();
}
