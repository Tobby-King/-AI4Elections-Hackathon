import { timingSafeEqual } from "node:crypto";

/** The browser collector authenticates with MONITOR_WORKER_SECRET (16+ characters). */
export function workerAuthorized(req: Request): boolean {
  const secret = process.env.MONITOR_WORKER_SECRET;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || secret.length < 16 || !got) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

