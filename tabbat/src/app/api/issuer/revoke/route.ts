import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ messageId: string; reason: string }>(req);
  return T.revokeMessage(s.id, str(b.messageId, 40), str(b.reason));
});
