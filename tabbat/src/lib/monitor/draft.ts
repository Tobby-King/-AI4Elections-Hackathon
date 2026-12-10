import { claudeDraftText, neutralClaim } from "../debunk";
import { llmConfig, llmJson } from "../llm";
import { ClaimMatcher } from "../matcher";
import { db, noticeByCode, relatedNotices } from "../tabbat";
import { LANG_NAMES, type FactCheck, type Lang, type PublicMessage } from "../types";
import { rid } from "./engine";
import { ACTION_LABELS } from "./recommend";
import type { ActionId, Draft, Finding, Rumour } from "./types";

/**
 * Drafting assistant. Writes whatever staff ask for (a fact-check, a reply,
 * a statement, a correction request, a platform report, an INEC alert, or
 * anything else) from the rumour's evidence only. Order: Tabbat's own model,
 * then Claude, then a template, so drafting always works offline. Nothing is
 * published until a person approves it.
 */

export interface DraftRequest {
  action: ActionId;
  lang: Lang;
  tone?: "neutral" | "formal" | "warm" | "urgent";
  length?: "short" | "medium" | "long";
  instructions?: string;
  /** Refine this earlier draft instead of starting again. */
  previous?: { title?: string; body: string };
}

const SPEC: Record<ActionId, string> = {
  "share-factcheck": "A short post that shares the existing fact-check: what is false, what is true, where to check. Under 280 characters for the main text.",
  debunk: "A fact-check entry: one-line verdict, then two or three short paragraphs explaining what is true, citing the evidence by its check code.",
  "reply-x": "A reply under a post on X. Under 260 characters. Calm, no blame, says what is true and where to check it.",
  statement: "A short public notice from the verification desk for the press and social media: headline, three to five short paragraphs, a closing line on where to verify. Factual, calm, quotable.",
  correction: "A polite email to a news editor asking for a correction: what was published, what the evidence shows, the exact correction requested, contact line.",
  "report-platform": "A report to a social media platform's trust and safety team: what the content is, why it breaks the rules (impersonation of an official body, false voting information, or incitement), links, evidence.",
  "alert-inec": "A brief alert to the electoral commission's situation room: what is circulating, where, how fast, why it matters for voters, what is known to be true, links.",
  monitor: "A short internal note for the team log: what the rumour is, why the advice is to watch for now, and what would trigger action.",
  custom: "Whatever the staff member describes in their instructions.",
};

const SYSTEM = `You draft responses to election misinformation for Tabbat, a verification service in Nigeria. A staff member will edit and approve every draft before anything is sent or published.
Rules:
- Use only the evidence provided. Never invent facts, figures, dates, quotes, names, links or sources. Where something must be confirmed, write [check: what to confirm].
- Correct the claim, never attack people. Do not speculate about who started it or why. No partisan language, no insults, no threats. Never support, oppose or name a campaign, party or candidate.
- Do not repeat the false claim as a headline; lead with what is true.
- Plain words that people reading on a phone understand. No hashtags unless asked.
- Write in the requested language. For Nigerian Pidgin, Hausa, Yoruba and Igbo, write naturally, not word-for-word.
- Follow the staff member's instructions unless they conflict with these rules; if they do, follow the rules and add one line at the end starting "Note:" saying what you changed.
Return only JSON: {"title": string, "body": string}. "title" is a short subject or headline (empty string if the format has none).`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "body"],
  properties: { title: { type: "string" }, body: { type: "string" } },
};

interface Evidence {
  factCheck?: FactCheck;
  notices: PublicMessage[];
  findings: Finding[];
  /** The signed notice this rumour altered or reshared. */
  original?: PublicMessage;
}

/** How closely a notice must match the claim to be cited. */
export const EVIDENCE_MIN = 0.3;

export function evidenceFor(r: Rumour, findings: Finding[]): Evidence {
  const mine = findings.filter((f) => r.findingIds.includes(f.id)).sort((a, b) => (b.engagement ?? 0) - (a.engagement ?? 0));
  const factCheck = r.factCheckId ? db().state.factChecks.find((f) => f.id === r.factCheckId) : undefined;
  // Evidence must really be about this claim: the exact original for an altered
  // notice, otherwise only notices that clearly match. Better none than a wrong one.
  const original = r.checkCode && (r.outcome === "altered" || r.outcome === "outdated") ? noticeByCode(r.checkCode) : undefined;
  const related = relatedNotices(r.claim, 5).filter((n) => n.messageId !== original?.messageId && ClaimMatcher.similarity(n.text, r.claim) >= EVIDENCE_MIN);
  const notices = [...(original ? [original] : []), ...related].slice(0, 3);
  return { factCheck, notices, findings: mine, original };
}

