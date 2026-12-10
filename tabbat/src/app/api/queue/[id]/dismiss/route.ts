import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const s = await requireRole("reviewer");
  const b = await body<{ note?: string }>(req);
  T.dismiss((await ctx.params).id, s.id, str(b.note) || "Not election-related");
  return { ok: true };
});
