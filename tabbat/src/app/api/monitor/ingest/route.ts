import { session } from "@/lib/auth";
import { body, checkOrigin, safeError } from "@/lib/http";
import * as M from "@/lib/monitor";
import { ingest } from "@/lib/monitor/engine";
import { LIVE_OFF, liveSearchOn } from "@/lib/monitor/safety";
import { workerAuthorized } from "@/lib/monitor/worker-auth";

export const dynamic = "force-dynamic";

/**
 * Results from the browser collector (or staff pasting a tip):
 * { watchlistId, items: RawItem[] }. Screenshots are base64 JPEG/PNG, up to 3 MB each.
 */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: message }, { status });
  }
  const s = await session();
  const worker = workerAuthorized(req);
  if (worker && !liveSearchOn()) return Response.json({ error: LIVE_OFF }, { status: 403 });
  if (!worker && !s) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!worker && !s?.roles.includes("reviewer")) return Response.json({ error: "your account does not have the fact-checker role" }, { status: 403 });
  try {
    await M.ensureMonitor();
    const b = await body<{ watchlistId?: string; items?: M.RawItem[] }>(req, 12_000_000);
    if (!b.watchlistId || !Array.isArray(b.items)) return Response.json({ error: "watchlistId and items are required" }, { status: 400 });
    const kinds: M.SourceKind[] = ["news", "x", "telegram", "web", "tip"];
    const items = b.items.slice(0, 100).filter((i) => i && typeof i.text === "string" && kinds.includes(i.source)).map((i) => ({ ...i, sample: false }));
    const out = await ingest(String(b.watchlistId), items, worker ? "collector:browser" : `staff:${s!.id}`);
    return Response.json(out);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: message }, { status });
  }
}
