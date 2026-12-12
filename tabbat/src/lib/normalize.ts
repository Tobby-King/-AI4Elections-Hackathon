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

// The next three functions do what three regular expressions did before, letter
// for letter, but in one pass. The old patterns took seconds on a long row of
// hyphens or blank lines. Fingerprints depend on them, so output must not change.

const LINE_END = /[\n\r\u2028\u2029]/;
const PLAIN_SIGN = /[^\p{L}\p{N}\n]/u;

/** Removes "Forwarded" banner lines, which may carry signs around the word. */
function dropBanners(s: string): string {
  const units = [...s];
  const at: number[] = []; // index in units for each string index
  units.forEach((c, i) => { for (let k = 0; k < c.length; k++) at.push(i); });
  let out = "", from = 0;
  for (const m of s.matchAll(/forwarded message|forwarded(?: many times)?|fwd?/gi)) {
    const i0 = at[m.index];
    if (i0 < from) continue;
    let l = i0, r = i0 + m[0].length;
    if (/message$/i.test(m[0])) {
      while (l > from && /\s/.test(units[l - 1])) l--;
      while (r < units.length && /\s/.test(units[r])) r++;
      if (units[l - 1] !== "-" || l <= from || units[r] !== "-") continue;
    }
    while (l > from && PLAIN_SIGN.test(units[l - 1])) l--;
    while (r < units.length && PLAIN_SIGN.test(units[r])) r++;
    const dash = /message$/i.test(m[0]);
    if (l > 0 && !LINE_END.test(units[l - 1])) { while (l < i0 && !LINE_END.test(units[l])) l++; if (l >= i0) continue; l++; }
    if (r < units.length && units[r] !== "\n") { while (r > i0 + m[0].length && !LINE_END.test(units[r - 1])) r--; if (r <= i0 + m[0].length) continue; r--; }
    if (dash && (!units.slice(l, i0).includes("-") || !units.slice(i0 + m[0].length, r).includes("-"))) continue;
    out += units.slice(from, l).join("");
    from = r;
  }
  return out + units.slice(from).join("");
}

/** Removes check-code lines, with the blank lines above them, as fingerprints always have. */
function dropFooters(s: string): string {
  if (!/TB[-\s]?[0-9A-Z]{4}/i.test(s)) return s;
  const code = /TB[-\s]?[0-9A-Z]{4}/iy;
  const skip = (i: number) => { while (i < s.length && /\s/.test(s[i])) i++; return i; };
  const codeAt = (i: number) => { code.lastIndex = i; return code.test(s); };
  let out = "", from = 0;
  for (const m of s.matchAll(/(?:verify|check)(?: code)?/gi)) {
    if (m.index < from) continue;
    let w = m.index;
    while (w > from && /\s/.test(s[w - 1])) w--;
    let start = -1;
    if (w === 0) start = 0;
    else { const nl = s.indexOf("\n", w); if (nl >= 0 && nl < m.index) start = nl; }
    if (start < 0) continue;
    let end = -1;
    // " code" is optional: try with it, then without it.
    for (const len of / code$/i.test(m[0]) ? [m[0].length, m[0].length - 5] : [m[0].length]) {
      const i = skip(m.index + len);
      if (/^at /i.test(s.slice(i, i + 3))) {
        let e = i + 3;
        while (e < s.length && s[e] !== "\n" && s[e] !== ":") e++;
        if (e > i + 3) {
          const j = skip(s[e] === ":" ? e + 1 : e);
          if (codeAt(j)) end = j;
          else for (const c of s.slice(i + 4, e + 8).matchAll(/TB[-\s]?[0-9A-Z]{4}/gi)) if (i + 4 + c.index <= e) end = i + 4 + c.index;
        }
      }
      if (end < 0) { const j = skip(s[i] === ":" ? i + 1 : i); if (codeAt(j)) end = j; }
      if (end >= 0) break;
    }
    if (end < 0) continue;
    code.lastIndex = end;
    code.test(s);
    let stop = code.lastIndex;
    while (stop < s.length && s[stop] !== "\n") stop++;
    out += `${s.slice(from, start)}\n`;
    from = stop;
  }
  return out + s.slice(from);
}

