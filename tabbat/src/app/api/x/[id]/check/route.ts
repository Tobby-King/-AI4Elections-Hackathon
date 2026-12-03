import * as T from "@/lib/tabbat";
import { rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  rateLimit(req, 30);
  return T.xTagToCheck((await ctx.params).id);
});
