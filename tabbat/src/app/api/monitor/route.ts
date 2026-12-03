import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

/** Monitoring overview for the dashboard. */
export const GET = route(async (req: Request) => {
  const s = await requireRole("reviewer");
  await M.ensureMonitor();
  return M.overview(new URL(req.url).searchParams.get("watchlist") || undefined, s.id);
});
