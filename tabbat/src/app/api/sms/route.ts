import { smsReply } from "@/lib/channels";
import { checkCallback } from "@/lib/callback-auth";
import { parseForm, parseJson, rateLimit, readBytes, route, whole } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * SMS gateway callback. Accepts Africa's Talking form posts (from, to, text) or JSON.
 * The call must be signed (see src/lib/callback-auth.ts). The reply is returned
 * in the body; the sender's number is ignored. The in-app simulator uses /api/phone.
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 30);
  const bytes = await readBytes(req);
  checkCallback(req, new TextDecoder().decode(bytes));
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
