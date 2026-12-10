import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => {
  const s = await requireRole("issuer");
  const id = issuerOf(s);
  return { messages: T.issuerMessages(id), issuer: T.issuersPublic().find((i) => i.id === id) };
});
