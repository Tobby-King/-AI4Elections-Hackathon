/**
 * Text normalisation.
 *
 * A message forwarded through WhatsApp, Telegram or SMS picks up artefacts that
 * are not changes in meaning: "Forwarded" banners, *bold* markers, emoji, curly
 * quotes, doubled spaces, a date written "20/02/2027" instead of
 * "Saturday, 20th February 2027". Normalisation removes those so that a genuine
 * signed message still matches its fingerprint after forwarding, while any
 * change in a word, number, place or date still changes the fingerprint.
 */

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const WEEKDAYS = /\b(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b,?/gi;

/** Check codes look like TB-7K3Q (Crockford base32, no I, L, O or U). */
export const CHECK_CODE_RE = /\bTB[-\s]?([0-9A-HJKMNP-TV-Z]{4})\b/i;

const QUOTE_MARKER = /^[ \t]*>+[ \t]?/gm;
// A banner line may carry emoji or chat formatting around it ("*Forwarded*", "🚨 Forwarded").
const FORWARD_BANNER = /^[^\p{L}\p{N}\n]*(?:forwarded(?: many times)?|fwd?|fw|-+\s*forwarded message\s*-+)[^\p{L}\p{N}\n]*$/gimu;

// Footer that Tabbat appends to signed broadcasts; never part of the signed body.
const CHECK_FOOTER = /(?:^|\n)\s*(?:verify|check)(?: code)?\s*(?:at [^\n:]+)?:?\s*TB[-\s]?[0-9A-Z]{4}[^\n]*/gi;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function canonicalYear(y: string): number {
  const n = parseInt(y, 10);
  return y.length === 2 ? 2000 + n : n;
}

function isoDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Rewrites the common Nigerian date formats to ISO yyyy-mm-dd, without day names. */
export function canonicaliseDates(s: string): string {
  return datesToIso(s.replace(WEEKDAYS, " "));
}

function datesToIso(s: string): string {
  const month = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const ord = "(\\d{1,2})(?:st|nd|rd|th)?";
  let out = s;
  // 20th February, 2027 / 20 Feb 2027 / 20th of February 2027
  out = out.replace(new RegExp(`\\b${ord}\\s+(?:of\\s+)?${month}\\.?,?\\s+(\\d{4})\\b`, "gi"), (m, d, mo, y) =>
    isoDate(canonicalYear(y), MONTHS[mo.toLowerCase()], parseInt(d, 10)) ?? m,
  );
  // February 20th, 2027 / Feb 20 2027
  out = out.replace(new RegExp(`\\b${month}\\.?\\s+${ord},?\\s+(\\d{4})\\b`, "gi"), (m, mo, d, y) =>
    isoDate(canonicalYear(y), MONTHS[mo.toLowerCase()], parseInt(d, 10)) ?? m,
  );
  // 20/02/2027, 20-02-2027, 20.02.27 (day first, as written in Nigeria)
  out = out.replace(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})\b/g, (m, d, mo, y) =>
    isoDate(canonicalYear(y), parseInt(mo, 10), parseInt(d, 10)) ?? m,
  );
  // 2027-02-20 already canonical; normalise single digits 2027-2-5
  out = out.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (m, y, mo, d) =>
    isoDate(parseInt(y, 10), parseInt(mo, 10), parseInt(d, 10)) ?? m,
  );
  return out;
}

/** 8:30am, 8.30 a.m., 08:30 → 08:30; 2:30pm → 14:30. */
export function canonicaliseTimes(s: string): string {
  return s
    .replace(/\b(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m\b\.?/gi, (_m, h, mi, ap) => {
      let hh = parseInt(h, 10) % 12;
      if (ap.toLowerCase() === "p") hh += 12;
      return `${pad(hh)}:${mi}`;
    })
    .replace(/\b(\d{1,2})\s*([ap])\.?\s*m\b\.?/gi, (_m, h, ap) => {
      let hh = parseInt(h, 10) % 12;
      if (ap.toLowerCase() === "p") hh += 12;
      return `${pad(hh)}:00`;
    })
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h, mi) => `${pad(parseInt(h, 10))}:${mi}`);
}

