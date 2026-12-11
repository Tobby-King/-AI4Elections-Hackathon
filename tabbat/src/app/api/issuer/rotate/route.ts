import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import { twoPersonRule } from "@/lib/two-person";

export const dynamic = "force-dynamic";
/** In production this is an operator action after out-of-band confirmation. With the two-person rule on, it is proposed first (see issuer/pending). */
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ compromised?: boolean }>(req);
  if (twoPersonRule()) return { pending: T.proposeIssuerAction(issuerOf(s), { kind: "rotate", compromised: Boolean(b.compromised) }, s.id) };
  return T.rotateKey(issuerOf(s), Boolean(b.compromised), s.id);
});
