import { synthesize } from "@/lib/tts";
import { rateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Speech for the read-aloud feature. 503 tells the client to fall back to the browser voice. */
export async function POST(req: Request) {
  try {
    rateLimit(req, 30);
  } catch {
    return new Response("too many requests", { status: 429 });
  }
  const b = (await req.json().catch(() => ({}))) as { text?: string; voice?: string; speed?: number };
  const text = String(b.text ?? "").trim();
  if (!text) return new Response("no text", { status: 400 });
  const res = await synthesize(text, String(b.voice ?? ""), Number(b.speed ?? 1));
  if (!res) return new Response("kokoro unavailable", { status: 503 });
  return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") ?? "audio/mpeg", "cache-control": "no-store" } });
}
