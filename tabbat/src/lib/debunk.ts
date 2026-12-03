/**
 * AI-drafted debunks. A language model drafts; a fact-checker edits and
 * approves. Nothing drafted here is ever shown to the public until a person
 * approves it in the fact-checker console.
 *
 * Order: Tabbat's own open-weight model (TABBAT_LLM_URL), then Claude if
 * ANTHROPIC_API_KEY is set, then a template draft built from the same
 * evidence, so drafting always works offline.
 */
import Anthropic from "@anthropic-ai/sdk";
import { llmConfig, llmJson } from "./llm";
import type { DebunkDraft, Lang, PublicMessage, Rating } from "./types";

const MODEL = "claude-opus-5-5";

export interface DraftInput {
  claim: string;
  lang: Lang;
  region?: string;
  evidence: PublicMessage[];
}

/** Strips shouting and calls to share so the claim reads neutrally. */
export function neutralClaim(text: string): string {
  let s = text.replace(/\s+/g, " ").trim();
  s = s.replace(/^(?:\W*(?:urgent|breaking(?: news)?|alert|important|attention|fwd?|forwarded)\W*)+/i, "");
  s = s
    .split(/(?<=[.!?])\s+/)
    .filter((x) => !/\b(?:share|forward|broadcast|tell (?:everyone|all)|pass am|spread|send to|before it is deleted|rt to)\b/i.test(x) || x.length > 120)
    .join(" ");
  s = s.replace(/[!?]{2,}/g, "!").replace(/\b([A-Z]{4,})\b/g, (w) => (/^(INEC|BVAS|PVC|NIN|BVN)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
  s = s.replace(/[.!\s]+$/, "");
  return (s || text).slice(0, 220) + ".";
}

function templateDraft(input: DraftInput): DebunkDraft {
  const ev = input.evidence[0];
  const claim = neutralClaim(input.claim);
  const summaryEn = ev
    ? `No signed notice supports this claim. The current signed notice from ${ev.issuer.shortName} (${ev.checkCode}) says: “${ev.text.slice(0, 180)}${ev.text.length > 180 ? "…" : ""}”`
    : "No signed notice supports this claim, and fact-checkers found no official source for it.";
  const code = ev ? ` ${ev.checkCode}` : "";
  const reply: Partial<Record<Lang, string>> = {
    en: `This claim is not supported by any signed official notice.${ev ? ` The current ${ev.issuer.shortName} notice${code} says otherwise.` : ""} Check any notice at tabbat.ng.`,
    pcm: `No official signed notice talk this thing.${ev ? ` The current ${ev.issuer.shortName} notice${code} talk different thing.` : ""} Check any notice for tabbat.ng.`,
    ha: `Babu sanarwar hukuma da aka sanya wa hannu da ke goyon bayan wannan.${ev ? ` Sanarwar ${ev.issuer.shortName} ta yanzu${code} ta faɗi akasin haka.` : ""} Duba kowace sanarwa a tabbat.ng.`,
  };
  return {
    claim,
    evidence: input.evidence.slice(0, 2).map((e) => ({ label: `${e.issuer.shortName}: ${e.title}`, checkCode: e.checkCode, text: e.text })),
    rating: "missing-context",
    reply,
    summaryEn,
    generator: "template",
    createdAt: new Date().toISOString(),
  };
}

const SYSTEM = `You draft debunks for Tabbat, an election-information verification service in Nigeria.
A human fact-checker will edit and approve every draft before anything is published.
Rules:
- Use only the evidence provided (signed official notices). Never invent facts, dates, names or sources.
- If the evidence does not contradict the claim, set rating to "missing-context" and say what a checker must confirm.
- Be neutral and non-partisan. Never mention parties or candidates unless the claim does.
- Replies are short (under 240 characters), plain, calm and actionable.
- Write the "pcm" reply in Nigerian Pidgin and the "ha" reply in Hausa; mark nothing as final.
Return only JSON matching: {"claim": string, "rating": "false"|"misleading"|"missing-context", "summaryEn": string, "reply": {"en": string, "pcm": string, "ha": string}}`;

const DRAFT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["claim", "rating", "summaryEn", "reply"],
  properties: {
    claim: { type: "string" },
    rating: { type: "string", enum: ["false", "misleading", "missing-context"] },
    summaryEn: { type: "string" },
    reply: {
      type: "object",
      additionalProperties: false,
      required: ["en", "pcm", "ha"],
      properties: { en: { type: "string" }, pcm: { type: "string" }, ha: { type: "string" } },
    },
  },
};

function userPrompt(input: DraftInput): string {
  const evidence = input.evidence
    .slice(0, 3)
    .map((e, i) => `[${i + 1}] ${e.issuer.name}, code ${e.checkCode}, signed ${e.signedAt.slice(0, 10)}, valid until ${e.validUntil.slice(0, 10)}:\n${e.text}`)
    .join("\n\n");
  return `Rumour (language: ${input.lang}${input.region ? `, region: ${input.region}` : ""}):\n"""${input.claim}"""\n\nSigned official evidence:\n${evidence || "(none found)"}`;
}

function merge(fallback: DebunkDraft, json: { claim?: string; rating?: Rating; summaryEn?: string; reply?: Partial<Record<Lang, string>> }, generator: DebunkDraft["generator"]): DebunkDraft {
  return {
    ...fallback,
    claim: String(json.claim || fallback.claim).slice(0, 300),
    rating: (["false", "misleading", "missing-context"] as Rating[]).includes(json.rating as Rating) ? (json.rating as Rating) : "missing-context",
    summaryEn: String(json.summaryEn || fallback.summaryEn).slice(0, 600),
    reply: { ...fallback.reply, ...(json.reply ?? {}) },
    generator,
  };
}

export async function draftDebunk(input: DraftInput): Promise<DebunkDraft> {
  const fallback = templateDraft(input);
  if (llmConfig().ready) {
    const out = await llmJson<{ claim: string; rating: Rating; summaryEn: string; reply: Partial<Record<Lang, string>> }>({
      system: SYSTEM, user: userPrompt(input), schemaName: "debunk_draft", schema: DRAFT_SCHEMA, maxTokens: 700, timeoutMs: 45_000,
    });
    if (out) return merge(fallback, out.data, "tabbat-model");
  }
  if (!process.env.ANTHROPIC_API_KEY) return fallback;
  try {
    const client = new Anthropic({ timeout: 30_000, maxRetries: 1 });
    const evidence = input.evidence
      .slice(0, 3)
      .map((e, i) => `[${i + 1}] ${e.issuer.name}, code ${e.checkCode}, signed ${e.signedAt.slice(0, 10)}, valid until ${e.validUntil.slice(0, 10)}:\n${e.text}`)
      .join("\n\n");
    const params = {
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [
        {
          role: "user" as const,
          content: `Rumour (language: ${input.lang}${input.region ? `, region: ${input.region}` : ""}):\n"""${input.claim}"""\n\nSigned official evidence:\n${evidence || "(none found)"}`,
        },
      ],
    };
    // Cast: the server-side fallback fields may be newer than this SDK's type definitions.
    const res = await client.beta.messages.create(params as unknown as Parameters<typeof client.beta.messages.create>[0]);
    const msg = res as unknown as { stop_reason: string; content: { type: string; text?: string }[] };
    if (msg.stop_reason === "refusal") return fallback;
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as {
      claim: string;
      rating: Rating;
      summaryEn: string;
      reply: Partial<Record<Lang, string>>;
    };
    return {
      ...fallback,
      claim: String(json.claim || fallback.claim).slice(0, 300),
      rating: (["false", "misleading", "missing-context"] as Rating[]).includes(json.rating) ? json.rating : "missing-context",
      summaryEn: String(json.summaryEn || fallback.summaryEn).slice(0, 600),
      reply: { ...fallback.reply, ...json.reply },
      generator: "claude",
    };
  } catch {
    return fallback;
  }
}

/**
 * Shared Claude call for staff-facing drafts (monitoring). Returns the text,
 * or null when Claude is not configured, declines, or fails, so callers can
 * fall back to a template. Refused requests are re-run server-side on a
 * fallback model ("fallbacks: default").
 */
export async function claudeDraftText(system: string, user: string, maxTokens = 1500): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  try {
    const client = new Anthropic({ timeout: 30_000, maxRetries: 1 });
    const params = {
      model: MODEL,
      max_tokens: maxTokens,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user" as const, content: user }],
    };
    // Cast: the server-side fallback fields may be newer than this SDK's type definitions.
    const res = await client.beta.messages.create(params as unknown as Parameters<typeof client.beta.messages.create>[0]);
    const msg = res as unknown as { stop_reason: string; content: { type: string; text?: string }[] };
    if (msg.stop_reason === "refusal") return null;
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
    return text || null;
  } catch {
    return null;
  }
}
