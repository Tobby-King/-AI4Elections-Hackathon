import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import { LANGS } from "@/lib/types";
import type { SignRequest } from "@/lib/registry";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<SignRequest>(req);
  return T.signMessage(issuerOf(s), { title: str(b.title), text: str(b.text), lang: LANGS.includes(b.lang) ? b.lang : "en", validFrom: str(b.validFrom, 40), validUntil: str(b.validUntil, 40), supersedes: str(b.supersedes, 40) || undefined }, s.id);
});
