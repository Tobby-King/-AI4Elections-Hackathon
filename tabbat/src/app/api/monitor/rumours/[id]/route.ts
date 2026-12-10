import { requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  await M.ensureMonitor();
  return M.rumourDetail((await ctx.params).id, s.id);
});
/** Change status: { status: "dismissed" | "reviewing" | "actioned" | "new", note? } */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  const b = await body<{ status: M.Rumour["status"]; note?: string }>(req);
  M.setRumourStatus((await ctx.params).id, b.status, str(b.note) || undefined, s.id);
  return { ok: true };
});
