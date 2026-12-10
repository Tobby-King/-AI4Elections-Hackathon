import * as T from "@/lib/tabbat";
import { notInPublicDemo } from "@/lib/auth";
import { rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  notInPublicDemo();
  rateLimit(req, 30, "x-check");
  return T.xTagToCheck((await ctx.params).id);
});
