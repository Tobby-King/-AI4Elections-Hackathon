import { streamAnswer } from "@/lib/insights";
import { body, checkOrigin, globalLimit, rateLimit, safeError, whole } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Generative answer as newline-delimited JSON, streamed while it is planned and computed. */
export async function POST(req: Request) {
  let b: { question?: string; lang?: string; regenerate?: boolean };
  try {
    checkOrigin(req);
    rateLimit(req, 20);
    globalLimit("insights", 120);
    b = await body(req);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: status === 429 ? "You're asking very quickly. Please wait a moment and try again." : message }, { status });
  }
  const { lang, regenerate } = b;
  const q = whole(b.question).trim();
  if (!q) return Response.json({ error: "Type or say a question first." }, { status: 400 });
  if (q.length > 2000) return Response.json({ error: "Please ask in 2,000 characters or fewer." }, { status: 413 });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: object) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        const safeLang = ["en", "pcm", "ha", "yo", "ig"].includes(String(lang)) ? String(lang) : undefined;
        await streamAnswer(q, emit, safeLang, { regenerate: regenerate === true });
      } catch (e) {
        console.error("insights stream failed:", e instanceof Error ? e.name : typeof e);
        emit({ type: "error", text: "Something went wrong while building this answer. Please try again." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
