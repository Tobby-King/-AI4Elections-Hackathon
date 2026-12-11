/**
 * The two-person rule: nothing is published or signed on one person's word.
 *
 * With the rule on, one staff member proposes (a fact-check verdict, an AI
 * draft, or a registry change: signing a notice, withdrawing one, or changing
 * an issuer's key) and a different person approves it. The check sits in the
 * library functions that publish or sign, not only in the pages, and the audit
 * log records both people.
 *
 * TABBAT_TWO_PERSON_RULE: "true" turns it on, "false" turns it off. Unset, it
 * is on when NODE_ENV is "production" and off for local work, so the local
 * demo still works with one account. The public demo has no staff sign-in at
 * all, so the rule cannot lock judges out of it.
 */

export function twoPersonRule(): boolean {
  const v = (process.env.TABBAT_TWO_PERSON_RULE ?? "").trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(v)) return true;
  if (["false", "0", "no", "off"].includes(v)) return false;
  return process.env.NODE_ENV === "production";
}

/** Refused because the same person would both propose and approve. Shown as 403. */
export class TwoPersonError extends Error {
  status = 403;
}

/** Stops one person from approving what they proposed. */
export function requireSecondPerson(proposedBy: string | undefined, approver: string, what: string): string {
  if (!proposedBy) throw new TwoPersonError(`two-person rule: this ${what} must first be proposed, then approved by someone else`);
  if (proposedBy === approver) throw new TwoPersonError(`two-person rule: you proposed this ${what}, so a different person must approve it`);
  return proposedBy;
}
