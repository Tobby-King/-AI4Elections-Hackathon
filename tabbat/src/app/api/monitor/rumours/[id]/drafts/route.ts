import { requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
/** Draft or refine: { action, lang, tone, length, instructions?, previous? } */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  const b = await body<Parameters<typeof M.createDraft>[1]>(req);
  return M.createDraft((await ctx.params).id, { ...b, instructions: str(b.instructions, 1000) || undefined }, s.id);
});
