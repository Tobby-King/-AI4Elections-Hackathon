import { ussdReply } from "@/lib/channels";
import { body, checkOrigin, formBody, rateLimit, str } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Africa's Talking USSD callback: form fields sessionId, serviceCode, phoneNumber, text. Plain-text reply. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    rateLimit(req, 60);
    const ct = req.headers.get("content-type") ?? "";
    const text = ct.includes("application/json") ? str((await body<{ text?: string }>(req)).text) : str((await formBody(req)).get("text"));
    return new Response(await ussdReply(text.slice(0, 200)), { headers: { "content-type": "text/plain; charset=utf-8" } });
  } catch {
    return new Response("END Tabbat is busy, please try again.", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}
