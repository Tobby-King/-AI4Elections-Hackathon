import { ussdReply } from "@/lib/channels";
import { checkCallback } from "@/lib/callback-auth";
import { HttpError } from "@/lib/auth";
import { checkOrigin, globalLimit, parseForm, parseJson, rateLimit, readBytes, whole } from "@/lib/http";

export const dynamic = "force-dynamic";

const plain = (text: string, status = 200) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Africa's Talking USSD callback: form fields sessionId, serviceCode, phoneNumber, text. Plain-text reply.
 * The call must be signed (see src/lib/callback-auth.ts). The in-app simulator uses /api/phone.
 * Limits as for /api/sms: unsigned and failed calls get a small limit per
 * address; calls with a good signature only a large limit shared by everyone.
 */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const signed = req.headers.has("x-tabbat-signature");
    if (!signed) rateLimit(req, 60);
    const bytes = await readBytes(req);
    try {
      checkCallback(req, new TextDecoder().decode(bytes));
    } catch (e) {
      if (signed) rateLimit(req, 60);
      if (e instanceof HttpError) return plain(`END ${e.message}`, e.status);
      throw e;
    }
    if (signed) globalLimit("ussd-gateway", 1200);
    const ct = req.headers.get("content-type") ?? "";
    const text = ct.includes("application/json") ? whole(parseJson<{ text?: string }>(new TextDecoder().decode(bytes)).text) : whole((await parseForm(bytes, ct)).get("text"));
    return plain(await ussdReply(text));
  } catch {
    return plain("END Tabbat is busy, please try again.");
  }
}
