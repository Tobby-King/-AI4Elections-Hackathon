import * as T from "@/lib/tabbat";
import { rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** Public: claims spreading fast (text already stripped of sender details). Never accounts. */
export const GET = route(async (req: Request) => {
  rateLimit(req, 120);
  return T.trends().map(({ ticket, region, lastHour }) => ({ ticket, region, lastHour }));
});
