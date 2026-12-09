import { HttpError, notInPublicDemo } from "@/lib/auth";
import { createFirstAdmin, WrongSetupCode } from "@/lib/accounts";
import { body, checkSignInAllowed, rateLimit, recordSignInFailure, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Makes the first admin, once, while there are no accounts. Needs the one-time
 * setup code that the server prints in its log. { code, username, name, password }
 * Wrong codes count like wrong passwords: 10 and the caller waits 15 minutes.
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  notInPublicDemo();
  const b = await body<{ code: string; username: string; name: string; password: string }>(req);
  checkSignInAllowed(req);
  try {
    return { user: await createFirstAdmin(str(b.code, 100), { username: str(b.username, 80), name: str(b.name, 200), password: str(b.password, 400) }) };
  } catch (e) {
    if (e instanceof WrongSetupCode) {
      recordSignInFailure(req);
      throw new HttpError(401, "wrong setup code: copy it from the server log");
    }
    throw e;
  }
});
