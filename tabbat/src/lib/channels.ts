/**
 * Channel adapters for basic phones and chat apps. They never read or store
 * the sender's phone number or chat id beyond replying to the request.
 */
import * as T from "./tabbat";
import { BIG_WORDS, STRINGS, fill } from "./i18n";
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

export async function smsReply(text: string, lang?: Lang): Promise<string> {
  const t = text.trim();
  const status = t.match(/^(?:status|ticket)\s+(TQ[-\s]?[0-9A-Z]{4})$/i) ?? t.match(/^(TQ[-\s]?[0-9A-Z]{4})$/i);
  if (status) return clip(ticketLine(status[1].replace(/\s/, "-").toUpperCase().replace(/^TQ(?!-)/, "TQ-"), lang ?? "en"), SMS_MAX);
  if (!t || /^(help|start|menu)$/i.test(t))
    return "Tabbat: send a check code (e.g. TB-7K3Q) or paste a message to check it. Send STATUS and your ticket (e.g. STATUS TQ-4M9X) for updates.";
  const r = await T.verify(t, { channel: "sms", lang });
  return isBareCheckCode(t) ? codeReply(r, SMS_MAX) : clip(r.short, SMS_MAX);
}

function ticketLine(ticket: string, lang: Lang): string {
  const s = T.ticketStatus(ticket, lang);
  if (!s.found) return `Tabbat: no ticket ${ticket}.`;
  if (s.answer) return `🔎 ${STRINGS[lang].factcheck.headline}: ${s.answer.summary}`;
  return s.status === "dismissed" ? `Tabbat ${ticket}: reviewed, no verdict published.` : `Tabbat ${ticket}: still with fact-checkers. Rely on official INEC channels until then.`;
}

const MENU: Record<Lang, { main: string; code: string; ticket: string; lang: string }> = {
  en: { main: "Tabbat election check\n1. Check a code\n2. Ticket status\n3. Language", code: "Enter the check code at the end of the message (e.g. TB7K3Q):", ticket: "Enter your ticket (e.g. TQ4M9X):", lang: "Choose language\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  pcm: { main: "Tabbat election check\n1. Check code\n2. Ticket status\n3. Language", code: "Put the check code wey dey end of the message (e.g. TB7K3Q):", ticket: "Put your ticket (e.g. TQ4M9X):", lang: "Choose language\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  ha: { main: "Tabbat binciken zaɓe\n1. Duba lamba\n2. Matsayin tikiti\n3. Harshe", code: "Shigar da lambar tantancewa a ƙarshen sakon (misali TB7K3Q):", ticket: "Shigar da tikitinku (misali TQ4M9X):", lang: "Zaɓi harshe\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  yo: { main: "Tabbat àyẹ̀wò ìdìbò\n1. Ṣàyẹ̀wò kóòdù\n2. Ipò tíkẹ́ẹ̀tì\n3. Èdè", code: "Tẹ kóòdù tó wà ní ìparí ifiranṣẹ (àpẹẹrẹ TB7K3Q):", ticket: "Tẹ tíkẹ́ẹ̀tì rẹ (àpẹẹrẹ TQ4M9X):", lang: "Yan èdè\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
  ig: { main: "Tabbat nyocha ntuli aka\n1. Lelee koodu\n2. Ọnọdụ tiketi\n3. Asụsụ", code: "Tinye koodu dị na njedebe ozi ahụ (dịka TB7K3Q):", ticket: "Tinye tiketi gị (dịka TQ4M9X):", lang: "Họrọ asụsụ\n1. English\n2. Pidgin\n3. Hausa\n4. Yoruba\n5. Igbo" },
};

/** Africa's Talking USSD protocol: `text` is the "*"-joined input so far; reply starts with CON or END. */
export async function ussdReply(text: string): Promise<string> {
  let parts = text ? text.split("*") : [];
  let lang: Lang = "en";
  // Language selection: 3*<n> then continue with the main menu.
  while (parts[0] === "3") {
    if (parts.length === 1) return `CON ${MENU[lang].lang}`;
    lang = LANGS[Math.min(Math.max(parseInt(parts[1], 10) - 1, 0), 4)];
    parts = parts.slice(2);
  }
  const M = MENU[lang];
  if (parts.length === 0) return `CON ${M.main}`;
  if (parts[0] === "1") {
    if (parts.length === 1) return `CON ${M.code}`;
    const raw = parts[1].toUpperCase().replace(/[^0-9A-Z]/g, "");
    const code = `TB-${raw.replace(/^TB/, "")}`;
    const r = await T.verify(code, { channel: "ussd", lang });
    return `END ${codeReply(r, 175)}`;
  }
  if (parts[0] === "2") {
    if (parts.length === 1) return `CON ${M.ticket}`;
    const raw = parts[1].toUpperCase().replace(/[^0-9A-Z]/g, "");
    return `END ${clip(ticketLine(`TQ-${raw.replace(/^TQ/, "")}`, lang), 175)}`;
  }
  return `CON ${M.main}`;
}
