import { synthesize } from "@/lib/tts";
import { body, checkOrigin, globalLimit, rateLimit, safeError, str } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Speech for the read-aloud feature. 503 tells the client to fall back to the browser voice. */
export async function POST(req: Request) {
  let b: { text?: string; voice?: string; speed?: number };
  try {
    checkOrigin(req);
    rateLimit(req, 30);
    globalLimit("tts", 120);
    b = await body(req);
  } catch (e) {
    const { status, message } = safeError(e);
    return new Response(message, { status });
  }
  const text = str(b.text).trim();
  if (!text) return new Response("no text", { status: 400 });
  const res = await synthesize(text, str(b.voice, 40), Number(b.speed ?? 1));
  if (!res) return new Response("kokoro unavailable", { status: 503 });
  return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") ?? "audio/mpeg", "cache-control": "no-store" } });
}
