import { accounts, demoPasscode, session, signIn, signOut, type Role } from "@/lib/auth";
import { body, rateLimit, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => ({
  session: await session(),
  accounts: accounts(),
  // The passcode is shown only because this is a demo with synthetic data.
  demoPasscode: process.env.NODE_ENV === "production" && process.env.TABBAT_HIDE_PASSCODE ? null : demoPasscode(),
}));

export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  const b = await body<{ role: Role; id: string; passcode: string }>(req);
  return { session: await signIn(b.role, b.id, String(b.passcode ?? "")) };
});

export const DELETE = route(async () => {
  await signOut();
  return { session: null };
});
