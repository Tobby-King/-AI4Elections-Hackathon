import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => {
  await requireRole("reviewer");
  return T.auditLog(200);
});
