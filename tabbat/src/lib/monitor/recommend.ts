import type { FactCheck } from "../types";
import type { ActionId, ActionRec, Finding, Rumour, Watchlist } from "./types";

/**
 * What staff could do about a rumour, best first, each with a reason in plain
 * words. Deterministic rules so the advice is predictable and explainable;
 * the model only ever drafts text, it never decides.
 */
export const ACTION_LABELS: Record<ActionId, string> = {
  "share-factcheck": "Share the existing fact-check",
  debunk: "Publish a fact-check",
  "reply-x": "Reply under the posts on X",
  statement: "Issue an official statement",
  correction: "Ask the outlet for a correction",
  "report-platform": "Report to the platform",
  "alert-inec": "Alert INEC",
  monitor: "Keep watching",
  custom: "Draft something else",
};

const LOGISTICS = /\b(polling|postpon|election date|moved|relocat|pvc|bvas|voting (time|hours)|stay (at )?home|cancel)/i;
const INCITE = /\b(attack|kill|burn|gun|bomb|machete|violence|thug)/i;

export function recommend(r: Rumour, findings: Finding[], w: Watchlist, factCheck?: FactCheck): ActionRec[] {
  const mine = findings.filter((f) => r.findingIds.includes(f.id));
  const live = mine.filter((f) => f.stance !== "debunking");
  const text = mine.map((f) => `${f.title ?? ""} ${f.text}`).join(" ");
  const onX = live.filter((f) => f.source === "x" && f.platformId).length;
  const outlets = [...new Set(live.filter((f) => f.source === "news").map((f) => f.outlet))];
  const severe = r.severity === "critical" || r.severity === "high";
  const out: (ActionRec & { w: number })[] = [];
  const push = (id: ActionId, reason: string, w: number) => out.push({ id, label: ACTION_LABELS[id], reason, recommended: false, w });

  if (factCheck) push("share-factcheck", `A published fact-check already answers this (rated ${factCheck.rating.replace("-", " ")}). Sharing it is the fastest correct response.`, 95);
  else push("debunk", severe ? "No fact-check exists yet. Publishing one answers every future copy automatically, on every channel." : "No fact-check exists yet. One verdict will answer future copies automatically.", severe ? 90 : 60);
  if (onX) push("reply-x", `${onX} post${onX === 1 ? "" : "s"} on X can be answered in the thread, where people are reading it.`, severe ? 80 : 50);
  if (outlets.length) push("correction", `${outlets.slice(0, 2).join(" and ")} carried it. A correction request with the evidence usually works best within hours.`, 75);
  if (r.outcome === "altered") push("report-platform", "It is an altered copy of a signed official notice, which platforms treat as impersonation.", 85);
  else if (INCITE.test(text)) push("report-platform", "It mentions violence. Platforms act fastest on incitement reports.", 88);
  if (r.outcome === "altered" || LOGISTICS.test(text)) push("alert-inec", "It is about when, where or how to vote. INEC can confirm the facts and warn voters through its own channels.", r.outcome === "altered" ? 82 : 65);
  if (w.kind === "campaign" && severe) push("statement", "It is serious and spreading. A short, factual statement gives journalists something to quote.", 70);
  if (!severe) push("monitor", live.length <= 2 ? "It has barely spread. Replying now can amplify it; watch it for a few hours first." : "Spread is modest. Keep watching and act if it grows.", live.length <= 2 ? 72 : 40);
  push("custom", "Describe what you need and Tabbat drafts it from the same evidence.", 1);

  out.sort((a, b) => b.w - a.w);
  // Up to two recommendations; "custom" is always offered but never pushed.
  let n = 0;
  for (const a of out) if (a.id !== "custom" && n < 2 && a.w >= 60) { a.recommended = true; n++; }
  return out.map(({ w: _w, ...a }) => a);
}
