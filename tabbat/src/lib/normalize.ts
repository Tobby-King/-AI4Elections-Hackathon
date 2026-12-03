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

/** Rewrites the common Nigerian date formats to ISO yyyy-mm-dd. */
export function canonicaliseDates(s: string): string {
  const month = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const ord = "(\\d{1,2})(?:st|nd|rd|th)?";
  let out = s.replace(WEEKDAYS, " ");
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
  const cleaned = stripArtefacts(raw);
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    // Light key for diffs: keep every word (weekdays included) so nothing silently disappears from the view.
    .map((text) => ({ text, key: text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "") }))
    .filter((t) => t.key.length > 0);
}
