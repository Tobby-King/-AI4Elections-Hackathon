import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ messageId: string; reason: string }>(req);
  return T.revokeMessage(issuerOf(s), str(b.messageId, 40), str(b.reason), s.id);
});
