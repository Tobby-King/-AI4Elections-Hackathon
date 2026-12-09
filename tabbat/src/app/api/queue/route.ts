import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { staffName } from "@/lib/accounts";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req: Request) => {
  await requireRole("reviewer");
  const status = (new URL(req.url).searchParams.get("status") ?? "open") as "open" | "resolved" | "dismissed" | "all";
  return {
    items: T.queue(status).map((q) => ({ ...q, ...(q.resolution ? { resolution: { ...q.resolution, reviewerName: staffName(q.resolution.reviewerId) } } : {}), hint: q.status === "open" ? T.archiveHint(q.text) : undefined, evidence: q.status === "open" ? T.relatedNotices(q.text, 2) : [] })),
    trends: T.trends(),
    audit: T.auditLog(30).map((a) => ({ ...a, actorName: staffName(a.actor) })),
  };
});
