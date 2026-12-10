import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import * as M from "@/lib/monitor";

export const dynamic = "force-dynamic";

/** Mark alerts read: { ids: string[] | "all" } */
export const POST = route(async (req: Request) => {
  const s = await requireRole("reviewer");
  const b = await body<{ ids?: string[] | "all" }>(req);
  return { marked: M.markAlertsRead(b.ids === "all" ? "all" : Array.isArray(b.ids) ? b.ids.map(String).slice(0, 200) : [], s.id) };
});

/** Unread alert count for the navigation badge. */
export const GET = route(async () => {
  const s = await requireRole("reviewer");
  await M.ensureMonitor();
  return { unread: M.unreadAlerts(s.id) };
});
