import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import { liveSearchOn } from "@/lib/monitor/safety";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

/** Search now: { watchlistId? }. Answers at once; results arrive over the live stream. */
export const POST = route(async (req: Request) => {
  await requireRole("reviewer");
  const b = await body<{ watchlistId?: string }>(req).catch(() => ({} as { watchlistId?: string }));
  void M.runCollectors(b.watchlistId).catch(() => undefined);
  return { started: true, live: liveSearchOn() };
});
