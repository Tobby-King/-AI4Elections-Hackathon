import { smsReply } from "@/lib/channels";
import { checkCallback } from "@/lib/callback-auth";
import { globalLimit, parseForm, parseJson, rateLimit, readBytes, route, whole } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * SMS gateway callback. Accepts Africa's Talking form posts (from, to, text) or JSON.
 * The call must be signed (see src/lib/callback-auth.ts). The reply is returned
 * in the body; the sender's number is ignored. The in-app simulator uses /api/phone.
 *
 * Limits: the gateway sends every call from one address, so a small limit per
 * address would cap all SMS users together, and anyone could use it up with
 * junk. Unsigned and failed calls get the small per-address limit; calls with a
 * good signature only a large limit shared by everyone.
 */
export const POST = route(async (req: Request) => {
  const signed = req.headers.has("x-tabbat-signature");
  if (!signed) rateLimit(req, 30);
  const bytes = await readBytes(req);
  try {
    checkCallback(req, new TextDecoder().decode(bytes));
  } catch (e) {
    if (signed) rateLimit(req, 30);
    throw e;
  }
  if (signed) globalLimit("sms-gateway", 600);
  const ct = req.headers.get("content-type") ?? "";
  let text = "";
  let lang: Lang | undefined;
  if (ct.includes("application/json")) {
    const b = parseJson<{ text?: string; lang?: Lang }>(new TextDecoder().decode(bytes));
    text = whole(b.text);
    lang = b.lang && LANGS.includes(b.lang) ? b.lang : undefined;
  } else {
    text = whole((await parseForm(bytes, ct)).get("text"));
  }
  return { reply: await smsReply(text, lang) };
});
