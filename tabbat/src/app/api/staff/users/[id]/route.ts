import { endSessionsFor, requireRole } from "@/lib/auth";
import { findUser, setPassword, toPublicUser, updateUser, type StaffRole } from "@/lib/accounts";
import { body, rateLimit, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Admin only: change one account. { name?, roles?, issuerId?, disabled?, password?, resetTwoStep? }
 * A new password, or turning the account off, ends that person's open sessions.
 */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  rateLimit(req, 30);
  const s = await requireRole("admin");
  const id = (await ctx.params).id;
  if (!findUser(id)) throw new Error("account not found");
  const b = await body<{ name?: string; roles?: StaffRole[]; issuerId?: string; disabled?: boolean; password?: string; resetTwoStep?: boolean }>(req);
  const change = {
    ...(b.name !== undefined ? { name: str(b.name, 200) } : {}),
    ...(Array.isArray(b.roles) ? { roles: b.roles.slice(0, 8).map((r) => str(r, 20) as StaffRole) } : {}),
    ...(b.issuerId !== undefined ? { issuerId: str(b.issuerId, 80) } : {}),
    ...(typeof b.disabled === "boolean" ? { disabled: b.disabled } : {}),
    ...(b.resetTwoStep === true ? { resetTwoStep: true } : {}),
  };
  if (Object.keys(change).length) updateUser(id, change, s.id);
  if (b.password !== undefined) {
    await setPassword(id, str(b.password, 400), s.id);
    endSessionsFor(id);
  }
  if (b.disabled === true || b.resetTwoStep === true) endSessionsFor(id);
  return { user: toPublicUser(findUser(id)!) };
});