/** Removes runs of * _ ~ beside a space, a sentence mark or an end of the text. */
function dropMarks(s: string): string {
  return s.replace(/[*_~]+/g, (run, i: number) => {
    const next = s[i + run.length];
    return i === 0 || /\s/.test(s[i - 1]) || next === undefined || /[\s.,;:!?]/.test(next) ? "" : run;
  });
}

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
  s = dropMarks(dropFooters(dropBanners(s)));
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

const HIDDEN = /[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/g;
/** Text with hidden characters gone and every kind of dash written "-". */
const showCode = (raw: string) => raw.normalize("NFKC").replace(HIDDEN, "").replace(/[\u2010-\u2015\u2212\u2043\uFE58]/g, "-");

/** A whole short message with quotes, bold marks, brackets and "check code:" taken off. */
function codeOnly(raw: string): string {
  if (raw.length > 5000) return "";
  const s = showCode(raw).replace(/["'“”‘’«»`*_~()[\]{}<>.,;:!?#|/\\]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > 60 ? "" : s.replace(/^(?:please )?(?:(?:check|verify) )?(?:(?:this|the|my) )?(?:check )?(?:code )?(?:is )?(?=TB)/i, "");
}

/** "TB ward" is two words. Without a hyphen a code must hold a digit. */
function bareCode(raw: string): string | null {
  const m = codeOnly(raw).match(/^TB( ?- ?| ?)([0-9A-HJKMNP-TV-Z]{4})$/i);
  return m && (m[1].includes("-") || /\d/.test(m[2])) ? `TB-${m[2].toUpperCase()}` : null;
}

/** Extracts a Tabbat check code (TB-XXXX) from text, if present. */
export function extractCheckCode(raw: string): string | null {
  const bare = bareCode(raw);
  if (bare) return bare;
  for (const m of showCode(raw).matchAll(new RegExp(CHECK_CODE_RE.source, "gi")))
    if (/^TB-/i.test(m[0]) || /\d/.test(m[1])) return `TB-${m[1].toUpperCase()}`;
  return null;
}

/** True when the text is only a check code (as sent by SMS or USSD). */
export function isBareCheckCode(raw: string): boolean {
  return bareCode(raw) !== null;
}

/** True when the text is only something like a check code, but not a possible one ("TB-123", "TB-12345"). */
export function looksLikeCheckCode(raw: string): boolean {
  const m = codeOnly(raw).match(/^TB( ?- ?| ?)([0-9A-Z]{1,8})$/i);
  return Boolean(m) && (m![1].includes("-") || /\d/.test(m![2])) && !isBareCheckCode(raw);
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

/** Lines Tabbat or a chat app adds. The whole line must be exactly this; any other word on it counts as a change. */
const COPY_BANNER = /^(?:forwarded(?: many times)?|fwd?|fw|-{1,40} ?forwarded message ?-{1,40}):?$/i;
const OWN_FOOTER = /^(?:verify|check)(?: code)?(?: at tabbat\.ng)? ?:? ?TB[- ]?[0-9A-HJKMNP-TV-Z]{4}(?: at tabbat\.ng(?: or sms it to 32082)?)? ?\.?$/i;

function dropAddedLines(s: string): string {
  return s.split("\n").filter((l) => {
    if (l.length > 200) return true;
    const t = l.trim().replace(/[ \t]+/g, " ");
    const bare = t.replace(/^[*_ -]{1,3}(?=[fF])/, "").replace(/[*_ -]{1,3}$/, "");
    return !(t && (COPY_BANNER.test(t) || COPY_BANNER.test(bare) || OWN_FOOTER.test(t)));
  }).join("\n");
}

/** A quote mark at the start of a line. Before a number it may mean "more than", so it stays. */
function dropQuoteMarks(s: string): string {
  return s.split("\n").map((l) => {
    const t = l.trimStart();
    let i = 0;
    while (t[i] === ">" || (i && t[i] === " " && t[i + 1] === ">")) i++; // "> > " is a quote in a quote
    if (!i) return l;
    const rest = t.slice(i).trimStart();
    return /^[\d₦]/.test(rest) ? l : rest;
  }).join("\n");
}

/**
 * Decoration people add when forwarding: Nigeria's flag, pointing and praying hands, hearts, ticks, stars,
 * megaphones and speakers, pins, clocks and calendars, phones, buildings, "!!" and "100".
 * Anything else (crosses, other flags, boxed letters, laughing faces) is kept and counts as a change.
 */
const DECORATION = /(?:🇳🇬|[🚨📢📣🔔🔊🔉🗣🗳📌📍📝📄📰📋📃👉👇👆👈☝🙏🤲🤝👍👏💪💚💙💛🧡💜❤🤍✅✔☑🟢🔴⚠❗❕‼⭐🌟✨➡↪🔥🎉😀😃😄😊🙂⏰⏱⌚🕐-🕧📅📆🗓☎📞📱🏛🏢🏫🏬🏤🏦💯][\u{1F3FB}-\u{1F3FF}]?)/gu;
const emojiName = (e: string) => e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, "");

/**
 * Drops a day name only when it stands right before a full date and is the
 * correct day for that date. A wrong day, or a day with no date, stays.
 */
function dropCorrectWeekday(s: string): string {
  s = s.replace(new RegExp(`\\b${WEEKDAY}\\b\\.?\\s?,?\\s+(?:the\\s+)?(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "gi"), (m, day, y, mo, d) => {
    const t = new Date(Date.UTC(+y, +mo - 1, +d));
    return t.getUTCDate() === +d && DAY_INDEX[day.slice(0, 3).toLowerCase()] === t.getUTCDay() ? "" : m;
  });
  // The same in Hausa, Yoruba and Igbo, with or without tone marks and dots.
  return s.normalize("NFD").replace(new RegExp(`(?<![\\p{L}\\p{M}])(${OTHER_DAY.source})(?![\\p{L}\\p{M}])\\s?,?\\s+(?=(\\d{4})-(\\d{2})-(\\d{2})\\b)`, "giu"), (m, day, y, mo, d) => {
    const t = new Date(Date.UTC(+y, +mo - 1, +d));
    return t.getUTCDate() === +d && otherDayIndex(day) === t.getUTCDay() ? "" : m;
  }).normalize("NFC");
}

/** Day names in Hausa (Lahadi = Sunday), Yoruba (Àìkú = Sunday, with or without "ọjọ́") and Igbo (Sọnde = Sunday). */
const OTHER_DAYS: string[][] = [
  ["lahadi", "aiku", "sonde"], ["litinin", "aje", "monde"], ["talata", "isegun", "tiuzdee"], ["laraba", "ojoru", "wenezdee"],
  ["alhamis", "ojobo", "tozdee"], ["juma'a", "jumma'a", "eti", "fraidee"], ["asabar", "abameta", "satodee"],
];
/** Letters may carry any marks, so "Àbámẹ́ta", "Abameta" and "ọjọ́ Àbámẹ́ta" all match. Text must be in NFD form. */
const loose = (w: string) => [...w].map((c) => `${c === "'" ? "['’]" : c}\\p{M}*`).join("");
const OTHER_DAY = new RegExp(`(?:${loose("ojo")}\\s+)?(?:${OTHER_DAYS.flat().map(loose).join("|")})`, "iu");
function otherDayIndex(day: string): number {
  const bare = day.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/’/g, "'").replace(/^ojo\s+/, "");
  return OTHER_DAYS.findIndex((names) => names.includes(bare));
}
/** Number of day names, in any of the five languages. */
function dayCount(text: string): number {
  const t = text.normalize("NFD");
  return (t.match(WEEKDAYS)?.length ?? 0) + (t.match(new RegExp(`(?<![\\p{L}\\p{M}])(?:${OTHER_DAY.source})(?![\\p{L}\\p{M}])`, "giu"))?.length ?? 0);
}

/** "Sat." and "Sat," are Saturday. Only a short name with a mark after it is read as a day ("sun" alone is a word). */
const SHORT_DAY: Record<string, string> = { mon: "monday", tue: "tuesday", tues: "tuesday", wed: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday", sat: "saturday", sun: "sunday" };
const longDayNames = (s: string) => s.replace(/\b(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.?(?=\s?,)|\b(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\.(?=\s(?:\d|to\b|-|–))/g, (_m, a, b) => SHORT_DAY[a ?? b]);

/** Hausa dates: "20 ga Fabrairu 2027" is 2027-02-20. */
const HA_MONTHS = ["janairu", "fabrairu", "maris", "afrilu", "mayu", "yuni", "yuli", "agusta", "satumba", "oktoba", "nuwamba", "disamba"];
const hausaDates = (s: string) => s.replace(new RegExp(`\\b(\\d{1,2}) ga (${HA_MONTHS.join("|")}),? (\\d{4})\\b`, "g"), (m, d, mo, y) => isoDate(+y, HA_MONTHS.indexOf(mo) + 1, +d) ?? m);

/**
 * Nigerian phone numbers in one form: "0800 000 0000", "0800-000-0000", "08000000000",
 * "+234 800 000 0000" and "(0800) 000 0000" are all 08000000000. Every digit still counts.
 */
const phoneNumbers = (s: string) => s.replace(/(?<![\d+])(?:\+?234[\s-]?\(?0?|\(?0)([789][01]\d)\)?[\s-]?(\d{3,4})[\s-]?(\d{3,4})(?![\d])/g, (m, a, b, c) => (b.length + c.length === 7 ? `0${a}${b}${c}` : m));

/** Naira amounts in one form: "N15,000", "NGN 15,000", "₦ 15000" and "₦15,000.00" are all ₦15000. */
const nairaAmounts = (s: string) => s.replace(/(?<![\p{L}\p{N}])(?:₦|NGN|N)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.00)?(?![\d,.]\d)/gu, (_m, a) => `₦${a.replace(/,/g, "")}`);

/** Marks that the sender may type or leave out: tone marks, dots, and each hooked Hausa letter. */
const FOLDS: Record<string, { find: RegExp; put: string }> = {
  tone: { find: /[̀́̂̄̌]/g, put: "" },
  dot: { find: /[̣̩̇]/g, put: "" },
  k: { find: /[ƙƘ]/g, put: "k" }, b: { find: /[ɓƁ]/g, put: "b" }, d: { find: /[ɗƊ]/g, put: "d" }, y: { find: /[ƴƳ]/g, put: "y" },
};
const foldMarks = (s: string, fold: Set<string>) => {
  if (!fold.size) return s;
  let t = s.normalize("NFD");
  for (const k of fold) t = t.replace(FOLDS[k].find, (c) => (FOLDS[k].put && c === c.toUpperCase() && c !== c.toLowerCase() ? FOLDS[k].put.toUpperCase() : FOLDS[k].put));
  return t.normalize("NFC");
};
/** A kind of mark is ignored only when one of the two texts has none of it: typed on a phone without them, or typed in full. */
function marksToFold(a: string, b: string): Set<string> {
  const na = a.normalize("NFD"), nb = b.normalize("NFD");
  const count = (t: string, re: RegExp) => t.match(new RegExp(re.source, "g"))?.length ?? 0;
  return new Set(Object.keys(FOLDS).filter((k) => (count(na, FOLDS[k].find) === 0) !== (count(nb, FOLDS[k].find) === 0)));
}

function exactTimes(s: string): string {
  // Only real 12-hour times change form. "20:30am" stays as written.
  // 10, 11 and 12 keep a mark, so a bare "10:30" is not "10:30am". A bare "2:30" stays apart from "02:30".
  const to24 = (h: string, mi: string, ap: string, m: string) => {
    const n = parseInt(h, 10), pm = ap.toLowerCase() === "p";
    if (n < 1 || n > 12 || parseInt(mi, 10) > 59) return m;
    const hour = (n % 12) + (pm ? 12 : 0);
    return `${pad(hour)}:${mi}${hour >= 10 && hour <= 12 ? "clock" : ""}`;
  };
  return s
    .replace(/(?<![\d:.])(\d{1,2})[:.](\d{2})\s?([ap])\.?\s?m\b\.?/gi, (m, h, mi, ap) => to24(h, mi, ap, m))
    .replace(/(?<![\d:.])(\d{1,2})\s?([ap])\.?\s?m\b\.?/gi, (m, h, ap) => to24(h, "00", ap, m));
}

/** Links, e-mail addresses and handles are compared exactly as typed, so they are set aside first. */
function setLinksAside(s: string, links: string[]): string {
  return s.split(/(\s+)/).map((t) => {
    if (t.length < 4 || t.length > 300 || !/[@./]/.test(t)) return t;
    let i = 0, j = t.length;
    while (i < j && `"'([{<`.includes(t[i])) i++;
    while (j > i && `"')]}>.,;:!?`.includes(t[j - 1])) j--;
    // Bold or italic marks on both sides are only looks.
    if (j - i > 2 && t[i] === "*" && t[j - 1] === "*") { i++; j--; }
    const core = t.slice(i, j);
    const isLink = /^https?:\/\//i.test(core) || /^www\./i.test(core) || /@[\p{L}\p{N}_*'.~-]/u.test(core) || /[\p{L}\p{N}-]\.[\p{L}]{2,}\//u.test(core)
      || (/^[\p{L}\p{N}][\p{L}\p{N}-]*(?:\.[\p{L}\p{N}-]{2,}){1,4}$/u.test(core) && !/\p{Ll}\.\p{Lu}/u.test(core) && /\.\p{L}{2,}$/u.test(core));
    if (!isLink) return t;
    links.push(core);
    return `${t.slice(0, i)} \uf8ea${links.length - 1}\uf8eb ${t.slice(j)}`;
  }).join("");
}

/** Removes forwarding banners, decoration, chat formatting and the Tabbat footer, keeping words intact. */
function cleanCopy(raw: string, keepEmoji: (e: string) => boolean = () => false, links: string[] = []): string {
  // Raised or lowered digits would turn into normal ones ("10²" into "102"), so they are marked first.
  // "‼" would become "!!", which is a sign; it is decoration, so it goes first.
  let s = raw.replace(/[⁰¹²³⁴-⁹₀-₉]+/g, (m) => `^${m}`).replace(/\u203C\uFE0F?/g, " ").normalize("NFKC");
  s = s
    .replace(/[\u00AD\u200B-\u200E\u2060\uFEFF\uFE0E\uFE0F\uE000-\uF8FF]/g, "")
    .replace(/\r\n?/g, "\n");
  s = dropSafeDirectionMarks(s)
    .replace(DECORATION, (e) => (keepEmoji(emojiName(e)) ? ` ${emojiName(e)} ` : " "))
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/```/g, "");
  s = dropAddedLines(dropQuoteMarks(s));
  s = setLinksAside(s, links);
  // ~words~ is shown crossed out in WhatsApp: that changes the meaning, so it is spelled out.
  s = s.replace(/~(?=[^\s~])([^~\n]+)~/g, "[crossed out] $1");
  // *bold* and _italic_ in pairs are only looks. A single mark is kept and counts as a change.
  // An emoji just inside the marks was removed above and left a space ("*🇳🇬 INEC:*").
  s = s.replace(/(?<![\p{L}\p{N}*])(\*{1,3}) ?(?=[^\s*])([^*]+)(?<=\S)\1(?![\p{L}\p{N}*])/gu, "$2");
  s = s.replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([^_]+)(?<=\S)\1(?![\p{L}\p{N}_])/gu, "$2");
  // `word` is WhatsApp's inline code: only looks, like bold.
  s = s.replace(/(?<![\p{L}\p{N}`])`(?=[^\s`])([^`\n]+)(?<=\S)`(?![\p{L}\p{N}`])/gu, "$1");
  return s.replace(/[ \t]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim();
}

/**
 * The form two texts must share to be the same notice. Lower case (links as typed),
 * canonical dates and times, single spaces. Only punctuation known to be harmless
 * is dropped; any other sign is kept, so adding one counts as a change.
 * `like` says which emoji and line breaks matter; without it, all do.
 */
export function exactForm(raw: string, like?: { emoji: Set<string>; lines: boolean; fold?: Set<string> }): string {
  const links: string[] = [];
  let s = foldMarks(cleanCopy(raw, (e) => !like || like.emoji.has(e), links), like?.fold ?? new Set());
  s = phoneNumbers(nairaAmounts(s));
  s = s.replace(/\n/g, like && !like.lines ? " " : " \uf8f2 ");
  s = s.replace(/(\p{Ll})\.(\p{Lu})/gu, "$1. $2").toLowerCase(); // "vote.Any" is a missing space
  s = dropCorrectWeekday(datesToIso(hausaDates(longDayNames(s))));
  s = exactTimes(s);
  s = s.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) => (m[0] === "0" ? m : m.replace(/,/g, ""))); // 10,000 → 10000
  s = s.replace(/\bno\.\s?(\d)/g, "number $1").replace(/\bpu\b/g, "polling unit");
  // Marks that join letters or digits stay as they are ("9.5", "3/4", "8-12", "can't").
  s = s.replace(/(?<=[\p{L}\p{M}\p{N}])[./_\-'](?=[\p{L}\p{N}])|(?<=\d)[:,](?=\d)/gu, (c) => String.fromCharCode(0xe000 + c.charCodeAt(0)));
  // Commas and sentence ends can change the meaning, so they must match. Only the last one is free.
  // Hearing "!" or "." is the same; "?" is not.
  s = s.replace(/(?<![.!…])[.!…]+(?=[\s"')\]]|$)/g, " \uf8f0 ").replace(/(\d{2}[:\ue03a]\d{2}) \uf8f0/g, "$1").replace(/[,;]/g, " \uf8f1 ");
  // A dash with spaces or a colon after a word is only layout. A dash against a number is a sign.
  // "Notice :" and "Notice:-" are the same layout.
  s = s.replace(/(?<=[\p{L}\p{N})]\s?):-?(?=\s)/gu, ":");
  s = s.replace(/(?<=\s)-{1,3}(?=\s)/g, " ").replace(/(?<=[\p{L}\p{N}):]):(?=\s|$)/gu, " ").replace(/(?<=[\p{L}\p{N})] ):(?=\s)/gu, " ");
  let end = s.length;
  while (end > 0 && /[\s\uf8f0\uf8f1\uf8f2]/.test(s[end - 1])) end--;
  s = s.slice(0, end);
  s = s.replace(/([^\p{L}\p{M}\p{N}\s\ue000-\uf8ff])/gu, " $1 ");
  s = s.replace(/[\ue000-\ue0ff]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe000));
  s = s.replace(/\uf8ea(\d+)\uf8eb/g, (_m, i) => `\uf8ea${links[+i]}\uf8eb`);
  return s.replace(/\s+/g, " ").trim();
}

/** Every check code written in the text, whatever dash or hidden characters it uses. */
export function allCheckCodes(raw: string): string[] {
  return [...showCode(raw).matchAll(new RegExp(CHECK_CODE_RE.source, "gi"))].map((m) => `TB-${m[1].toUpperCase()}`);
}

/** True when `raw` is the signed text with harmless changes only. */
export function isHarmlessCopy(signed: string, raw: string, checkCode: string): boolean {
  const own = allCheckCodes(signed);
  // Lines and prefixes that chat and mail apps add are set aside on both sides.
  const a = forwardedCore(signed), b = forwardedCore(raw);
  // Emoji and line breaks the issuer signed must match. Others may be added by whoever forwards it.
  // Tone marks, dots and hooked letters may be left out or typed in full, but not changed one by one.
  const like = { emoji: new Set([...a.normalize("NFKC").matchAll(DECORATION)].map((m) => emojiName(m[0]))), lines: cleanCopy(a).includes("\n"), fold: marksToFold(a, b) };
  // A correct day name may be dropped, never added.
  const days = (t: string) => dayCount(cleanCopy(t));
  return days(b) <= days(a) && exactForm(a, like) === exactForm(b, like) && allCheckCodes(raw).every((c) => c === checkCode || own.includes(c));
}

// ---------------------------------------------------------------------------
// Forwarding wrappers. Chat and mail apps put lines and prefixes around a message.
// They are set aside before comparing. Only these exact shapes are; any other
// added word still counts as a change.

/** Words that would make a sender name or a channel name a comment on the notice. */
const NOT_A_NAME = /(?<![\p{L}\p{N}])(?:fake|false|hoax|lies?|liar|scam|fraud|wrong|old|outdated|expired|cancell?ed|postponed|not|no|never|ignore|beware|warning|rumou?rs?|untrue|debunk(?:ed)?|joke|satire|parody|propaganda|breaking|urgent|correction|ƙarya|karya|iro|ugha|ụgha)(?![\p{L}\p{N}])/iu;
const isName = (n: string) => n.length <= 40 && /^[\p{L}\p{M}\p{N}\s+.'’()-]+$/u.test(n) && n.trim().split(/\s+/).length <= 5 && !NOT_A_NAME.test(n);
/** A line with only signs around it, in small letters, single spaces. */
const bareLine = (l: string) => l.normalize("NFKC").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/\s+/g, " ").toLowerCase();
const APP_LINE = /^(?:as received|forwarded as received|forwarded(?: message| many times)?|original message|fwd?|fw)$/;
const isAppLine = (l: string) => APP_LINE.test(l) || (/^forwarded from /.test(l) && isName(l.slice(15)));
const isMailTrailer = (l: string) => /^get outlook for (?:android|ios|iphone)$/.test(l) || (/^sent (?:from|via) /.test(l) && isName(l.replace(/^sent (?:from|via) (?:my )?/, "")));
const CHAT_TIME = "\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?(?:\\s?[ap]\\.?m\\.?)?";
const CHAT_DATE = "\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}";
/** "[12:30, 03/12/2026] Ade: " or "03/12/2026, 21:04 - Ade: ", as a copied or exported chat starts. */
const CHAT_PREFIX = new RegExp(`^(?:\\[(?:${CHAT_TIME},\\s?${CHAT_DATE}|${CHAT_DATE},?\\s${CHAT_TIME})\\]|${CHAT_DATE},?\\s${CHAT_TIME}\\s[-–])\\s([^:\\n]{1,40}):\\s+`, "i");
const QUOTE_PAIRS: Record<string, string> = { '"': '"', "“": "”", "«": "»", "‘": "’" };

/** A right-to-left mark next to a digit can change the order digits are shown in, so only marks away from digits go. */
function dropSafeDirectionMarks(s: string): string {
  if (!/[\u200F\u061C]/.test(s)) return s;
  const chars = [...s];
  const side = (i: number, step: number) => {
    for (let j = i + step; j >= 0 && j < chars.length; j += step) { if (/\p{N}/u.test(chars[j])) return "digit"; if (/\p{L}/u.test(chars[j])) return "letter"; }
    return "end";
  };
  return chars.filter((c, i) => !(/[\u200F\u061C]/.test(c) && side(i, -1) !== "digit" && side(i, 1) !== "digit")).join("");
}

/**
 * The message without what apps add around it: "Fwd:" before it, "As received" or
 * "Forwarded from <channel>" above it, the sender and time of a copied chat, quote
 * marks around all of it, "Sent from my iPhone" below it, and invisible characters.
 * The fingerprint of a forwarded copy is taken from this text.
 */
export function forwardedCore(raw: string): string {
  let s = dropSafeDirectionMarks(raw.replace(/[\u00AD\u200B-\u200E\u2060\uFEFF]/g, "")).replace(/\r\n?/g, "\n").trim();
  for (let k = 0; k < 8; k++) {
    const before = s;
    const close = QUOTE_PAIRS[s[0]];
    if (close && s.length > 2 && s.endsWith(close) && !s.slice(1, -1).includes(s[0]) && !s.slice(1, -1).includes(close)) s = s.slice(1, -1).trim();
    const lines = s.split("\n");
    while (lines.length > 1 && (!lines[0].trim() || isAppLine(bareLine(lines[0])))) lines.shift();
    while (lines.length > 1 && (!lines[lines.length - 1].trim() || isMailTrailer(bareLine(lines[lines.length - 1])) || (lines.length > 2 && OWN_FOOTER.test(lines[lines.length - 1].trim())))) lines.pop();
    s = lines.join("\n").trim();
    const chat = s.match(CHAT_PREFIX);
    if (chat && isName(chat[1].trim())) s = s.slice(chat[0].length).trim();
    s = s.replace(/^(?:fwd?|fw|forwarded)\s?:\s+(?=\S)/i, "");
    if (s === before) break;
  }
  return s;
}

const looseCache = new Map<string, string>();
/**
 * A rough key: the text with every harmless difference and more taken out. Only used to choose which
 * signed notices to compare with isHarmlessCopy when the fingerprint differs; it never decides.
 */
export function looseKey(raw: string): string {
  const hit = looseCache.get(raw);
  if (hit !== undefined) return hit;
  const key = exactForm(forwardedCore(raw), { emoji: new Set(), lines: false, fold: new Set(Object.keys(FOLDS)) })
    .normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "").replace(/[ƙɓɗƴ]/g, (c) => ({ ƙ: "k", ɓ: "b", ɗ: "d", ƴ: "y" })[c]!);
  if (looseCache.size > 20000) looseCache.clear();
  looseCache.set(raw, key);
  return key;
}
