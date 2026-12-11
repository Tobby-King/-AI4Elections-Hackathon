import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { staffName } from "@/lib/accounts";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** Who did what, and when, newest first. Each entry also gives the person's name. */
export const GET = route(async () => {
  await requireRole(["admin", "reviewer"]);
  return T.auditLog(200).map((a) => ({ ...a, actorName: staffName(a.actor), ...(a.proposer ? { proposerName: staffName(a.proposer) } : {}) }));
});
