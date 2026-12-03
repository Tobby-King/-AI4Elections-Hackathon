import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ messageId: string; reason: string }>(req);
  return T.revokeMessage(s.id, b.messageId, String(b.reason ?? ""));
});
