import { readFile } from "node:fs/promises";
import path from "node:path";
import { HttpError, requireRole } from "@/lib/auth";
import { imagesDir } from "@/lib/monitor/images";

export const dynamic = "force-dynamic";
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

/** Saved evidence images (profile pictures, post images, screenshots). Staff only. */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  try {
    await requireRole("reviewer");
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 401;
    return new Response(status === 401 ? "unauthorized" : "not allowed", { status });
  }
  const file = (await ctx.params).file;
  const m = file.match(/^((?:shot_)?[a-f0-9]{24})\.(jpg|png|webp|gif)$/);
  if (!m) return new Response("not found", { status: 404 });
  try {
    const buf = await readFile(path.join(imagesDir(), file));
    return new Response(new Uint8Array(buf), { headers: { "content-type": TYPES[m[2]], "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
  } catch {
    return new Response("not found", { status: 404 });
  }
}
