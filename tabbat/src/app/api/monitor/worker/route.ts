import * as M from "@/lib/monitor";
import { workerAuthorized } from "@/lib/monitor/worker-auth";

export const dynamic = "force-dynamic";

/** What the browser collector should search next. */
export async function GET(req: Request) {
  if (!workerAuthorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  await M.ensureMonitor();
  return Response.json(M.workerJobs());
}
