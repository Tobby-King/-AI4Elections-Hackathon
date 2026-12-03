import * as T from "@/lib/tabbat";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async () => ({ ...T.transparency(), evaluation: T.evaluationSummary() }));
