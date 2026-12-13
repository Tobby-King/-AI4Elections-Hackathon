/**
 * WhatsApp channel via the official WhatsApp Business Cloud API (Meta).
 *
 * Voters forward a message, or send a check code or "STATUS TQ-XXXX", to the
 * Tabbat WhatsApp number. Tabbat replies in the same chat, quoting their
 * message. Replies to user-initiated messages fall inside WhatsApp's 24-hour
 * customer-service window, so no message templates are needed.
 *
 * Privacy: the sender's WhatsApp ID is used only to send the reply and is
 * never stored. Message ids are kept as salted hashes, in memory, to ignore
 * Meta's webhook retries.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "./crypto";
import { problemReply } from "./channels";
import { takeToken } from "./http";
import { CONTEXT, LABELS, STRINGS, fill, formatDate, nameText } from "./i18n";
import { isBlank, parseTicket } from "./message";
import { changedWords } from "./similarity";
import * as T from "./tabbat";
import type { Lang, VerifyResult } from "./types";

const REQUIRED = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"] as const;

export function whatsappConfig() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  return { ready: missing.length === 0, missing, version: process.env.WHATSAPP_GRAPH_VERSION ?? "v21.0", phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID };
}

/** GET handshake when the webhook is registered in the Meta app dashboard. */
export function verifySubscription(params: URLSearchParams): string | null {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token) return null;
  if (params.get("hub.mode") === "subscribe" && safeEqual(params.get("hub.verify_token") ?? "", token)) {
    const c = params.get("hub.challenge") ?? "";
    return /^[\w-]{1,200}$/.test(c) ? c : null;
  }
  return null;
}

/** Checks X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app secret). */
export function validSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
  return safeEqual(header, expected);
}

// ---------------------------------------------------------------------------
// Reply formatting (WhatsApp markdown: *bold*, _italic_)

const MAX = 4000;

export function formatReply(r: VerifyResult): string {
  const icon = { verified: "✅", altered: "⛔", outdated: "⚠️", factcheck: "🔎", unverified: "⏳" }[r.outcome];
  const L = LABELS[r.lang];
  const lines = [`${icon} *${r.headline}*`, "", r.body];
  if (r.outcome === "altered" && r.diff) {
    const { removed, added } = changedWords(r.diff);
    if (removed.length) lines.push("", `*${L.waOriginal}* ${removed.join(" … ")}`);
    if (added.length) lines.push(`*${L.waCopy}* ${added.join(" … ")}`);
    if (r.message) lines.push("", `_${fill(L.waReal, { code: r.message.checkCode })}_`, r.message.text);
  }
  if (r.outcome === "outdated" && r.current) lines.push("", `_${fill(L.waCurrent, { code: r.current.checkCode })}_`, r.current.text);
  if (r.outcome === "factcheck" && r.factCheck) {
    lines.push("", `_${fill(L.waSource, { x: r.factCheck.source.name.replace(/\s*\(synthetic\)/, "") })}_`);
    // A real outlet's check carries its link, so the voter can read it there.
    if (r.factCheck.source.url?.startsWith("https://")) lines.push(r.factCheck.source.url);
  }
  if (r.outcome === "verified" && r.message) lines.push("", `_${fill(L.waEntry, { code: r.message.checkCode, n: String(r.message.seq) })}_`);
  // Context, not a verdict: the current signed notice on the same topic (related-notice.ts).
  const n = r.outcome === "unverified" ? r.context?.notices.find((x) => x.status === "current") : undefined;
  if (n) lines.push("", `*${CONTEXT[r.lang].heading}*`, `_${CONTEXT[r.lang].note}_`, fill(CONTEXT[r.lang].short, { issuer: n.issuer.shortName, code: n.checkCode, until: formatDate(n.validUntil, r.lang) }), `${n.title}: ${n.text}`);
  lines.push("", `_${STRINGS[r.lang].disclaimer}_`);
  const out = lines.join("\n");
  return out.length <= MAX ? out : `${out.slice(0, MAX - 1)}…`;
}

/** A greeting in a Nigerian language is answered in that language. */
const GREETINGS: Record<string, Lang> = { sannu: "ha", bawo: "yo", kedu: "ig", "how far": "pcm" };

