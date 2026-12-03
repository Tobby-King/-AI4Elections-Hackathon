import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { body, route } from "@/lib/http";
import type { SignRequest } from "@/lib/registry";

export const dynamic = "force-dynamic";
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<SignRequest>(req);
  return T.signMessage(s.id, { title: String(b.title ?? ""), text: String(b.text ?? ""), lang: b.lang ?? "en", validFrom: b.validFrom, validUntil: b.validUntil, supersedes: b.supersedes || undefined });
});
