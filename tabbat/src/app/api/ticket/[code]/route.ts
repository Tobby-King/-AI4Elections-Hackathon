import * as T from "@/lib/tabbat";
import { route } from "@/lib/http";
import { LANGS, type Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request, ctx: { params: Promise<{ code: string }> }) => {
  const { code } = await ctx.params;
  const l = new URL(req.url).searchParams.get("lang") as Lang;
  return T.ticketStatus(code, LANGS.includes(l) ? l : "en");
});