/** Removes forwarding banners, chat formatting and the Tabbat footer, keeping words intact. */
export function stripArtefacts(raw: string): string {
  let s = raw.normalize("NFKC");
  // Order matters: emoji and formatting first, so banners and footers are recognisable on their own lines.
  s = s
    .replace(/[\u200B-\u200D\u2060\uFEFF\uFE0E\uFE0F]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu, " ")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/`{1,3}/g, "");
  s = s.replace(QUOTE_MARKER, "");
  s = s.replace(FORWARD_BANNER, "");
  s = s.replace(CHECK_FOOTER, "\n");
  s = s.replace(/(^|\s)[*_~]+|[*_~]+(?=\s|$|[.,;:!?])/g, "$1");
  return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Full normalisation used for fingerprints. The output is lower case, has
 * canonical dates and times, no punctuation except inside dates and times,
 * and single spaces.
 */
export function normalize(raw: string): string {
  let s = stripArtefacts(raw).toLowerCase();
  s = canonicaliseDates(s);
  s = canonicaliseTimes(s);
  s = s.replace(/(\d),(\d{3})\b/g, "$1$2"); // 10,000 → 10000
  s = s.replace(/\bno\.\s*(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
  s = s.replace(/[^\p{L}\p{M}\p{N}:\-\s]+/gu, " ").replace(/(?<!\d)-|-(?!\d)/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

/** Extracts a Tabbat check code (TB-XXXX) from text, if present. */
export function extractCheckCode(raw: string): string | null {
  const m = raw.normalize("NFKC").match(CHECK_CODE_RE);
  return m ? `TB-${m[1].toUpperCase()}` : null;
}

/** True when the text is only a check code (as sent by SMS or USSD). */
export function isBareCheckCode(raw: string): boolean {
  return /^\s*TB[-\s]?[0-9A-HJKMNP-TV-Z]{4}\s*$/i.test(raw.normalize("NFKC"));
}

// ---------------------------------------------------------------------------
// Issuer-name detection, resistant to lookalike spellings (I.N.E.C, lNEC, 1NEC)

const CONFUSABLES: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s",
  "l": "i", "|": "i", "!": "i", "і": "i", "е": "e", "о": "o", "а": "a", "с": "c", "ν": "v",
};

/** Folds lookalike characters so "lNEC", "1NEC" and "I.N.E.C." all become "inec". */
export function skeleton(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split("")
    .map((c) => CONFUSABLES[c] ?? c)
    .join("")
    .replace(/[^a-z0-9 ]/g, "");
}

// ---------------------------------------------------------------------------
// Word tokens for diffs. Each token keeps its display form and a comparison key.

export interface Token {
  text: string;
  key: string;
}

export function tokenize(raw: string): Token[] {
  const cleaned = cleanCopy(raw);
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    // Light key for diffs: keep every word (weekdays included) so nothing silently disappears from the view.
    .map((text) => ({ text, key: text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{S}\p{Cf}%?@#.,/]+|[.,/]+(?!\p{N})|(?<!\p{N})[.,/]+/gu, "") }))
    .filter((t) => t.key.length > 0);
}

// ---------------------------------------------------------------------------
// Second check after a fingerprint match. normalize() drops things that can
// carry meaning (day names, signs, crossed-out words, the rest of a check-code
// line). Fingerprints of signed notices depend on it, so it must not change.
// Nothing is called official unless the stricter form below is identical too.

const WEEKDAY = "(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?";
const DAY_INDEX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

// A quote mark at the start of a line. Before a number it may mean "more than", so it stays.
const COPY_QUOTE = /^[ \t]*>+[ \t]?(?![\s>]*[\d₦])/gm;
const COPY_BANNER = /^[ \t*_-]*(?:forwarded(?: many times)?|fwd?|fw|-+\s*forwarded message\s*-+)[ \t*_:-]*$/gim;

/**
 * The line Tabbat adds under a signed broadcast (see broadcastText in the issuer
 * page). The whole line must be exactly this. Any other word on the line is kept,
 * so it counts as a change. verify() also compares the code with the notice.
 */
const OWN_FOOTER = /^[ \t]*(?:verify|check)(?: code)?(?: at tabbat\.ng)?[ \t]*:?[ \t]*TB[-\s]?[0-9A-HJKMNP-TV-Z]{4}(?: at tabbat\.ng(?: or sms it to 32082)?)?[ \t]*\.?[ \t]*$/gim;

/** Decoration people add when forwarding. Anything else (crosses, other flags, boxed letters) is kept and counts as a change. */
const DECORATION = /(?:🇳🇬|[🚨📢📣🔔🗳📌📍📝📄📰👉👇👆🙏🤝👍👏💪💚❤🤍✅✔☑🟢🔴⚠❗⭐🌟✨➡🔥🎉😀😃😄😊🙂][\u{1F3FB}-\u{1F3FF}]?)/gu;

/**
 * Drops a day name only when it stands right before a full date and is the
 * correct day for that date. A wrong day, or a day with no date, stays.
 */
function dropCorrectWeekday(s: string): string {
  return s.replace(new RegExp(`\\b${WEEKDAY}\\b\\.?,?\\s+(?:the\\s+)?(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "gi"), (m, day, y, mo, d) => {
    const t = new Date(Date.UTC(+y, +mo - 1, +d));
    return t.getUTCDate() === +d && DAY_INDEX[day.slice(0, 3).toLowerCase()] === t.getUTCDay() ? "" : m;
  });
}

