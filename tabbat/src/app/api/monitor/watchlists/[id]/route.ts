import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
export const PUT = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  return M.saveWatchlist(await body<M.WatchlistInput>(req), s.id, (await ctx.params).id);
});
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  M.deleteWatchlist((await ctx.params).id, s.id);
  return { ok: true };
});
