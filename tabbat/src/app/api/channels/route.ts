import { whatsappConfig } from "@/lib/whatsapp";
import { xLiveStatus } from "@/lib/x-live";

export const dynamic = "force-dynamic";

/** Which channels are connected. Names of missing settings only; never values. */
export async function GET() {
  const wa = whatsappConfig();
  return Response.json({
    web: { ready: true },
    sms: { ready: true, note: "Africa's Talking callback at /api/sms" },
    ussd: { ready: true, note: "Africa's Talking callback at /api/ussd" },
    telegram: { ready: true, note: "Webhook at /api/telegram" },
    whatsapp: { ready: wa.ready, missing: wa.missing, webhook: "/api/whatsapp" },
    xSimulated: { ready: true },
    xLive: xLiveStatus(),
  });
}
