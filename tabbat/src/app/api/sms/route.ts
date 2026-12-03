import { smsReply } from "@/lib/channels";
import { body, formBody, rateLimit, route, str } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * SMS webhook. Accepts Africa's Talking form posts (from, to, text) or JSON.
 * The sandbox reply is returned in the body; the sender's number is ignored.
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 30);
  const ct = req.headers.get("content-type") ?? "";
  let text = "";
  let lang: Lang | undefined;
  if (ct.includes("application/json")) {
    const b = await body<{ text?: string; lang?: Lang }>(req);
    text = str(b.text);
    lang = b.lang && LANGS.includes(b.lang) ? b.lang : undefined;
  } else {
    text = str((await formBody(req)).get("text"));
  }
  return { reply: await smsReply(text.slice(0, 1600), lang) };
});
