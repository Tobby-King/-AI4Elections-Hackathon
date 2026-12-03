import * as T from "@/lib/tabbat";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** The full public registry: anyone can download it and recompute the chain. */
export const GET = route(async () => ({ entries: T.db().state.registry, issuers: T.issuersPublic(), report: T.chainReport() }));
