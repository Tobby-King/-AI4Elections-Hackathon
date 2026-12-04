import * as T from "@/lib/tabbat";
import { notInPublicDemo } from "@/lib/auth";
import { body, rateLimit, route, str, whole } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => T.xFeed());
/** New synthetic post or reply. Mentioning @TabbatCheck makes Tabbat answer in the thread. */
export const POST = route(async (req: Request) => {
  // Posts are seen by everyone, so strangers cannot add them in the public demo.
  notInPublicDemo();
  rateLimit(req, 20);
  const b = await body<{ text: string; replyTo?: string }>(req);
  const text = whole(b.text).trim();
  if (!text) throw new Error("write something to post");
  return T.xCreatePost(text, { replyTo: str(b.replyTo, 40) || undefined });
});
