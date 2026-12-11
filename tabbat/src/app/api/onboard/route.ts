import { body, globalLimit, rateLimit, route, str } from "@/lib/http";
import { runSandbox, SANDBOX_ISSUERS } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

/** The sample issuers a visitor can onboard. */
export const GET = route(async (req: Request) => {
  rateLimit(req, 120);
  return { issuers: SANDBOX_ISSUERS.map(({ id, name, shortName, kind, role, sample }) => ({ id, name, shortName, kind, role, sample })) };
});

/**
 * Runs the whole onboarding on a throw-away registry. Nothing is saved and the
 * shared registry is never touched, so this stays open in the public demo.
 */
export const POST = route(async (req: Request) => {
  rateLimit(req, 10);
  globalLimit("onboard", 300);
  const b = await body<{ issuer?: string; title?: string; text?: string }>(req, 8_000);
  const title = str(b.title, 200);
  const text = str(b.text, 2_000);
  return runSandbox(str(b.issuer, 60), { title: title || undefined, text: text || undefined });
});
