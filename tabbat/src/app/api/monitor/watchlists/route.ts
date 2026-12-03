import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  const s = await requireRole("reviewer");
  await M.ensureMonitor();
  const w = M.saveWatchlist(await body<M.WatchlistInput>(req), s.id);
  // First search straight away so the new watchlist fills in.
  void M.runCollectors(w.id).catch(() => undefined);
  return w;
});
