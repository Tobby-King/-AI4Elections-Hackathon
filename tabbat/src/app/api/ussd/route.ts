import { ussdReply } from "@/lib/channels";
import { rateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Africa's Talking USSD callback: form fields sessionId, serviceCode, phoneNumber, text. Plain-text reply. */
export async function POST(req: Request) {
  try {
    rateLimit(req, 60);
    const ct = req.headers.get("content-type") ?? "";
    const text = ct.includes("application/json") ? String(((await req.json()) as { text?: string }).text ?? "") : String((await req.formData()).get("text") ?? "");
    return new Response(await ussdReply(text.slice(0, 200)), { headers: { "content-type": "text/plain; charset=utf-8" } });
  } catch {
    return new Response("END Tabbat is busy, please try again.", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}
