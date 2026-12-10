import * as T from "@/lib/tabbat";
import { requireRole } from "@/lib/auth";
import { createUser, listUsers, ROLE_LABELS, ROLES, type StaffRole } from "@/lib/accounts";
import { body, rateLimit, route, str } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Admin only: every staff account (never the password hashes), and the choices for a new one. */
export const GET = route(async () => {
  await requireRole("admin");
  return {
    users: listUsers(),
    roles: ROLES.map((id) => ({ id, label: ROLE_LABELS[id] })),
    issuers: T.issuersPublic().map((i) => ({ id: i.id, name: i.name })),
  };
});

/** Admin only: add a person. { username, name, roles, issuerId?, password } */
export const POST = route(async (req: Request) => {
  rateLimit(req, 20);
  const s = await requireRole("admin");
  const b = await body<{ username: string; name: string; roles: StaffRole[]; issuerId?: string; password: string }>(req);
  const roles = Array.isArray(b.roles) ? b.roles.slice(0, 8).map((r) => str(r, 20) as StaffRole) : [];
  return { user: await createUser({ username: str(b.username, 80), name: str(b.name, 200), roles, issuerId: str(b.issuerId, 80) || undefined, password: str(b.password, 400) }, s.id) };
});
