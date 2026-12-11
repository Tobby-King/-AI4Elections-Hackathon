import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import { twoPersonRule } from "@/lib/two-person";

export const dynamic = "force-dynamic";
/** Withdraws a notice, or with the two-person rule on, proposes it (see issuer/pending). */
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ messageId: string; reason: string }>(req);
  if (twoPersonRule()) return { pending: T.proposeIssuerAction(issuerOf(s), { kind: "revoke", messageId: str(b.messageId, 40), reason: str(b.reason) }, s.id) };
  return T.revokeMessage(issuerOf(s), str(b.messageId, 40), str(b.reason), s.id);
});
