/**
 * Channel adapters for basic phones and chat apps. They never read or store
 * the sender's phone number or chat id beyond replying to the request.
 */
import * as T from "./tabbat";
import { BIG_WORDS, LABELS, STRINGS, fill } from "./i18n";
import { identifyLanguage } from "./langid";
import { isBlank, isDataError, isTooLong, parseTicket, ticketInput } from "./message";
import { isBareCheckCode } from "./normalize";
import { LANGS, type Lang, type VerifyResult } from "./types";

const SMS_MAX = 459; // three concatenated SMS

function clip(s: string, n: number) {
  return s.length <= n ? s : `${s.slice(0, n - 1)}…`;
}

/**
 * A check code proves only the original notice, not the text someone received
 * with it. The "compare" line always fits; the notice text is cut if needed.
 */
export function codeReply(r: VerifyResult, max: number): string {
  if (!r.message) return clip(r.short, max);
  const S = STRINGS[r.lang];
  const long = r.short.replace(fill(S.codeOnly, { text: r.message.text.slice(0, 200) }), "").trim();
  const mark = r.outcome === "outdated" ? "⚠️" : "✅";
  const why = r.outcome === "outdated" ? r.outdatedReason : undefined;
  const title = why === "revoked" || why === "not-yet-valid" ? BIG_WORDS[r.lang][why] : r.headline;
  const brief = `${mark} ${title}: ${r.message.issuer.shortName}, ${r.message.checkCode}.${r.current ? ` → ${r.current.checkCode}.` : ""}`;
  const frame = fill(S.codeOnly, { text: "" }).length;
  const head = max - long.length - 1 - frame >= 100 ? long : brief;
  return `${head} ${fill(S.codeOnly, { text: clip(r.message.text, Math.max(12, max - head.length - 1 - frame)) })}`;
}

/** A plain reply when no answer can be given, or undefined for any other error. */
export function problemReply(e: unknown, text: string, lang?: Lang): string | undefined {
  const L = LABELS[lang ?? identifyLanguage(text.slice(0, 1000)).lang];
  return isTooLong(e) ? L.tooLong : isDataError(e) ? L.registryBroken : undefined;
}

export async function smsReply(text: string, lang?: Lang): Promise<string> {
  const t = text.trim();
  if (isBlank(t) || /^(help|start|menu)$/i.test(t)) return LABELS[lang ?? "en"].smsHelp;
  try {
    const ticket = parseTicket(t);
    if (ticket) return ticketLine(ticket, lang, SMS_MAX);
    const r = await T.verify(t, { channel: "sms", lang });
    return isBareCheckCode(t) ? codeReply(r, SMS_MAX) : T.withContext(r, T.withSourceLink(r, r.short, SMS_MAX), SMS_MAX);
  } catch (e) {
    const reply = problemReply(e, t, lang);
    if (reply) return reply;
    throw e;
  }
}

/** Without a chosen language, a ticket is answered in the language of the message it was given for. */
export function ticketLine(ticket: string, chosen: Lang | undefined, max: number): string {
  const lang = chosen ?? T.ticketLang(ticket);
  const s = T.ticketStatus(ticket, lang);
  const L = LABELS[lang];
  if (!s.found) return clip(fill(L.smsTicketNone, { ticket }), max);
  if (s.answer) {
    // Name the claim that was checked, so nobody reads the answer as being about something else.
    const small = max < 300;
    const claim = fill(L.claimChecked, { claim: clip(s.answer.claim.replace(/[.\s]+$/, ""), small ? 70 : 140) });
    const head = small ? "" : `${STRINGS[lang].factcheck.headline}. `;
    return clip(`🔎 ${head}${claim} ${STRINGS[lang].ratings[s.answer.rating]}: ${s.answer.summary}`, max);
  }
  return clip(fill(s.status === "dismissed" ? L.smsTicketDismissed : L.smsTicketOpen, { ticket }), max);
}

