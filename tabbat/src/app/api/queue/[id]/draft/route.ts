import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const s = await requireRole("reviewer");
  return T.draftFor((await ctx.params).id, s.id);
});