/** Turns one incoming WhatsApp text into Tabbat's reply. */
export async function replyFor(text: string): Promise<string> {
  const t = text.trim();
  const hello = t.match(/^(hi|hello|hey|start|menu|help|sannu|bawo|kedu|how far)\b[!.]?$/i);
  if (isBlank(t) || hello) return LABELS[GREETINGS[hello?.[1].toLowerCase() ?? ""] ?? "en"].waWelcome;
  const code = parseTicket(t);
  if (code) {
    const lang = T.ticketLang(code);
    const L = LABELS[lang];
    const s = T.ticketStatus(code, lang);
    if (!s.found) return fill(L.waTicketNone, { ticket: code });
    if (s.answer) return `🔎 *${STRINGS[lang].factcheck.headline}* (${code})\n\n${fill(L.claimChecked, { claim: s.answer.claim })} ${STRINGS[lang].ratings[s.answer.rating]}: ${s.answer.summary}\n\n_${fill(L.waSource, { x: nameText(s.answer.source.name, lang) })}_`;
    return fill(s.status === "dismissed" ? L.waTicketDismissed : L.waTicketOpen, { ticket: code });
  }
  try {
    return formatReply(await T.verify(t, { channel: "whatsapp" }));
  } catch (e) {
    const reply = problemReply(e, t);
    if (reply) return reply;
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Webhook payload handling

interface WaMessage {
  id: string;
  from: string;
  type: string;
  /** Seconds since 1970, set by Meta and covered by the signature. */
  timestamp?: string;
  text?: { body: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string };
  button?: { text: string };
  interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
}

interface WaPayload {
  object?: string;
  entry?: { changes?: { field?: string; value?: { messages?: WaMessage[] } }[] }[];
}

const MAX_SEEN = 20_000;
const MAX_AGE = 24 * 3600_000;
const seen = new Map<string, number>();
const SALT = randomBytes(16).toString("hex");

/** True once per message. Ids are kept for 24 hours, the same time after which old messages are refused. */
function firstTime(messageId: string): boolean {
  const k = createHash("sha256").update(SALT + messageId).digest("base64url");
  const now = Date.now();
  // Oldest entries are first, so stop at the first one still needed.
  for (const [key, at] of seen) {
    if (now - at <= MAX_AGE && seen.size < MAX_SEEN) break;
    seen.delete(key);
  }
  if (seen.has(k)) return false;
  seen.set(k, now);
  return true;
}

/** A captured message sent again later is refused. WhatsApp only allows replies within 24 hours anyway. */
function tooOld(m: WaMessage): boolean {
  if (m.timestamp === undefined) return false;
  const at = Number(m.timestamp) * 1000;
  return !Number.isFinite(at) || Math.abs(Date.now() - at) > MAX_AGE;
}

function messageText(m: WaMessage): string | null {
  return m.text?.body ?? m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
}

export type Sender = (to: string, body: string, replyToMessageId: string) => Promise<void>;

export async function handlePayload(payload: WaPayload, send: Sender = sendText): Promise<number> {
  let handled = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const m of change.value?.messages ?? []) {
        if (typeof m?.id !== "string" || typeof m.from !== "string" || tooOld(m) || !firstTime(m.id)) continue;
        // One sender cannot flood the queue. The number is only hashed, in memory.
        if (!takeToken(`whatsapp|${m.from}`, 20)) continue;
        const text = messageText(m);
        const reply = text
          ? await replyFor(text)
          : m.type === "audio"
            ? "🎙️ Voice notes are not supported yet. Please send the message as text, or the check code at the end of it."
            : "Please send the message as text, or the check code at the end of it (like TB-7K3Q). Images and videos without text cannot be checked yet.";
        await send(m.from, reply, m.id);
        handled++;
      }
    }
  }
  return handled;
}

/** Sends a text reply that quotes the voter's message. */
export async function sendText(to: string, body: string, replyToMessageId: string): Promise<void> {
  const cfg = whatsappConfig();
  if (!cfg.ready) throw new Error(`WhatsApp is not configured: missing ${cfg.missing.join(", ")}`);
  const base = process.env.WHATSAPP_API_BASE ?? "https://graph.facebook.com";
  const res = await fetch(`${base}/${cfg.version}/${cfg.phoneNumberId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", ...(replyToMessageId ? { context: { message_id: replyToMessageId } } : {}), text: { preview_url: false, body } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`WhatsApp send failed ${res.status}`); // Meta's reply can hold the phone number, so it is never logged.
}
