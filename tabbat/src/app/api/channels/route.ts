import { rateLimit, safeError } from "@/lib/http";
import { whatsappConfig } from "@/lib/whatsapp";
import { xLiveStatus } from "@/lib/x-live";

export const dynamic = "force-dynamic";

/** Which channels are connected. Names of missing settings only; never values. */
export async function GET(req: Request) {
  try {
    rateLimit(req, 60);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: message }, { status });
  }
  const wa = whatsappConfig();
  // Error text from X can hold account details, so only staff logs have it.
  const { lastError, ...x } = xLiveStatus();
  return Response.json({
    web: { ready: true },
    sms: { ready: true, note: "Africa's Talking callback at /api/sms" },
    ussd: { ready: true, note: "Africa's Talking callback at /api/ussd" },
    telegram: { ready: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET) || process.env.NODE_ENV !== "production", note: "Webhook at /api/telegram. Set TELEGRAM_WEBHOOK_SECRET" },
    whatsapp: { ready: wa.ready, missing: wa.missing, webhook: "/api/whatsapp" },
    xSimulated: { ready: true },
    xLive: { ...x, failing: Boolean(lastError) },
  });
}
