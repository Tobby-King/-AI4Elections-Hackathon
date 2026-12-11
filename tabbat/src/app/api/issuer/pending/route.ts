import * as T from "@/lib/tabbat";
import { issuerOf, requireRole } from "@/lib/auth";
import { staffName } from "@/lib/accounts";
import { body, route, str } from "@/lib/http";
import { twoPersonRule } from "@/lib/two-person";

export const dynamic = "force-dynamic";

/** Registry changes for my issuer that wait for a second person. */
export const GET = route(async () => {
  const s = await requireRole("issuer");
  return { twoPersonRule: twoPersonRule(), pending: T.pendingIssuerActions(issuerOf(s)).map((p) => ({ ...p, proposedByName: staffName(p.proposedBy), mine: p.proposedBy === s.id })) };
});

/** { id, decision: "approve" | "reject" }. Approving needs a different person from the same issuer. */
export const POST = route(async (req: Request) => {
  const s = await requireRole("issuer");
  const b = await body<{ id: string; decision: string }>(req);
  const id = str(b.id, 40);
  if (b.decision === "reject") {
    T.rejectIssuerAction(id, issuerOf(s), s.id);
    return { rejected: id };
  }
  if (b.decision !== "approve") throw new Error("decision must be approve or reject");
  return T.approveIssuerAction(id, issuerOf(s), s.id);
});