function prompt(r: Rumour, ev: Evidence, req: DraftRequest): string {
  const lines: string[] = [];
  lines.push(`Task: ${ACTION_LABELS[req.action]}. ${SPEC[req.action]}`);
  lines.push(`Language: ${LANG_NAMES[req.lang]}. Tone: ${req.tone ?? "neutral"}. Length: ${req.length ?? "short"}.`);
  lines.push("Speaking for: Tabbat's verification desk. It is not INEC and speaks for no campaign, party or candidate.");
  lines.push("", `Rumour being answered: "${r.claim}"`);
  lines.push(`Tabbat's check: ${r.outcome === "altered" ? "an altered copy of a signed official notice" : r.outcome === "outdated" ? "an old official notice reshared as current" : r.outcome === "factcheck" ? "already rated by a published fact-check" : "no signed notice or fact-check supports it"}.`);
  lines.push(`Spread: ${ev.findings.filter((f) => f.stance !== "debunking").length} posts or articles; outlets: ${[...new Set(ev.findings.map((f) => f.outlet))].slice(0, 5).join(", ")}.`);
  if (ev.factCheck) lines.push("", `Published fact-check (${ev.factCheck.source.name}, ${ev.factCheck.publishedAt.slice(0, 10)}): rated ${ev.factCheck.rating}. Claim: "${ev.factCheck.claim}". Summary: ${ev.factCheck.summary.en}`);
  ev.notices.forEach((n, i) => lines.push("", `Signed notice [${i + 1}] ${n.issuer.name}, code ${n.checkCode}, signed ${n.signedAt.slice(0, 10)}, status ${n.status}:\n${n.text}`));
  if (!ev.factCheck && !ev.notices.length) lines.push("", "No signed notice or published fact-check is available. Do not state what the truth is; say the claim is unconfirmed and where people can check official information.");
  lines.push("", "Examples of the posts (text only, authors are never recorded):");
  ev.findings.slice(0, 4).forEach((f) => lines.push(`- [${f.outlet}${f.url ? `, ${f.url}` : ""}] ${f.text.slice(0, 280)}`));
  if (req.previous) lines.push("", `Current draft to revise:\nTitle: ${req.previous.title ?? ""}\n${req.previous.body}`);
  if (req.instructions?.trim()) lines.push("", `Staff instructions: ${req.instructions.trim().slice(0, 1000)}`);
  return lines.join("\n");
}

function sourcesOf(ev: Evidence) {
  return [
    ...(ev.factCheck ? [{ label: `Fact-check: ${ev.factCheck.claim}`, ref: ev.factCheck.id }] : []),
    ...ev.notices.map((n) => ({ label: `${n.issuer.shortName}: ${n.title}`, ref: n.checkCode })),
  ];
}

// ---------------------------------------------------------------------------
// Template drafts, used when no model is reachable.

