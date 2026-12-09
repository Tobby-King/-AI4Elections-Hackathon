import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; draftId: string }> };
/** Save edits: { title?, body? } */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("reviewer");
  const { id, draftId } = await ctx.params;
  return M.editDraft(id, draftId, await body(req), s.id);
});
/** Approve: { title?, body? } with any last edits. Only an approver can. */
export const POST = route(async (req: Request, ctx: Ctx) => {
  const s = await requireRole("approver");
  const { id, draftId } = await ctx.params;
  const patch = req.headers.get("content-length") === "0" ? undefined : await body<{ title?: string; body?: string }>(req).catch(() => undefined);
  return M.approveDraft(id, draftId, s.id, patch);
});
