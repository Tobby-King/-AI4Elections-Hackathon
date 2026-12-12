/**
 * What each audit action means, in plain words, for the staff pages
 * (Staff Accounts and the review queue). Unknown actions are shown as they are;
 * tests/audit-labels.test.ts checks that every action the code writes has one.
 */
export const AUDIT_ACTIONS: Record<string, string> = {
  seed: "loaded the demo data",
  "seed-factchecks.reviewed": "applied the team's editor review to the AI-drafted fact-checks",
  "verdict.propose": "proposed a fact-check",
  "verdict.publish": "published a fact-check",
  "queue.dismiss": "rejected a queue item",
  "draft.create": "made a draft",
  "x.post": "posted on the simulated X feed",
  "x.live.reply": "replied on live X",
  "x.live.verdict": "posted an approved verdict on live X",
  "x.live.error": "failed to post on live X",
  "retention.purge": "deleted old queue text",
  "monitor.draft.create": "made a draft",
  "monitor.draft.edit": "edited a draft",
  "monitor.draft.approve": "approved a draft",
  "monitor.rumour.view": "opened a rumour's posts",
  "monitor.watchlist.create": "added a watch list",
  "monitor.watchlist.update": "changed a watch list",
  "monitor.watchlist.delete": "deleted a watch list",
  "issuer.register": "added an issuer",
  "issuer.propose": "proposed a registry change",
  "issuer.reject": "rejected a proposed registry change",
  "message.sign": "signed a notice",
  "message.revoke": "withdrew a notice",
  "key.rotate": "replaced a signing key",
  "key.revoke": "revoked a signing key",
  "user.create": "added an account",
  "user.update": "changed an account",
  "user.password": "set a new password",
  "user.2fa.on": "turned on two-step sign-in",
  "user.2fa.off": "turned off two-step sign-in",
  "user.2fa.recovery": "used a recovery code",
};

export const auditLabel = (action: string): string => AUDIT_ACTIONS[action] ?? action;
