import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => {
  const s = await requireRole("issuer");
  return { messages: T.issuerMessages(s.id), issuer: T.issuersPublic().find((i) => i.id === s.id) };
});
