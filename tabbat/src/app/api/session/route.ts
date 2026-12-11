import { NextResponse } from "next/server";
import { CodeRequired, publicSession, session, signIn, signOut, WrongPassword, WrongTwoStepCode } from "@/lib/auth";
import { announceSetupCode, hasUsers } from "@/lib/accounts";
import { body, checkSignInAllowed, clearSignInFailures, rateLimit, recordSignInFailure, route, str } from "@/lib/http";
import { publicDemo } from "@/lib/llm";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  // True until the first account is made (npm run staff -- add, or the setup code on /staff).
  const noAccounts = !publicDemo() && !hasUsers();
  if (noAccounts) announceSetupCode();
  return { session: publicSession(await session()), noAccounts, publicDemo: publicDemo() };
});

export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  const b = await body<{ username: string; password: string; code?: string }>(req);
  checkSignInAllowed(req);
  try {
    const s = await signIn(str(b.username, 80), str(b.password, 200), str(b.code, 40) || undefined);
    clearSignInFailures(req);
    return { session: publicSession(s) };
  } catch (e) {
    if (e instanceof WrongPassword || e instanceof WrongTwoStepCode) recordSignInFailure(req);
    // The page then asks for the code: { needCode: true }.
    if (e instanceof CodeRequired) return NextResponse.json({ error: e.message, needCode: true }, { status: 401, headers: { "cache-control": "no-store" } });
    throw e;
  }
});

export const DELETE = route(async (_req: Request) => {
  await signOut();
  return { session: null };
});