function exactTimes(s: string): string {
  // Only real 12-hour times change form. "20:30am" stays as written.
  const to24 = (h: string, mi: string, ap: string, m: string) => {
    const n = parseInt(h, 10);
    if (n < 1 || n > 12 || parseInt(mi, 10) > 59) return m;
    return `${pad((n % 12) + (ap.toLowerCase() === "p" ? 12 : 0))}:${mi}`;
  };
  return s
    .replace(/(?<![\d:.])(\d{1,2})[:.](\d{2})\s*([ap])\.?\s*m\b\.?/gi, (m, h, mi, ap) => to24(h, mi, ap, m))
    .replace(/(?<![\d:.])(\d{1,2})\s*([ap])\.?\s*m\b\.?/gi, (m, h, ap) => to24(h, "00", ap, m))
    .replace(/(?<![\d:])(\d):(\d{2})(?![\d:]|\s*[ap]\.?\s*m\b)/g, "0$1:$2");
}

/** Removes forwarding banners, decoration, chat formatting and the Tabbat footer, keeping words intact. */
function cleanCopy(raw: string): string {
  // Raised or lowered digits would turn into normal ones ("10²" into "102"), so they are marked first.
  let s = raw.replace(/[⁰¹²³⁴-⁹₀-₉]+/g, (m) => `^${m}`).normalize("NFKC");
  s = s
    .replace(/[­​-‎⁠﻿︎️]/g, "")
    .replace(DECORATION, " ")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/`{1,3}/g, "");
  s = s.replace(COPY_QUOTE, "");
  // ~words~ is shown crossed out in WhatsApp: that changes the meaning, so it is spelled out.
  s = s.replace(/~+(?=\S)([^~\n]*[^~\s])~+/g, "[crossed out] $1");
  // Formatting marks around words: *bold*, _italic_.
  s = s.replace(/(^|[^\p{L}\p{N}])[*_~]+(?=[\p{L}\p{N}"'(*_~])/gmu, "$1").replace(/([\p{L}\p{N}.,;:!?"')])[*_~]+(?![\p{L}\p{N}])/gu, "$1");
  s = s.replace(COPY_BANNER, "").replace(OWN_FOOTER, "");
  return s.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * The form two texts must share to be the same notice. Lower case, canonical dates and
 * times, single spaces. Only punctuation known to be harmless is dropped;
 * unknown signs are kept, so adding one counts as a change.
 */
export function exactForm(raw: string): string {
  let s = cleanCopy(raw);
  s = s.replace(/(\p{Ll})\.(\p{Lu})/gu, "$1. $2").toLowerCase(); // "vote.Any" is a missing space; "inec.gov.ng" stays whole
  s = dropCorrectWeekday(datesToIso(s));
  s = exactTimes(s);
  s = s.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) => (m[0] === "0" ? m : m.replace(/,/g, ""))); // 10,000 → 10000
  s = s.replace(/\bno\.\s*(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
  // Keep . , / - : _ when they join letters or digits ("9.5", "3/4", "8-12", "inec-gov.ng").
  s = s.replace(/(?<=[\p{L}\p{M}\p{N}])[./_\-](?=[\p{L}\p{N}])|(?<=\d)[:,](?=\d)/gu, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
  // Commas and sentence ends can change the meaning, so they must match ("No, voting is on"). Only the last one is free.
  s = s.replace(/[.!…]+(?=[\s"')\]]|$)/g, " \uf8f0 ").replace(/(\d{2}[:\ue03a]\d{2}) \uf8f0/g, "$1").replace(/[,;]/g, " \uf8f1 ").replace(/[\s\uf8f0\uf8f1"')\]]+$/u, "");
  s = s.replace(/\?/g, " ? ").replace(/[\p{Zs}\p{Zl}\p{Zp}\s]+/gu, " ");
  s = s.replace(/[!"'(),.:;*_\-/\[\]{}…·•«»]/g, " ");
  s = s.replace(/[]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));
  return s.replace(/\s+/g, " ").trim();
}

/** Every check code written in the text. */
export function allCheckCodes(raw: string): string[] {
  return [...raw.normalize("NFKC").matchAll(new RegExp(CHECK_CODE_RE.source, "gi"))].map((m) => `TB-${m[1].toUpperCase()}`);
}

/** True when `raw` is the signed text with harmless changes only. */
export function isHarmlessCopy(signed: string, raw: string, checkCode: string): boolean {
  const own = allCheckCodes(signed);
  // A correct day name may be dropped, never added.
  const days = (t: string) => cleanCopy(t).match(WEEKDAYS)?.length ?? 0;
  return days(raw) <= days(signed) && exactForm(signed) === exactForm(raw) && allCheckCodes(raw).every((c) => c === checkCode || own.includes(c));
}
