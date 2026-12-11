import * as T from "@/lib/tabbat";
import { can, HttpError, requireRole } from "@/lib/auth";
import { body, route, str } from "@/lib/http";
import { twoPersonRule } from "@/lib/two-person";
import { LANGS } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Publishes a verdict. With the two-person rule on (see two-person.ts):
 * - a fact-checker or approver sends a verdict: it is saved as a proposal;
 * - a different approver sends the same verdict, or { confirm: true }: it is published;
 * - the proposer cannot approve their own proposal (403).
 */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const rule = twoPersonRule();
  const s = await requireRole(rule ? ["reviewer", "approver"] : "approver");
  const id = (await ctx.params).id;
  const b = await body<T.Approval & { confirm?: unknown }>(req);
  if (!rule) return T.approve(id, s.id, clean(b));
  const isApprover = can(s, "approver");
  const waiting = T.proposalFor(id);
  if (b.confirm === true) {
    if (!isApprover) throw new HttpError(403, "your account does not have the approver role");
    if (!waiting) throw new HttpError(409, "no verdict is waiting for approval on this item");
    return T.approve(id, s.id, waiting);
  }
  const a = clean(b);
  // The same words as the waiting proposal count as approving it; anything else is a new proposal.
  if (waiting && T.sameAsProposal(id, a)) {
    if (!isApprover) throw new HttpError(403, "this verdict is already waiting: an approver must approve it");
    return T.approve(id, s.id, a);
  }
  return { pending: true, proposal: T.proposeVerdict(id, s.id, a) };
});

/** Only the known fields, as text, with a length limit: this is published. */
function clean(b: T.Approval): T.Approval {
  const summary = Object.fromEntries(LANGS.map((l) => [l, str(b.summary?.[l], 2000)]).filter(([, v]) => v)) as T.Approval["summary"];
  return { claim: str(b.claim, 300), rating: b.rating, summary, reply: str(b.reply, 1000), sourceName: str(b.sourceName, 120) };
}
