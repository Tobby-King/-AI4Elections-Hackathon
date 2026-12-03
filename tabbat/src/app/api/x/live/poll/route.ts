import { safeEqual } from "@/lib/crypto";
import { publicDemo } from "@/lib/llm";
import { pollMentions, xLiveStatus } from "@/lib/x-live";

export const dynamic = "force-dynamic";

/** Status of the live X connector (no secrets). */
export async function GET() {
  const { lastError, ...s } = xLiveStatus();
  return Response.json({ ...s, failing: Boolean(lastError) });
}

/** Called by scripts/x-poller.mts (or any scheduler) with `Authorization: Bearer $X_POLL_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.X_POLL_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (publicDemo() || !secret || secret.length < 16 || !safeEqual(auth, `Bearer ${secret}`)) return Response.json({ error: "forbidden" }, { status: 403 });
  try {
    return Response.json(await pollMentions());
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}
