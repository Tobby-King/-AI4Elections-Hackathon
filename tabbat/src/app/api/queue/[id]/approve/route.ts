import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import { LANGS } from "@/lib/types";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const s = await requireRole("approver");
  const b = await body<T.Approval>(req);
  // Only the known fields, as text, with a length limit: this is published.
  const summary = Object.fromEntries(LANGS.map((l) => [l, str(b.summary?.[l], 2000)]).filter(([, v]) => v)) as T.Approval["summary"];
  return T.approve((await ctx.params).id, s.id, { claim: str(b.claim, 300), rating: b.rating, summary, reply: str(b.reply, 1000), sourceName: str(b.sourceName, 120) });
});
