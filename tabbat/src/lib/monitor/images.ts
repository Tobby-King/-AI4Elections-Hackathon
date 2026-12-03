import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import path from "node:path";
import { monitorDir } from "./store";
import type { Author, Media } from "./types";

/**
 * Keeps evidence: copies of profile pictures and post images, so a report
 * still has them after a post is deleted. Only public https images, at most
 * 3 MB, never from private network addresses.
 */
const MAX = 3 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

export function imagesDir() {
  const d = path.join(monitorDir(), "images");
  mkdirSync(d, { recursive: true });
  return d;
}

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 6) return ip === "::1" || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith("::ffff:") && privateAddress(ip.slice(7));
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

export async function safePublicUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const allowHttp = process.env.MONITOR_ALLOW_HTTP_IMAGES === "true";
  if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:")) return null;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return process.env.MONITOR_ALLOW_LOCAL_IMAGES === "true" ? u : null;
  try {
    const addrs = isIP(u.hostname) ? [{ address: u.hostname }] : await lookup(u.hostname, { all: true });
    if (addrs.some((a) => privateAddress(a.address))) return process.env.MONITOR_ALLOW_LOCAL_IMAGES === "true" ? u : null;
  } catch {
    return null;
  }
  return u;
}

/** Downloads an image and returns the saved file name, or undefined. */
export async function copyImage(raw?: string): Promise<string | undefined> {
  if (!raw) return undefined;
  const u = await safePublicUrl(raw);
  if (!u) return undefined;
  const name0 = createHash("sha256").update(u.href).digest("hex").slice(0, 24);
  for (const ext of Object.values(TYPES)) if (existsSync(path.join(imagesDir(), `${name0}.${ext}`))) return `${name0}.${ext}`;
  try {
    const res = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { "user-agent": "TabbatMonitor/1.0 (evidence copy)" } });
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!res.ok || !TYPES[type]) return undefined;
    if (Number(res.headers.get("content-length") ?? 0) > MAX) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX || buf.length < 64) return undefined;
    const file = `${name0}.${TYPES[type]}`;
    writeFileSync(path.join(imagesDir(), file), buf, { mode: 0o600 });
    return file;
  } catch {
    return undefined;
  }
}

/** Saves a screenshot the browser collector sent (base64 JPEG or PNG). */
export function saveShot(b64: string): string | undefined {
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 64 || buf.length > MAX) return undefined;
  const jpg = buf[0] === 0xff && buf[1] === 0xd8;
  const png = buf[0] === 0x89 && buf[1] === 0x50;
  if (!jpg && !png) return undefined;
  const file = `shot_${createHash("sha256").update(buf).digest("hex").slice(0, 24)}.${jpg ? "jpg" : "png"}`;
  writeFileSync(path.join(imagesDir(), file), buf, { mode: 0o600 });
  return file;
}

const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);
// Public links, or Tabbat's own generated images for the labelled sample data.
const link = (v: unknown) => (typeof v === "string" && (/^https?:\/\//.test(v) || /^\/api\/monitor\/sample\/(avatar|post)\/[a-z0-9_-]+\.svg$/.test(v)) ? v.slice(0, 600) : undefined);

export function cleanAuthor(a: unknown): Author | undefined {
  if (!a || typeof a !== "object") return undefined;
  const x = a as Record<string, unknown>;
  const out: Author = {
    name: str(x.name, 120),
    handle: str(x.handle, 80)?.replace(/^@?/, "@"),
    url: link(x.url),
    avatar: link(x.avatar),
    followers: typeof x.followers === "number" && x.followers >= 0 ? Math.round(x.followers) : undefined,
    verified: typeof x.verified === "boolean" ? x.verified : undefined,
    kind: ["person", "channel", "outlet", "page", "unknown"].includes(String(x.kind)) ? (x.kind as Author["kind"]) : undefined,
    platformId: str(x.platformId, 64),
  };
  if (out.handle === "@") out.handle = undefined;
  return out.name || out.handle || out.url ? out : undefined;
}

export function cleanMedia(m: unknown): Media[] | undefined {
  if (!Array.isArray(m)) return undefined;
  const out = m
    .slice(0, 6)
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .flatMap((x): Media[] => {
      const url = link(x.url);
      if (!url) return [];
      return [{ url, kind: (["image", "video", "link-preview"].includes(String(x.kind)) ? x.kind : "image") as Media["kind"], alt: str(x.alt, 200) }];
    });
  return out.length ? out : undefined;
}
