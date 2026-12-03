import * as T from "@/lib/tabbat";
import { rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
export const GET = route(async (req: Request) => {
  rateLimit(req, 120);
  return { ...T.transparency(), evaluation: T.evaluationSummary() };
});
