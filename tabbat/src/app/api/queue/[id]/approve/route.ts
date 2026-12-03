import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const s = await requireRole("reviewer");
  return T.approve((await ctx.params).id, s.id, await body<T.Approval>(req));
});
