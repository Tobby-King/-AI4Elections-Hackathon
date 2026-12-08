import * as T from "@/lib/tabbat";
import { rateLimit, safeError } from "@/lib/http";
import { listVoices } from "@/lib/tts";

export const dynamic = "force-dynamic";

/** Liveness for Docker and load balancers. Never exposes secrets. */
export async function GET(req: Request) {
  try {
    rateLimit(req, 120);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ ok: false, error: message }, { status });
  }
  let chain: ReturnType<typeof T.chainReport>;
  try {
    chain = T.chainReport();
  } catch (e) {
    const { message } = safeError(e);
    return Response.json({ ok: false, error: message }, { status: 503 });
  }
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
