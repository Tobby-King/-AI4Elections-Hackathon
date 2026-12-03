import { listVoices } from "@/lib/tts";

export const dynamic = "force-dynamic";

/** Kokoro voices, or { available: false } so the client uses the browser voice. */
export async function GET() {
  return Response.json(await listVoices());
}
