import * as T from "@/lib/tabbat";
import { body, rateLimit, route, whole } from "@/lib/http";
import { isBlank } from "@/lib/message";
import { LANGS, type Channel, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  rateLimit(req);
  const b = await body<{ text?: string; lang?: Lang; channel?: Channel; rerender?: boolean; ticket?: string }>(req);
  const text = whole(b.text).trim();
  if (isBlank(text)) throw new Error("paste or forward a message to check");
  const lang = b.lang && LANGS.includes(b.lang) ? b.lang : undefined;
  const channel: Channel = b.channel === "telegram" ? "telegram" : "web";
  const ticket = typeof b.ticket === "string" && /^TQ-[0-9A-Z]{4}$/.test(b.ticket) ? b.ticket : undefined;
  return T.verify(text, { lang, channel, rerender: b.rerender ? { ticket } : undefined });
});
