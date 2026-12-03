import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req: Request) => {
  await requireRole("reviewer");
  const status = (new URL(req.url).searchParams.get("status") ?? "open") as "open" | "resolved" | "dismissed" | "all";
  return {
    items: T.queue(status).map((q) => ({ ...q, hint: q.status === "open" ? T.archiveHint(q.text) : undefined, evidence: q.status === "open" ? T.relatedNotices(q.text, 2) : [] })),
    trends: T.trends(),
    audit: T.auditLog(30),
  };
});
