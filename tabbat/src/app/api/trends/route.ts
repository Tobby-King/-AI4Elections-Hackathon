import * as T from "@/lib/tabbat";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";
/** Public: claims spreading fast (text already stripped of sender details). Never accounts. */
export const GET = route(async () => T.trends().map(({ ticket, region, lastHour }) => ({ ticket, region, lastHour })));
