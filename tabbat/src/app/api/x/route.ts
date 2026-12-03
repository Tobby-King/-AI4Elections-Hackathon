import * as T from "@/lib/tabbat";
import { body, rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => T.xFeed());
/** New synthetic post or reply. Mentioning @TabbatCheck makes Tabbat answer in the thread. */
export const POST = route(async (req: Request) => {
  rateLimit(req, 20);
  const b = await body<{ text: string; replyTo?: string }>(req);
  const text = String(b.text ?? "").trim();
  if (!text) throw new Error("write something to post");
  return T.xCreatePost(text, { replyTo: b.replyTo || undefined });
});
