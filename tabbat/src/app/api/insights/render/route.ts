import { normalizePlan, resolveWidget, type WidgetPlan } from "@/lib/insights";
import { ensureDemoTraffic } from "@/lib/demo-traffic";
import * as T from "@/lib/tabbat";
import { body, rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Recompute pinned widgets with live data. Plans are re-validated; nothing from the client is trusted. */
export const POST = route(async (req: Request) => {
  rateLimit(req, 60);
  const b = await body<{ plans?: Partial<WidgetPlan>[] }>(req);
  await T.refreshLlmStatus();
  await ensureDemoTraffic();
  return (Array.isArray(b.plans) ? b.plans : []).slice(0, 16).filter((p) => p && typeof p === "object").map((p) => normalizePlan({ ...p, groupBy: Array.isArray(p.groupBy) ? p.groupBy : [] })).filter((p): p is WidgetPlan => p !== null).map(resolveWidget);
});
