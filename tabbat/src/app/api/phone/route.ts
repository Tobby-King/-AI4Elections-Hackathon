import { smsReply, ussdReply } from "@/lib/channels";
import { body, rateLimit, route, whole } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * The basic-phone simulator on the /phone page. It gives the same answers as
 * the SMS and USSD callbacks, but it is a web page like /check, so it needs no
 * gateway signature. Body: { channel: "sms" | "ussd", text, lang? }.
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 30);
  const b = await body<{ channel?: string; text?: string; lang?: Lang }>(req);
  const text = whole(b.text);
  if (b.channel === "ussd") return { reply: await ussdReply(text).catch(() => "END Tabbat is busy, please try again.") };
  if (b.channel !== "sms") throw new Error("channel must be sms or ussd");
  return { reply: await smsReply(text, b.lang && LANGS.includes(b.lang) ? b.lang : undefined) };
});