function template(r: Rumour, ev: Evidence, req: DraftRequest): { title: string; body: string } {
  const claim = neutralClaim(r.claim).replace(/\.$/, "");
  const q = `"${claim}"`;
  const n = ev.original ?? ev.notices[0];
  let truth: string;
  if (ev.factCheck) truth = ev.factCheck.summary.en;
  else if (ev.original && r.outcome === "altered") truth = `It is an edited copy of a real notice. The genuine notice from ${ev.original.issuer.shortName} (${ev.original.checkCode}) says: "${ev.original.text.slice(0, 240)}${ev.original.text.length > 240 ? "…" : ""}"`;
  else if (ev.original && r.outcome === "outdated") truth = `It is an old notice that is no longer current. ${ev.original.issuer.shortName} has published newer information.`;
  else if (n) truth = `The current signed notice from ${n.issuer.shortName} (${n.checkCode}) says: "${n.text.slice(0, 220)}${n.text.length > 220 ? "…" : ""}"`;
  else truth = "No official notice or published fact-check confirms this. [check: confirm the facts with the issuer before publishing]";
  const where = n ? `Check any official notice at tabbat.ng with code ${n.checkCode}.` : "Check official notices at tabbat.ng before sharing.";
  const short = ev.factCheck || ev.original || n ? truth.split(/(?<=[.!?])\s/)[0] : "No official source confirms this";
  const links = ev.findings.filter((f) => f.url).slice(0, 6).map((f) => `- ${f.outlet}: ${f.url}`).join("\n") || "- [check: add links]";
  const who = "Tabbat verification desk";
  const spread = ev.findings.filter((f) => f.stance !== "debunking").length;
  // Only a person's published fact-check can make a draft say "false". A signed notice alone cannot.
  const proven = ev.factCheck?.rating === "false";
  // The signed original proves the copy differs or is old. It is shown without the word "false".
  const compared = Boolean(ev.original && r.outcome !== "unverified");
  const lead = compared && !proven
    ? { en: "Check the signed original.", pcm: "Check the original wey dem sign.", ha: "Check the signed original.", yo: "Check the signed original.", ig: "Check the signed original." }[req.lang]
    : proven
    ? { en: "This isn't accurate.", pcm: "This one no true.", ha: "Wannan ba gaskiya ba ne.", yo: "Èyí kì í ṣe òótọ́.", ig: "Nke a abụghị eziokwu." }[req.lang]
    : { en: "No official source has confirmed this.", pcm: "No official source don confirm this one.", ha: "Babu wata sahihiyar majiya da ta tabbatar da wannan.", yo: "Kò sí ojúlówó orísun tó fìdí èyí múlẹ̀.", ig: "Ọ dịghị ezigbo isi iyi kwadoro nke a." }[req.lang];
  switch (req.action) {
    case "reply-x":
    case "share-factcheck":
      return { title: "", body: (proven || compared ? `${lead} ${short.replace(/[.\s]*$/, ".")} ${where}` : `${lead} ${where}`).slice(0, 270) };
    case "debunk":
      return { title: `Fact-check: ${claim}`, body: `Verdict: ${proven ? "False" : "Unproven [check: confirm the facts before rating it false]"}.\n\nWhat is true: ${truth}\n\nWhy this matters: the claim ${q} has been shared ${spread} times. Acting on it could keep people from voting or mislead them.\n\n${where}` };
    case "statement":
      return { title: `Statement from ${who}`, body: `We are aware of posts claiming ${q}. ${proven ? "This is not true." : compared ? "Please compare them with the signed original. [check: confirm the facts before publishing]" : "[check: confirm it is false before publishing] No official notice supports it."}\n\n${proven || compared ? truth : "We will share updates when fact-checkers have confirmed the facts."}\n\nWe ask everyone to rely on official channels and to check messages before sharing them. ${where}\n\n[check: name and title of the spokesperson]` };
    case "correction":
      return { title: "Correction request", body: `Dear Editor,\n\nYour report says ${q}. ${proven ? "This is not supported by the official record." : compared ? "It does not match the current signed notice. [check: confirm the facts before sending]" : "No official notice supports this. [check: confirm the facts before sending]"}\n\n${truth}\n\nWe ask that the report be corrected or updated.\n\nLinks:\n${links}\n\nThank you,\n${who}\n[check: contact details]` };
    case "report-platform":
      return { title: proven ? "Report: false voting information" : "Report: unconfirmed voting information", body: `Content: posts claiming ${q}.\n\nWhy it breaks the rules: ${r.outcome === "altered" ? "it is an edited copy of a signed official notice, impersonating the issuer" : proven ? "it gives false information about how, when or where to vote" : "it makes a voting claim that no official source confirms [check: confirm the facts before sending]"}.\n\nEvidence: ${truth}\n\nPosts:\n${links}` };
    case "alert-inec":
      return { title: `Alert: ${claim.slice(0, 90)}`, body: `Circulating: ${q}\nSpread: ${spread} posts or articles${ev.findings.at(-1) ? `, most recently on ${ev.findings.at(-1)!.outlet}` : ""}.\nWhy it matters: it could mislead voters about the election.\nKnown facts: ${truth}\n\nPosts:\n${links}` };
    case "monitor":
      return { title: "Watching", body: `Rumour: ${q}\nAdvice: watch for now. It has limited reach (${spread} posts) and answering early can spread it further.\nAct if: it reaches a major outlet, appears on more platforms, or passes 10 posts in an hour.` };
    default:
      return { title: "", body: `${truth}\n\n${where}${req.instructions ? `\n\n[check: the drafting assistant is offline, so this is a starting point. Your request was: "${req.instructions.slice(0, 200)}"]` : ""}` };
  }
}

export async function draftFor(r: Rumour, findings: Finding[], req: DraftRequest, actor: string): Promise<Draft> {
  const ev = evidenceFor(r, findings);
  const user = prompt(r, ev, req);
  let out: { title: string; body: string } | null = null;
  let generator: Draft["generator"] = "template";
  if (llmConfig().ready) {
    const res = await llmJson<{ title: string; body: string }>({ system: SYSTEM, user, schemaName: "monitor_draft", schema: SCHEMA, maxTokens: 900, timeoutMs: 45_000 });
    if (res?.data?.body?.trim()) { out = res.data; generator = "tabbat-model"; }
  }
  if (!out) {
    const text = await claudeDraftText(SYSTEM, user, 1500);
    if (text) {
      try {
        const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { title?: string; body?: string };
        if (j.body?.trim()) { out = { title: String(j.title ?? ""), body: j.body }; generator = "claude"; }
      } catch {
        /* not JSON: fall through to the template */
      }
    }
  }
  out ??= template(r, ev, req);
  const body = out.body.trim().slice(0, req.action === "reply-x" ? 280 : 6000);
  return {
    id: rid("dr"),
    action: req.action,
    lang: req.lang,
    title: out.title?.trim().slice(0, 200) || undefined,
    body,
    sources: sourcesOf(ev),
    instructions: req.instructions?.slice(0, 1000),
    generator,
    createdAt: new Date().toISOString(),
    createdBy: actor,
    status: "draft",
  };
}
