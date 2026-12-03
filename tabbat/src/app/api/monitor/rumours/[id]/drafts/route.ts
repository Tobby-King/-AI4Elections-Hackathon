import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
/** Draft or refine: { action, lang, tone, length, instructions?, previous? } */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  return M.createDraft((await ctx.params).id, await body(req), s.id);
});
