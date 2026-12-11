import { HttpError, notInPublicDemo, session } from "@/lib/auth";
import { body, rateLimit, route, str } from "@/lib/http";
import { confirmTwoStep, disableTwoStep, startTwoStep, TooManyCodes, twoStepStatus, WrongCode } from "@/lib/two-step";

export const dynamic = "force-dynamic";

/** Any signed-in staff member, for their own account only. */
async function me() {
  notInPublicDemo();
  const s = await session();
  if (!s) throw new HttpError(401, "sign in first");
  return s;
}

export const GET = route(async () => twoStepStatus((await me()).id));

/**
 * { action: "start" } → { secret, uri } to put in an authenticator app.
 * { action: "confirm", code } → { recoveryCodes }, shown once.
 * { action: "disable", code } → turns it off (refused while it is required).
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  const s = await me();
  const b = await body<{ action?: string; code?: string }>(req);
  try {
    if (b.action === "start") return startTwoStep(s.id);
    if (b.action === "confirm") return confirmTwoStep(s.id, str(b.code, 40));
    if (b.action === "disable") {
      disableTwoStep(s.id, str(b.code, 40));
      return { enabled: false };
    }
  } catch (e) {
    if (e instanceof WrongCode) throw new HttpError(400, "wrong or already used code");
    if (e instanceof TooManyCodes) throw new HttpError(429, "too many wrong codes, try again in 15 minutes");
    throw e;
  }
  throw new HttpError(400, "action must be start, confirm or disable");
});
