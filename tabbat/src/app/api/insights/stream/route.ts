import { streamAnswer } from "@/lib/insights";
import { rateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Generative answer as newline-delimited JSON, streamed while it is planned and computed. */
export async function POST(req: Request) {
  try {
    rateLimit(req, 20);
  } catch {
    return Response.json({ error: "You're asking very quickly. Please wait a moment and try again." }, { status: 429 });
  }
  const { question, lang, regenerate } = (await req.json().catch(() => ({}))) as { question?: string; lang?: string; regenerate?: boolean };
  const q = String(question ?? "").trim();
  if (!q) return Response.json({ error: "Type or say a question first." }, { status: 400 });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: object) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        const safeLang = ["en", "pcm", "ha", "yo", "ig"].includes(String(lang)) ? String(lang) : undefined;
        await streamAnswer(q, emit, safeLang, { regenerate: regenerate === true });
      } catch (e) {
        console.error("insights stream failed", e);
        emit({ type: "error", text: "Something went wrong while building this answer. Please try again." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
