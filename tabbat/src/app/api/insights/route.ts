import { answer, DEFAULT_PINS, SUGGESTIONS } from "@/lib/insights";
import { body, globalLimit, rateLimit, str, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Suggestions and the default pinned widgets. */
export const GET = route(async () => ({ suggestions: SUGGESTIONS, defaultPins: DEFAULT_PINS }));

/** Ask a question; get a planned, server-computed set of widgets. */
export const POST = route(async (req: Request) => {
  rateLimit(req, 20);
  const b = await body<{ question?: string }>(req);
  const q = str(b.question, 2000).trim();
  if (!q) throw new Error("ask a question about Tabbat's numbers");
  globalLimit("insights", 120);
  return answer(q);
});
