import { accounts, passcodeToShow, publicSession, session, signIn, signOut, WrongPasscode, type Role } from "@/lib/auth";
import { body, checkSignInAllowed, clearSignInFailures, rateLimit, recordSignInFailure, route, str } from "@/lib/http";
import { publicDemo } from "@/lib/llm";

export const dynamic = "force-dynamic";

export const GET = route(async () => ({
  session: publicSession(await session()),
  accounts: publicDemo() ? { issuer: [], reviewer: [] } : accounts(),
  // Only the well-known demo passcode is ever shown, because the data is synthetic.
  demoPasscode: passcodeToShow(),
  publicDemo: publicDemo(),
}));

export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  const b = await body<{ role: Role; id: string; passcode: string }>(req);
  checkSignInAllowed(req);
  try {
    const s = await signIn(b.role, str(b.id, 80), str(b.passcode, 200));
    clearSignInFailures(req);
    return { session: publicSession(s) };
  } catch (e) {
    if (e instanceof WrongPasscode) recordSignInFailure(req);
    throw e;
  }
});

export const DELETE = route(async (_req: Request) => {
  await signOut();
  return { session: null };
});
