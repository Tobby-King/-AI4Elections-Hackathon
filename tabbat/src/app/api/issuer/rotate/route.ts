import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** In production this is an operator action after out-of-band confirmation. */
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ compromised?: boolean }>(req);
  return T.rotateKey(issuerOf(s), Boolean(b.compromised), s.id);
});