const MENU: Record<Lang, { main: string; code: string; ticket: string; lang: string }> = {
  en: { main: "Tabbat election check\n1. Check a code\n2. Ticket status\n3. Language", code: "Enter the check code at the end of the message (e.g. TB7K3Q):", ticket: "Enter your ticket (e.g. TQ4M9X):", lang: "Choose language\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  pcm: { main: "Tabbat election check\n1. Check code\n2. How ticket dey go\n3. Language", code: "Put the check code wey dey end of the message (e.g. TB7K3Q):", ticket: "Put your ticket (e.g. TQ4M9X):", lang: "Choose your language\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  ha: { main: "Tabbat binciken zaɓe\n1. Duba lamba\n2. Matsayin tikiti\n3. Harshe", code: "Shigar da lambar dubawa a ƙarshen saƙon (misali TB7K3Q):", ticket: "Shigar da tikitinku (misali TQ4M9X):", lang: "Zaɓi harshe\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  yo: { main: "Tabbat àyẹ̀wò ìdìbò\n1. Ṣàyẹ̀wò kóòdù\n2. Ipò tíkẹ́ẹ̀tì\n3. Èdè", code: "Tẹ kóòdù tó wà ní ìparí ìfiránṣẹ́ (àpẹẹrẹ TB7K3Q):", ticket: "Tẹ tíkẹ́ẹ̀tì rẹ (àpẹẹrẹ TQ4M9X):", lang: "Yan èdè\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  ig: { main: "Tabbat nyocha ntuli aka\n1. Lelee koodu\n2. Ọnọdụ tiketi\n3. Asụsụ", code: "Tinye koodu dị na njedebe ozi ahụ (dịka TB7K3Q):", ticket: "Tinye tiketi gị (dịka TQ4M9X):", lang: "Họrọ asụsụ\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
};

/** The check code in a USSD answer, or null if it cannot be one. */
function ussdCode(raw: string): string | null {
  const s = raw.length > 40 ? "" : raw.normalize("NFKC").toUpperCase().replace(/[\s.\-]/g, "");
  const rest = /^TB[0-9A-Z]{4}$/.test(s) ? s.slice(2) : s;
  if (!/^[0-9A-HJKMNP-TV-Z]{4}$/.test(rest)) return null;
  // "TB12" is usually a code cut short, unless a notice really has those four characters.
  if (rest === s && s.startsWith("TB") && !T.noticeByCode(`TB-${s}`)) return null;
  return `TB-${rest}`;
}

const firstOf = <X>(list: string[], f: (s: string) => X | null): X | null => {
  for (const s of list) {
    const v = f(s);
    if (v !== null) return v;
  }
  return null;
};

/**
 * Africa's Talking USSD protocol: `text` is the "*"-joined input so far; reply
 * starts with CON or END. A wrong answer is asked again, and stays in `text`,
 * so wrong answers are skipped when it is read.
 */
export async function ussdReply(text: string): Promise<string> {
  let parts = text ? text.split("*").map((p) => p.trim()) : [];
  let lang: Lang = "en";
  for (;;) {
    while (parts.length && !/^[123]$/.test(parts[0])) parts = parts.slice(1);
    if (parts[0] !== "3") break;
    const at = parts.findIndex((p, i) => i > 0 && /^[1-5]$/.test(p));
    if (at < 0) return `CON ${MENU[lang].lang}`;
    lang = LANGS[Number(parts[at]) - 1];
    parts = parts.slice(at + 1);
  }
  const M = MENU[lang];
  if (parts.length === 0) return `CON ${M.main}`;
  try {
    if (parts[0] === "1") {
      const code = firstOf(parts.slice(1), ussdCode);
      if (!code) return parts.at(-1) && parts.length > 1 ? `CON ${LABELS[lang].badCode}` : `CON ${M.code}`;
      return `END ${codeReply(await T.verify(code, { channel: "ussd", lang }), 175)}`;
    }
    const ticket = firstOf(parts.slice(1), ticketInput);
    return ticket ? `END ${ticketLine(ticket, lang, 175)}` : `CON ${M.ticket}`;
  } catch (e) {
    const reply = problemReply(e, text, lang);
    if (reply) return `END ${clip(reply, 175)}`;
    throw e;
  }
}
