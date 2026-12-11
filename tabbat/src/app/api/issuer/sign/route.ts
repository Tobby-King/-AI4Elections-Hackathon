import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import { twoPersonRule } from "@/lib/two-person";
import { LANGS } from "@/lib/types";
import type { SignRequest } from "@/lib/registry";

export const dynamic = "force-dynamic";
/** Signs a notice, or with the two-person rule on, proposes it for a second person from the same issuer (see issuer/pending). */
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<SignRequest>(req);
  const r: SignRequest = { title: str(b.title), text: str(b.text), lang: LANGS.includes(b.lang) ? b.lang : "en", validFrom: str(b.validFrom, 40), validUntil: str(b.validUntil, 40), supersedes: str(b.supersedes, 40) || undefined };
  if (twoPersonRule()) return { pending: T.proposeIssuerAction(issuerOf(s), { kind: "sign", req: r }, s.id) };
  return T.signMessage(issuerOf(s), r, s.id);
});
