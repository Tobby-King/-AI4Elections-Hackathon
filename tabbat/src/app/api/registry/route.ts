import * as T from "@/lib/tabbat";
import { rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** The full public registry: anyone can download it and recompute the chain. */
export const GET = route(async (req: Request) => {
  rateLimit(req, 120);
  return { entries: T.db().state.registry, issuers: T.issuersPublic(), report: T.chainReport() };
});
