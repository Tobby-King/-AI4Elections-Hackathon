import * as T from "@/lib/tabbat";
import { rateLimit, route } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  rateLimit(req, 30, "ticket");
  const { code } = await ctx.params;
  const l = new URL(req.url).searchParams.get("lang") as Lang;
  // The message itself is left out: codes are short enough to guess, and it is someone else's message.
  const { text: _text, ...s } = T.ticketStatus(code.slice(0, 20), LANGS.includes(l) ? l : "en");
  return s;
});
