import * as T from "@/lib/tabbat";
import { listVoices } from "@/lib/tts";

export const dynamic = "force-dynamic";

/** Liveness for Docker and load balancers. Never exposes secrets. */
export async function GET() {
  const chain = T.chainReport();
  const [, tts] = await Promise.all([T.refreshLlmStatus(), listVoices()]);
  return Response.json(
    {
      ok: chain.ok,
      registryEntries: chain.checked,
      model: T.llmStatusCached().ready ? "connected" : "not connected",
      voices: tts.available ? `${tts.voices.length} available` : "device voices in use",
    },
    { status: chain.ok ? 200 : 503 },
  );
}
