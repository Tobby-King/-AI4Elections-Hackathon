import { rateLimit, safeError } from "@/lib/http";
import { listVoices } from "@/lib/tts";

export const dynamic = "force-dynamic";

/** Kokoro voices, or { available: false } so the client uses the browser voice. */
export async function GET(req: Request) {
  try {
    rateLimit(req, 60);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: message }, { status });
  }
  return Response.json(await listVoices());
}
