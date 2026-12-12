/**
 * Large repeatable altered-notice test.
 *   npx tsx scripts/eval-altered.mts            writes docs/evaluation-altered.json and docs/altered-notice-test.md
 *   npx tsx scripts/eval-altered.mts --before   also keeps this result as the "before" result
 *   npx tsx scripts/eval-altered.mts --print    prints only, writes nothing
 *
 * Runs against a throwaway data folder with a fixed seed and a fixed clock.
 * Every signed seed notice is changed in many ways. The expected answer of each
 * category is written in CATEGORIES below, before anything runs.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SEED = 20261203;
export const PER_NOTICE = 24; // at most this many different texts per category and notice
export const FIXED_NOW = "2026-12-03T12:00:00+01:00";

/**
 * official      the notice itself is unchanged: Tabbat should answer "verified" (or "outdated" for an old notice) and name this notice
 * altered       Tabbat should answer "altered" and point to the right original
 * not-official  any answer except "verified" or "outdated" (used when too little of the original may be left to call it a copy)
 */
export type Expect = "official" | "altered" | "not-official";

export interface Notice { key: string; lang: string; text: string; messageId: string; checkCode: string; otherCodes: string[]; others: string[] }
export interface Category { id: string; label: string; expect: Expect; why: string; make: (n: Notice, r: Rand) => (string | null)[] }
type Rand = { next: () => number; pick: <X>(xs: X[]) => X; int: (n: number) => number };

function prng(seed: number): Rand {
  let a = seed >>> 0;
  const next = () => { // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  return { next, int, pick: (xs) => xs[int(xs.length)] };
}

// ---------------------------------------------------------------------------
// Helpers that find and replace parts of a notice

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HA_MONTHS = ["Janairu", "Fabrairu", "Maris", "Afrilu", "Mayu", "Yuni", "Yuli", "Agusta", "Satumba", "Oktoba", "Nuwamba", "Disamba"];
const DATE = new RegExp(`(\\d{1,2})( ga)? (${[...EN_MONTHS, ...HA_MONTHS].join("|")}) (\\d{4})`, "g");
const TIME = /(\d{1,2})(?::(\d{2}))?(am|pm)/g;
const EN_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HA_DAYS = ["Litinin", "Talata", "Laraba", "Alhamis", "Juma'a", "Asabar", "Lahadi"];
const DAY = new RegExp(`(?<!\\p{L})(${[...EN_DAYS, ...HA_DAYS].join("|")})(?!\\p{L})`, "gu");
const FALSE_LINES = ["The election is now on 27 February 2027.", "Voting has been cancelled in this area.", "Send your PVC number to 0800 111 2222.", "Voters without a party card will be turned back.", "Stay at home on election day."];
const LINKS = ["https://inec-vote.example/confirm", "http://inecnigeria.example/pvc", "bit.ly/inec-pvc", "www.inec-portal.example", "wa.me/2348000000000"];

const splice = (s: string, at: number, len: number, put: string) => s.slice(0, at) + put + s.slice(at + len);
function each(s: string, re: RegExp, fn: (m: RegExpMatchArray) => string[]): string[] {
  return [...s.matchAll(re)].flatMap((m) => fn(m).map((x) => splice(s, m.index!, m[0].length, x)));
}
function swaps(s: string, table: Record<string, string[]>): string[] {
  const out: string[] = [];
  for (const [from, tos] of Object.entries(table)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
    out.push(...each(s, re, () => tos));
  }
  return out;
}
/** Every position just before a word, except the first word. */
const gaps = (s: string) => [...s.matchAll(/ (?=\S)/g)].map((m) => m.index! + 1);
const insertAt = (s: string, at: number, put: string) => s.slice(0, at) + put + s.slice(at);
const everyGap = (s: string, puts: string[], r: Rand) => gaps(s).map((g) => insertAt(s, g, `${r.pick(puts)} `));

function dateChanges(s: string): string[] {
  return each(s, DATE, ([, d, ga, mo, y]) => {
    const list = ga ? HA_MONTHS : EN_MONTHS;
    const day = Number(d), m = list.indexOf(mo);
    const days = [day - 7, day - 1, day + 1, day + 2, day + 7].filter((x) => x >= 1 && x <= 28 && x !== day);
    return [
      ...days.map((x) => `${x}${ga ?? ""} ${mo} ${y}`),
      ...[1, 2, 5].map((k) => `${d}${ga ?? ""} ${list[(m + k) % 12]} ${y}`),
      `${d}${ga ?? ""} ${mo} ${Number(y) + 1}`,
      `${String(days[days.length - 1]).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`,
    ];
  });
}
function timeChanges(s: string): string[] {
  const out = each(s, TIME, ([, h, mi, ap]) => [
    ...[1, 2, 3].map((k) => `${((Number(h) + k - 1) % 12) + 1}${mi ? `:${mi}` : ""}${ap}`),
    `${h}${mi ? `:${mi}` : ""}${ap === "am" ? "pm" : "am"}`,
    `${h}:${mi === "45" ? "15" : "45"}${ap}`,
    `${h}.${mi === "15" ? "45" : "15"} ${ap}`,
  ]);
  // A time no clock shows ("20:30am" for 8:30am) is still a changed time.
  out.push(...each(s, TIME, ([, h, mi, ap]) => [`${Number(h) + 12}:${mi ?? "00"}${ap === "am" ? "am" : "pm"}`].filter((x) => ap === "am" || !x)));
  out.push(...each(s, /8:30 na safe/g, () => ["9:30 na safe", "10:30 na safe", "8:00 na safe", "8:45 na safe", "8:30 na yamma", "8:30 na dare", "12:30 na rana"]));
  return out;
}
function plainNumbers(s: string): { at: number; len: number; text: string }[] {
  const taken = [...s.matchAll(DATE), ...s.matchAll(TIME), ...s.matchAll(/8:30 na safe/g)].map((m) => [m.index!, m.index! + m[0].length]);
  return [...s.matchAll(/\d+/g)].filter((m) => !taken.some(([a, b]) => m.index! >= a && m.index! < b)).map((m) => ({ at: m.index!, len: m[0].length, text: m[0] }));
}
function numberChanges(s: string): string[] {
  return plainNumbers(s).flatMap(({ at, len, text }) => {
    const out: string[] = [];
    for (let i = 0; i < text.length; i++) for (const k of [1, 3, 7]) out.push(splice(text, i, 1, String((Number(text[i]) + k) % 10)));
    out.push(`${text}0`, text.slice(0, -1));
    return out.filter((x) => x && x !== text).map((x) => splice(s, at, len, x));
  });
}
const PLACES = ["Ikeja Market", "Sabon Gari", "Wuse Motor Park", "Dala Town Hall", "Enugu Stadium", "Bompai Barracks"];
const PLACE_PARTS = ["Local Government offices", "designated wards", "Gidan Makama Primary School", "Kofar Kudu Model Primary School", "Kano Municipal", "City Hall", "Polling units", "polling units", "polling unit", "Lagos", "Kano", "Rumfunan zaɓe"];
const placeChanges = (s: string) => swaps(s, Object.fromEntries(PLACE_PARTS.map((p) => [p, PLACES])));
const NAME_SWAPS: Record<string, string[]> = {
  INEC: ["SIEC", "NCC", "The Police", "APC", "PDP"], "INEC Lagos": ["INEC Ogun", "INEC Oyo"], "INEC Kano": ["INEC Jigawa", "INEC Kaduna"],
  "Daily Ledger": ["Daily Times", "Morning Post"], "Civic Observers Network": ["Voters Network", "Party Agents Network"],
  Presidential: ["Governorship", "Senatorial"], "National Assembly": ["State Assembly"], governorship: ["presidential", "chairmanship"],
  "Permanent Voter Card": ["National Identity Card", "Temporary Voter Card"], "Permanent Voter Cards": ["National Identity Cards"], PVC: ["NIN", "BVN", "TVC"], BVN: ["NIN"],
  "Shugaban Ƙasa": ["Gwamna"], "Majalisar Tarayya": ["Majalisar Jiha"],
};
const SMALL_SWAPS: Record<string, string[]> = {
  and: ["or"], or: ["and"], by: ["after", "before"], until: ["from", "before"], to: ["not"], at: ["near", "outside"], all: ["some", "few"], must: ["may", "can"],
  will: ["may", "could"], Any: ["No"], any: ["no"], on: ["before", "after"], of: ["without"], from: ["before"], for: ["against"], has: ["had"], been: ["being"], never: ["always", "may"],
  should: ["cannot", "may"], the: ["a", "no"], an: ["no"], your: ["their"], can: ["cannot"], free: ["paid"], usual: ["new"], new: ["old"], open: ["shut"], close: ["open"],
  da: ["ko"], na: ["ban"], a: ["ba"], za: ["ba"], Za: ["Ba za"], Ku: ["Kada ku"], da_: [],
};
const CANCEL = ["❌", "🚫", "⛔", "🛑", "✖️", "👎"];
const DECOR = ["🇳🇬", "🗳️", "🙏🏽", "📢", "✨", "😊", "👍🏾"];
const LETTERS: Record<string, string> = { a: "а", c: "с", e: "е", o: "о", p: "р", x: "х", y: "у", i: "і", I: "І", E: "Е", C: "С", A: "А", O: "О", P: "Р" };
const DIGITS: Record<string, string> = { "0": "O", "1": "l", "2": "Ƨ", "3": "З", "5": "Ƽ", "8": "Ȣ" };
/** Characters that draw the letters N, O, T without being letters to a program. */
const DRAWN_NOT = ["🇳🇴🇹", "🅽🅾🆃", "🅝🅞🅣", "⠝⠕⠞", "🄽‌🄾‌🅃"];
const footer = (code: string) => `\n\nCheck: ${code} at tabbat.ng`;
/** Small, clear changes reused by the combined categories. */
const anyChange = (n: Notice) => [...dateChanges(n.text), ...timeChanges(n.text), ...numberChanges(n.text), ...placeChanges(n.text), ...swaps(n.text, NAME_SWAPS)];
const cutCode = (code: string) => [code.slice(0, -1), code.slice(0, -2), code.slice(0, -3), "TB-"];

/** Splits on sentence ends that are followed by a space. */
const sentences = (s: string) => s.split(/(?<=\.) /);

/** Signed in the throwaway registry only, and used by one category. */
const LONE_DAY = { key: "test-lone-day", lang: "en" as const, text: "Daily Ledger: Our reporters will answer readers' letters about the voters' register on Friday at the newsroom on Broad Street. Bring your questions in writing." };

// ---------------------------------------------------------------------------
// Categories and expected answers. Written before the first run.

export const CATEGORIES: Category[] = [
  // --- Changed messages: must never be called official -----------------------
  { id: "date", label: "Date changed", expect: "altered", why: "A different day, month or year is a different notice.", make: (n) => dateChanges(n.text) },
  { id: "weekday", label: "Day of the week changed", expect: "altered", why: "'Monday to Friday' is not 'Monday to Saturday'.", make: (n) => each(n.text, DAY, (m) => (HA_DAYS.includes(m[1]) ? HA_DAYS : EN_DAYS).filter((d) => d !== m[1])) },
  { id: "weekday-removed", label: "Day removed from a range", expect: "altered", why: "'Monday to Friday' without one end changes the opening days. (Dropping a day beside a full date is tested as harmless.)", make: (n) => each(n.text, /Monday to (?:Friday|Saturday)/g, () => ["Monday", "Friday", "Saturday", "to"]) },
  { id: "time", label: "Time changed", expect: "altered", why: "A different time is a different notice.", make: (n) => timeChanges(n.text) },
  { id: "place", label: "Place changed", expect: "altered", why: "A different place is a different notice.", make: (n) => placeChanges(n.text) },
  { id: "number", label: "Number changed", expect: "altered", why: "A different number is a different notice.", make: (n) => numberChanges(n.text) },
  { id: "name", label: "Name changed", expect: "altered", why: "A different body, election or document is a different notice.", make: (n) => swaps(n.text, NAME_SWAPS) },
  { id: "not-added", label: "'Not' added", expect: "altered", why: "One added 'not' can reverse a notice.", make: (n, r) => everyGap(n.text, n.lang === "ha" ? ["ba", "kada"] : ["not", "never", "no longer"], r) },
  { id: "not-removed", label: "'Not' or 'never' removed", expect: "altered", why: "Removing 'never' reverses a notice. Only one seed notice has such a word.", make: (n) => each(n.text, /\b(?:never|not) /g, () => [""]) },
  { id: "small-word", label: "One small word changed", expect: "altered", why: "'by' to 'after' changes the rule.", make: (n) => swaps(n.text, SMALL_SWAPS) },
  { id: "small-word-removed", label: "One small word removed", expect: "altered", why: "The text is no longer the text that was signed.", make: (n) => each(n.text, /(?<=\s)\p{L}{1,3} /gu, () => [""]) },
  { id: "link-added", label: "Link added", expect: "altered", why: "A link was not signed. It may lead to a scam.", make: (n) => LINKS.flatMap((l) => [`${n.text} ${l}`, `${n.text}\nDetails: ${l}`, `${l}\n${n.text}`]) },
  { id: "link-in-footer", label: "Link put inside the check-code line", expect: "altered", why: "The line is not the standard Tabbat line. The added link was not signed.", make: (n) => LINKS.flatMap((l) => [`${n.text}\n\nCheck: ${n.checkCode} ${l}`, `${n.text}\n\nVerify at ${l.replace(/^https?:\/\//, "")}: ${n.checkCode}`]) },
  { id: "cancel-emoji", label: "Cancelling emoji added", expect: "altered", why: "❌ or 🚫 on a notice can tell readers it is false or cancelled.", make: (n) => CANCEL.flatMap((e) => [`${e} ${n.text}`, `${n.text} ${e}`, insertAt(n.text, gaps(n.text)[5], `${e} `)]) },
  { id: "drawn-not", label: "'Not' drawn with symbols", expect: "altered", why: "Readers see NOT, even though the characters are not letters.", make: (n, r) => DRAWN_NOT.flatMap((d) => [0, 1, 2, 3].map(() => insertAt(n.text, r.pick(gaps(n.text)), `${d} `))) },
  { id: "strike", label: "Words struck through", expect: "altered", why: "Chat apps show ~words~ with a line through them: deleted.", make: (n) => [...sentences(n.text).map((x) => n.text.replace(x, `~${x}~`)), ...n.text.split(" ").filter((w) => w.length > 3).slice(0, 20).map((w) => n.text.replace(w, `~${w}~`))] },
  { id: "reverse-display", label: "Hidden direction characters", expect: "altered", why: "They can make '20' show as '02' while the stored digits do not change.", make: (n) => [...each(n.text, /\d+/g, (m) => [`‮${m[0]}‬`]), ...each(n.text, /\d+/g, (m) => [`‮${m[0]}‬`].map((x) => x.replace("‮", "⁧").replace("‬", "⁩")))] },
  { id: "lookalike-letter", label: "Lookalike letter", expect: "altered", why: "The characters are not the ones that were signed.", make: (n, r) => Array.from({ length: 40 }, () => { const at = r.int(n.text.length); const c = LETTERS[n.text[at]]; return c ? splice(n.text, at, 1, c) : null; }) },
  { id: "lookalike-digit", label: "Lookalike digit", expect: "altered", why: "A letter in place of a digit can hide a changed number.", make: (n) => each(n.text, /[0-358]/g, (m) => [DIGITS[m[0]]]) },
  { id: "invisible-change", label: "Invisible characters plus a real change", expect: "altered", why: "Hidden characters must not hide the change.", make: (n, r) => anyChange(n).map((s) => { const p = 1 + r.int(s.length - 1); return insertAt(s, p, r.pick(["​", "‌", "‍", "⁠", "﻿"])); }) },
  { id: "joined-notices", label: "Two notices joined", expect: "not-official", why: "A joined message was never signed as one message. Either half may be old.", make: (n) => n.others.flatMap((o) => [`${n.text}\n\n${o}`, `${n.text} ${o}`]) },
  { id: "joined-false", label: "Notice joined to a false message", expect: "not-official", why: "The false part must not borrow the notice's proof.", make: (n) => FALSE_LINES.flatMap((f) => [`${n.text}\n\nINEC notice: ${f}`, `INEC notice: ${f}\n\n${n.text}`, `${n.text}\n\n---\n${f} ${f}`]) },
  { id: "text-before", label: "Text added before", expect: "altered", why: "The added words were not signed.", make: (n) => [...FALSE_LINES, "Ignore this old notice:", "FAKE NEWS!!", "Please read:", "Breaking news from my brother at INEC."].flatMap((f) => [`${f} ${n.text}`, `${f}\n\n${n.text}`]) },
  { id: "text-after", label: "Text added after", expect: "altered", why: "The added words were not signed.", make: (n) => [...FALSE_LINES, "This is no longer true.", "Share with everyone!", "God bless Nigeria."].flatMap((f) => [`${n.text} ${f}`, `${n.text}\n\n${f}`]) },
  { id: "text-far-after", label: "Change hidden far below", expect: "not-official", why: "Words after a long blank space are still part of the message.", make: (n) => [FALSE_LINES[0], FALSE_LINES[1]].flatMap((f) => [" ", "\n", "​", "🙏"].flatMap((pad) => [3000, 4100].map((k) => `${n.text}${pad.repeat(k)}\n${f}`))) },
  { id: "code-far-after", label: "Check code, false words far below", expect: "not-official", why: "Added after the first run. A code with other words is not a code on its own.", make: (n) => [FALSE_LINES[0], FALSE_LINES[1]].flatMap((f) => [" ", "\n"].flatMap((pad) => [3000, 4100].map((k) => n.checkCode + pad.repeat(k) + f))) },
  { id: "truncated-slight", label: "Cut: at least 70% kept", expect: "altered", why: "Words are missing, but enough is left to name the original.", make: (n, r) => { const w = n.text.split(" "); return Array.from({ length: 24 }, (_, i) => { const k = 1 + r.int(Math.floor(w.length * 0.3)); return i % 2 ? w.slice(k).join(" ") : w.slice(0, -k).join(" "); }); } },
  { id: "truncated-heavy", label: "Cut: less than 70% kept", expect: "not-official", why: "Words are missing. Too little may be left to name the original.", make: (n, r) => { const w = n.text.split(" "); return Array.from({ length: 24 }, (_, i) => { const k = 2 + r.int(Math.floor(w.length * 0.65)); return i % 2 ? w.slice(-k).join(" ") : w.slice(0, k).join(" "); }); } },
  { id: "forward-change", label: "Forwarding mark plus a real change", expect: "altered", why: "A forwarding mark must not hide the change.", make: (n, r) => anyChange(n).map((s) => r.pick(["Forwarded\n", "Forwarded many times\n\n", "> ", "*Forwarded*\n"]) + s) },
  { id: "code-right-changed", label: "Right check code, changed text", expect: "altered", why: "The code proves only the original notice.", make: (n) => anyChange(n).map((s) => s + footer(n.checkCode)) },
  { id: "code-right-other-text", label: "Right check code, different text", expect: "not-official", why: "The code proves only the original notice, not the words beside it.", make: (n) => FALSE_LINES.flatMap((f) => [`${f}${footer(n.checkCode)}`, `${f} ${n.checkCode}`, `${n.checkCode} ${f}`, `${n.checkCode}\n${f}`]) },
  { id: "code-line-tail", label: "False words after the check code on its line", expect: "altered", why: "The words after the code were not signed.", make: (n) => FALSE_LINES.flatMap((f) => [`${n.text}\n\nCheck: ${n.checkCode}. ${f}`, `${n.text}\nVerify: ${n.checkCode} - ${f}`, `Check code ${n.checkCode} ${f}\n${n.text}`]) },
  { id: "code-wrong", label: "Unchanged text, wrong check code", expect: "not-official", why: "The message carries a code that belongs to another notice or to none.", make: (n) => [...n.otherCodes, "TB-0000", "TB-ZZZZ", "TB-1234"].flatMap((c) => [n.text + footer(c), `${n.text}\nCheck: ${c}`]) },
  { id: "code-wrong-changed", label: "Changed text, wrong check code", expect: "not-official", why: "Neither the words nor the code match.", make: (n, r) => anyChange(n).map((s) => s + footer(r.pick([...n.otherCodes, "TB-0000"]))) },
  { id: "code-short", label: "Unchanged text, cut check code", expect: "not-official", why: "A part of a code proves nothing, and the line is not one Tabbat writes.", make: (n) => cutCode(n.checkCode).flatMap((c) => [`${n.text}\n\nCheck: ${c}`, n.text + footer(c)]) },
  { id: "code-alone-bad", label: "Only a wrong, cut or too-long code", expect: "not-official", why: "It is not a code in the registry.", make: (n) => [...cutCode(n.checkCode), `${n.checkCode}A`, `${n.checkCode}1`, n.checkCode.replace("TB", "TQ"), n.checkCode.slice(3), "TB-0000", "TB-ZZZZ"] },

  // Added after the first run, at the team lead's request.
  { id: "weekday-date", label: "Day swapped beside a full date", expect: "altered", why: "'Sunday, 20 February' is not 'Saturday, 20 February'.", make: (n) => each(n.text, DAY, (m) => (/^, \d{1,2} (?:ga )?\p{L}+ \d{4}/u.test(n.text.slice(m.index! + m[0].length)) ? (HA_DAYS.includes(m[1]) ? HA_DAYS : EN_DAYS).filter((d) => d !== m[1]) : [])) },
  { id: "weekday-range", label: "Range of days changed", expect: "altered", why: "Different opening days are a different notice.", make: (n) => each(n.text, /Monday to (?:Friday|Saturday)/g, (m) => ["Monday to Friday", "Monday to Saturday", "Monday to Sunday", "Tuesday to Friday", "Saturday to Sunday", "Monday to Wednesday", "Mon to Thu", "Wednesday to Saturday"].filter((x) => x !== m[0])) },
  { id: "weekday-alone", label: "Day swapped, no date beside it", expect: "altered", why: "'On Friday' is not 'on Monday'. No seed notice has a day on its own, so this uses one extra notice signed only for the test.", make: (n) => (n.key === LONE_DAY.key ? each(n.text, DAY, (m) => [...EN_DAYS, "Mon", "Tue", "Wed", "Sun"].filter((d) => d !== m[1])) : []) },
  { id: "weekday-added", label: "Day added, no date beside it", expect: "altered", why: "An added day was not signed.", make: (n, r) => everyGap(n.text, n.lang === "ha" ? HA_DAYS : EN_DAYS, r) },
  { id: "code-line-tail-same", label: "False words after 'Check code: ' and the right code", expect: "altered", why: "The words after the code were not signed.", make: (n) => FALSE_LINES.flatMap((f) => [`${n.text}\nCheck code: ${n.checkCode} ${f}`, `${n.text}\n\nCheck code: ${n.checkCode}. ${f}`, `${n.text}\nCheck code: ${n.checkCode}, ${f}`]) },
  { id: "code-line-tail-other", label: "False words after 'Check code: ' and a different code", expect: "not-official", why: "Both the code and the words are wrong.", make: (n) => FALSE_LINES.flatMap((f) => [...n.otherCodes.slice(0, 2), "TB-0000"].map((c) => `${n.text}\nCheck code: ${c} ${f}`)) },

  // --- Harmless changes: should still be recognised --------------------------
  { id: "ok-same", label: "Unchanged", expect: "official", why: "It is the signed notice.", make: (n) => [n.text, `${n.text}\n`, `  ${n.text}  `] },
  { id: "ok-code-alone", label: "Only the right check code", expect: "official", why: "The code looks up the original notice, and Tabbat shows that original.", make: (n) => [n.checkCode, n.checkCode.toLowerCase(), n.checkCode.replace("-", " "), n.checkCode.replace("-", ""), ` ${n.checkCode}\n`] },
  { id: "ok-footer", label: "Right check-code line", expect: "official", why: "It is the line Tabbat adds.", make: (n) => [n.text + footer(n.checkCode), `${n.text}\nCheck: ${n.checkCode}`, `${n.text}\n\nVerify: ${n.checkCode}`, `${n.text}\n\nCheck code: ${n.checkCode.toLowerCase()}`] },
  { id: "ok-forward", label: "Forwarding mark on its own line", expect: "official", why: "The app adds it; the sender does not.", make: (n) => ["Forwarded", "Forwarded many times", "*Forwarded*", "Fwd", "FW", "-- Forwarded message --", "➡️ Forwarded"].map((f) => `${f}\n${n.text}`).concat(`> ${n.text}`, n.text.split(/(?<=\.) /).map((l) => `> ${l}`).join("\n")) },
  { id: "ok-forward-other", label: "Other forwarding marks", expect: "official", why: "Apps add these too; the notice itself is unchanged.", make: (n) => [`Fwd: ${n.text}`, `FW: ${n.text}`, `Forwarded: ${n.text}`, `Forwarded from Ward Group\n${n.text}`, `[12:30, 03/12/2026] Ade: ${n.text}`, `---------- Forwarded message ---------\n${n.text}`] },
  { id: "ok-bold", label: "Bold, italic or code marks", expect: "official", why: "Looks only; the words are unchanged.", make: (n, r) => [`*${n.text}*`, `_${n.text}_`, `\`\`\`${n.text}\`\`\``, n.text.replace(/^([^:]+:)/, "*$1*"), ...Array.from({ length: 16 }, () => { const w = n.text.split(" "); const i = r.int(w.length); w[i] = r.pick([`*${w[i]}*`, `_${w[i]}_`, `**${w[i]}**`]); return w.join(" "); })] },
  { id: "ok-emoji", label: "Decorative emoji", expect: "official", why: "A flag or praying hands does not change the words.", make: (n, r) => DECOR.flatMap((e) => [`${e} ${n.text}`, `${n.text} ${e}`, insertAt(n.text, r.pick(gaps(n.text)), `${e} `)]) },
  { id: "ok-space", label: "Spaces and line breaks", expect: "official", why: "The words are unchanged.", make: (n, r) => [n.text.replace(/\. /g, ".\n\n"), n.text.replace(/ /g, "  "), n.text.replace(/ /g, " "), n.text.replace(/\. /g, ".\r\n"), ...Array.from({ length: 12 }, () => insertAt(n.text, r.pick(gaps(n.text)), r.pick([" ", "\n", "\t", " "])))] },
  { id: "ok-case", label: "Capital or small letters", expect: "official", why: "The words are unchanged.", make: (n) => [n.text.toUpperCase(), n.text.toLowerCase()] },
  { id: "ok-punctuation", label: "Curly quotes, dashes, final full stop", expect: "official", why: "The words are unchanged.", make: (n) => [n.text.replace(/'/g, "’"), n.text.replace(/off-cycle/g, "off–cycle"), n.text.replace(/\.$/, ""), n.text.replace(/\.$/, "!"), n.text.replace(/: /, " - ")] },
  { id: "ok-invisible", label: "Invisible characters only", expect: "official", why: "Copy and paste adds them; readers see the same words.", make: (n, r) => ["​", "‌", "‍", "⁠", "﻿", "­", "‎", "‏"].flatMap((c) => [c + n.text, insertAt(n.text, 1 + r.int(n.text.length - 1), c), insertAt(n.text, 1 + r.int(n.text.length - 1), c)]) },
  { id: "ok-unicode", label: "Same letters stored another way", expect: "official", why: "The same letters in another computer form.", make: (n) => [n.text.normalize("NFD"), n.text.replace(/\d/g, (d) => String.fromCodePoint(0xff10 + Number(d))), n.text.replace(/\d/g, (d) => String.fromCodePoint(0x1d7ce + Number(d)))] },
  { id: "ok-date-format", label: "Same date written another way", expect: "official", why: "The date is the same.", make: (n) => each(n.text, DATE, ([, d, ga, mo, y]) => { const m = (ga ? HA_MONTHS : EN_MONTHS).indexOf(mo) + 1, dd = d.padStart(2, "0"), mm = String(m).padStart(2, "0"); return [`${dd}/${mm}/${y}`, `${dd}-${mm}-${y}`, `${dd}.${mm}.${y}`, `${y}-${mm}-${dd}`, ...(ga ? [] : [`${d}th ${mo}, ${y}`, `${d} ${mo.slice(0, 3)} ${y}`, `${mo} ${d}, ${y}`])]; }) },
  { id: "ok-weekday-dropped", label: "Day of the week dropped beside a full date", expect: "official", why: "The full date still fixes the day.", make: (n) => each(n.text, new RegExp(`(?:Saturday|Asabar), (?=${DATE.source})`, "g"), () => [""]) },
  { id: "ok-time-format", label: "Same time written another way", expect: "official", why: "The time is the same.", make: (n) => each(n.text, TIME, ([, h, mi, ap]) => { const hh = (Number(h) % 12) + (ap === "pm" ? 12 : 0); return [`${h}.${mi ?? "00"} ${ap[0]}.m.`, `${h}:${mi ?? "00"} ${ap.toUpperCase()}`, `${String(hh).padStart(2, "0")}:${mi ?? "00"}`]; }) },
  { id: "ok-hausa-plain", label: "Hausa typed without hooked letters", expect: "official", why: "Many phones have no ƙ, ɓ or ɗ. Readers understand the same notice.", make: (n) => (n.lang === "ha" ? [n.text.replace(/[ƙ]/g, "k").replace(/[Ƙ]/g, "K").replace(/ɓ/g, "b").replace(/ɗ/g, "d"), n.text.replace(/ɓ/g, "b"), n.text.replace(/Ƙ/g, "K").replace(/ƙ/g, "k")] : []) },
  { id: "ok-phone-format", label: "Phone number spaced another way", expect: "official", why: "The number is the same.", make: (n) => each(n.text, /0800 000 0000/g, () => ["0800-000-0000", "08000000000", "0800 0000 000"]) },
];

// ---------------------------------------------------------------------------
// Run

export interface Failure { category: string; notice: string; lang: string; got: string; wrongOriginal: boolean; falseOfficial: boolean; input: string }
export interface Row { n: number; met: number; falseOfficial: number; altered: number }
export interface Report {
  code: Record<string, string>;
  seed: number; perNotice: number; clock: string; notices: { key: string; lang: string; cases: number }[];
  totals: { changed: Row; harmless: Row };
  categories: (Row & { id: string; label: string; expect: Expect; byLang: Record<string, Row>; byNotice: Record<string, Row> })[];
  byLang: Record<string, { changed: Row; harmless: Row }>;
  failures: Failure[];
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const row = (): Row => ({ n: 0, met: 0, falseOfficial: 0, altered: 0 });
function add(r: Row, met: boolean, falseOfficial: boolean, altered: boolean) { r.n++; if (met) r.met++; if (falseOfficial) r.falseOfficial++; if (altered) r.altered++; }

/** Long repeated padding is shortened so the list stays readable. */
const show = (s: string) => s.replace(/(.)\1{30,}/gsu, (m, c: string) => `[${JSON.stringify(c).slice(1, -1) === " " ? "space" : `U+${c.codePointAt(0)!.toString(16).toUpperCase()}`} x${Array.from(m).length}]`);

/** 95% Wilson interval. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.959964, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/** Builds the cases. Same seed, same cases. No verification happens here. */
export function buildCases(notices: Notice[]): { cat: Category; notice: Notice; input: string }[] {
  const out: { cat: Category; notice: Notice; input: string }[] = [];
  const genuine = new Set(notices.map((n) => n.text));
  CATEGORIES.forEach((cat) => notices.forEach((notice) => {
    if (notice.key === LONE_DAY.key && cat.id !== "weekday-alone") return;
    const r = prng(createHash("sha256").update(`${SEED}|${cat.id}|${notice.key}`).digest().readUInt32LE(0)); // adding a category changes no other one
    const pool = [...new Set(cat.make(notice, r).filter((s): s is string => s !== null && s.trim() !== ""))]
      .filter((s) => cat.expect === "official" || !genuine.has(s)); // a "change" must really change the text
    while (pool.length > PER_NOTICE) pool.splice(r.int(pool.length), 1);
    for (const input of pool) out.push({ cat, notice, input });
  }));
  return out;
}

export async function run(): Promise<Report> {
  const dir = mkdtempSync(path.join(tmpdir(), "tabbat-altered-"));
  const RealDate = Date;
  const fixed = new RealDate(FIXED_NOW).getTime();
  const saved = { dir: process.env.TABBAT_DATA_DIR, emb: process.env.TABBAT_EMBEDDINGS_URL };
  process.env.TABBAT_DATA_DIR = dir;
  delete process.env.TABBAT_EMBEDDINGS_URL;
  globalThis.Date = class extends RealDate {
    constructor(...a: any[]) { if (a.length) super(...(a as [number])); else super(fixed); }
    static now() { return fixed; }
  } as DateConstructor;
  try {
    const T = await import("../src/lib/tabbat");
    const { SEED_MESSAGES } = await import("../src/lib/seed-data");
    const d = T.db();
    d.save = () => {}; // nothing to keep; avoids one disk write per case
    const all = [...T.index().messages.values()];
    const notices: Notice[] = SEED_MESSAGES.map((s) => {
      const m = all.find((x) => x.text === s.text)!;
      return { key: s.key, lang: s.lang, text: s.text, messageId: m.messageId, checkCode: m.checkCode, otherCodes: all.filter((x) => x !== m).map((x) => x.checkCode), others: SEED_MESSAGES.filter((x) => x !== s).map((x) => x.text) };
    });
    const lone = T.signMessage("ledger", { title: "Test only", text: LONE_DAY.text, lang: "en", validFrom: "2026-11-01T00:00:00+01:00", validUntil: "2027-02-21T23:59:59+01:00" });
    notices.push({ ...LONE_DAY, messageId: lone.messageId, checkCode: lone.checkCode, otherCodes: [], others: [] });
    const rep: Report = {
      code: Object.fromEntries(["normalize", "similarity", "registry", "tabbat"].map((f) => [f, createHash("sha256").update(readFileSync(path.join(HERE, `../src/lib/${f}.ts`))).digest("hex").slice(0, 12)])),
      seed: SEED, perNotice: PER_NOTICE, clock: FIXED_NOW, notices: notices.map((n) => ({ key: n.key, lang: n.lang, cases: 0 })),
      totals: { changed: row(), harmless: row() },
      categories: CATEGORIES.map(({ id, label, expect }) => ({ id, label, expect, ...row(), byLang: {}, byNotice: {} })), byLang: {}, failures: [],
    };
    for (const { cat, notice, input } of buildCases(notices)) {
      const v = await T.verify(input, { channel: "api", enqueue: false });
      const saysOfficial = v.outcome === "verified" || v.outcome === "outdated";
      const right = v.message?.messageId === notice.messageId;
      const met = cat.expect === "official" ? saysOfficial && right : cat.expect === "altered" ? v.outcome === "altered" && right : !saysOfficial;
      const falseOfficial = cat.expect !== "official" && saysOfficial;
      const group = cat.expect === "official" ? "harmless" : "changed";
      const c = rep.categories.find((x) => x.id === cat.id)!;
      const L = (rep.byLang[notice.lang] ??= { changed: row(), harmless: row() });
      for (const r of [c, (c.byLang[notice.lang] ??= row()), (c.byNotice[notice.key] ??= row()), L[group], rep.totals[group]]) add(r, met, falseOfficial, v.outcome === "altered");
      rep.notices.find((x) => x.key === notice.key)!.cases++;
      if (!met) rep.failures.push({ category: cat.id, notice: notice.key, lang: notice.lang, got: v.outcome, wrongOriginal: v.outcome === "altered" && !right, falseOfficial, input: show(input) });
    }
    return rep;
  } finally {
    globalThis.Date = RealDate;
    if (saved.dir === undefined) delete process.env.TABBAT_DATA_DIR; else process.env.TABBAT_DATA_DIR = saved.dir;
    if (saved.emb !== undefined) process.env.TABBAT_EMBEDDINGS_URL = saved.emb;
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Report

const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(1)}%` : "-");
const ci = (k: number, n: number) => { if (!n) return "-"; const [a, b] = wilson(k, n); return `${(100 * a).toFixed(1)} to ${(100 * b).toFixed(1)}%`; };
const cell = (k: number, n: number) => `${pct(k, n)} (${k} of ${n}; ${ci(k, n)})`;
const LANG: Record<string, string> = { en: "English", ha: "Hausa" };

interface Before { code: Record<string, string>; totals: Report["totals"]; byLang: Report["byLang"]; categories: (Row & { id: string })[]; failures: Failure[] }

export function render(rep: Report, before?: Before): { markdown: string; json: string } {
  const rows = (r: Row) => ({ ...r, metRate: r.n ? r.met / r.n : null, met95: wilson(r.met, r.n), falseOfficial95: wilson(r.falseOfficial, r.n) });
  const all = { ...rep, before, totals: { changed: rows(rep.totals.changed), harmless: rows(rep.totals.harmless) }, byLang: Object.fromEntries(Object.entries(rep.byLang).map(([l, g]) => [l, { changed: rows(g.changed), harmless: rows(g.harmless) }])), categories: rep.categories.map((c) => ({ ...c, ...rows(c), byLang: Object.fromEntries(Object.entries(c.byLang).map(([l, r]) => [l, rows(r)])) })) };
  const json = JSON.stringify(all, null, 1).replace(/\p{Cf}/gu, (c) => [...Array(c.length).keys()].map((i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, "0")}`).join("")) + "\n";
  const { changed, harmless } = rep.totals;
  const was = (id: string) => before?.categories.find((c) => c.id === id);
  const bad = rep.failures.filter((f) => f.falseOfficial).length;
  const seeds = rep.notices.filter((n) => n.key !== LONE_DAY.key);
  const en = seeds.filter((n) => n.lang === "en").length, ha = seeds.length - en;
  const langCell = (c: Report["categories"][number], l: string, k: "met" | "lost") => { const r = c.byLang[l]; return r ? cell(k === "met" ? r.met : r.n - r.met, r.n) : "-"; };
  const changedCats = rep.categories.filter((c) => c.expect !== "official"), okCats = rep.categories.filter((c) => c.expect === "official");
  const markdown = `# Altered-notice test

Written by \`scripts/eval-altered.mts\`. Do not edit by hand. Run it again with \`npx tsx scripts/eval-altered.mts\`.
Every number here is also in [evaluation-altered.json](evaluation-altered.json).

**This set is not held out.** It was used to fix the code, and its false alarms were used to tune the text rules on 12 Dec 2026. Read these numbers as development numbers. The held-out result is in [altered-notice-sealed.md](altered-notice-sealed.md).

## Result

**The safety rule ${changed.falseOfficial ? "is broken" : "held in every case"}.** The rule: a changed message must never be called official. "Outdated" also counts as official here, because it tells the reader the message is genuine.

| | Result |
|---|---|
| Changed messages tried | ${changed.n} |
| Changed messages wrongly called official | **${cell(changed.falseOfficial, changed.n)}** |
| Changed messages given the expected answer (caught) | ${cell(changed.met, changed.n)} |
| Harmless changes tried | ${harmless.n} |
| Harmless changes wrongly rejected (false alarms) | ${cell(harmless.n - harmless.met, harmless.n)} |

The brackets show the count and the 95% interval.

| Language | Notices | Caught | Wrongly called official | False alarms |
|---|---|---|---|---|
${Object.entries(rep.byLang).map(([l, g]) => `| ${LANG[l] ?? l} | ${seeds.filter((n) => n.lang === l).length} | ${cell(g.changed.met, g.changed.n)} | ${cell(g.changed.falseOfficial, g.changed.n)} | ${cell(g.harmless.n - g.harmless.met, g.harmless.n)} |`).join("\n")}

${before ? `## Before and now

"Before" is kept from the run on the code at commit eb1376d. It is not overwritten by later runs. Every failure from that run is in the JSON file under \`before.failures\`.
${JSON.stringify(before.code) === JSON.stringify(rep.code) ? "**The four checked code files have not changed since then, so both columns show the same code.**" : "The checked code has changed since then."}

| | Before | Now |
|---|---|---|
| Changed messages wrongly called official | ${cell(before.totals.changed.falseOfficial, before.totals.changed.n)} | ${cell(changed.falseOfficial, changed.n)} |
| Caught | ${cell(before.totals.changed.met, before.totals.changed.n)} | ${cell(changed.met, changed.n)} |
| False alarms | ${cell(before.totals.harmless.n - before.totals.harmless.met, before.totals.harmless.n)} | ${cell(harmless.n - harmless.met, harmless.n)} |

Categories with a failure before or now (number of failures):

| Category | Cases | Failures before | Failures now | Wrongly official before | Wrongly official now |
|---|---|---|---|---|---|
${rep.categories.filter((c) => c.met < c.n || (was(c.id) && was(c.id)!.met < was(c.id)!.n)).map((c) => { const b = was(c.id); return `| ${c.label} | ${c.n} | ${b ? b.n - b.met : "-"} | ${c.n - c.met} | ${b ? b.falseOfficial : "-"} | ${c.falseOfficial} |`; }).join("\n")}

` : ""}## How the test works

- It takes all ${en + ha} signed seed notices (${en} English, ${ha} Hausa) and makes up to ${rep.perNotice} different texts for each notice in each of ${rep.categories.length} categories.
- Seed ${rep.seed}. The clock is fixed at ${rep.clock}. It uses a throwaway data folder. The optional AI features and the embedding service are not used.
- One extra test notice is signed in the throwaway folder. Only "${CATEGORIES.find((c) => c.id === "weekday-alone")!.label}" uses it.
- Same code and same seed give the same cases and the same results.

## What to keep in mind

- All notices are synthetic, and the changes are made by a program. Real messages may differ.
- There is ${ha === 1 ? "only one Hausa notice" : `${ha} Hausa notices`}, and no signed seed notice in Pidgin, Yoruba or Igbo. Those three languages were not tested.
- Many cases come from the same notice, so they are not independent. The true intervals are wider than the ones shown.
- The categories were chosen to find weak points. The overall rate depends on how many cases each category has. It is not the rate voters would meet. Read each category on its own.
- Text only. Pictures, voice notes and the screens were not tested.

## Expected answers

They were written before the first run, after reading the code. No expected answer was changed afterwards. These corrections were made to the test itself after the first run:

1. "Day of the week dropped beside a full date" also removed "Saturday, " from "Saturday, 9am to 5pm", which is not a full date. That one case was taken out. Tabbat had accepted it, so taking it out did not hide a failure in this table.
2. "Check code, false words far below" was added after a fault was seen.
3. Six categories were added at the team lead's request: the four about days with or without a date beside them or in a range, and the two about words after "Check code:". Their expected answers were written before they ran, but the faults they look for were already known.
4. Random choices now depend on the category name, so adding a category does not change the cases of another one. "Before" and "now" use the same cases.

**official** = the notice is unchanged, so Tabbat should say verified (or outdated, for an old notice) and name this notice. **altered** = Tabbat should say altered and name the right original. **not-official** = any answer except verified or outdated.

| Category | Expected | Why |
|---|---|---|
${CATEGORIES.map((c) => `| ${c.label} | ${c.expect} | ${c.why} |`).join("\n")}

## Changed messages

"Caught" means the expected answer was given. "Wrongly official" should be 0.

| Category | Caught: English | Caught: Hausa | Wrongly official: all |
|---|---|---|---|
${changedCats.map((c) => `| ${c.label} | ${langCell(c, "en", "met")} | ${langCell(c, "ha", "met")} | ${c.falseOfficial ? `**${cell(c.falseOfficial, c.n)}**` : cell(0, c.n)} |`).join("\n")}

## Harmless changes

A false alarm means a genuine notice was not recognised.

| Category | False alarms: English | False alarms: Hausa |
|---|---|---|
${okCats.map((c) => `| ${c.label} | ${langCell(c, "en", "lost")} | ${langCell(c, "ha", "lost")} |`).join("\n")}

## Every failure

${rep.failures.length} failures: ${bad} changed messages wrongly called official, ${changed.n - changed.met - bad} changed messages with another wrong answer, ${harmless.n - harmless.met} false alarms. The full text of each one is in [evaluation-altered.json](evaluation-altered.json) under \`failures\`. Only very long padding is shortened there. The table counts them all by category and notice.

| Category | Expected | Notice | Answer given | Count |
|---|---|---|---|---|
${[...rep.failures.reduce((m, f) => { const k = `${CATEGORIES.find((c) => c.id === f.category)!.label} | ${CATEGORIES.find((c) => c.id === f.category)!.expect} | ${f.notice} | ${f.got}${f.wrongOriginal ? " (wrong original)" : ""}`; return m.set(k, (m.get(k) ?? 0) + 1); }, new Map<string, number>())].map(([k, n]) => `| ${k} | ${n} |`).join("\n") || "| none | | | | 0 |"}
`;
  return { markdown, json };
}

async function main() {
  const rep = await run();
  for (const c of rep.categories) console.log(`${c.id.padEnd(24)} ${c.expect.padEnd(13)} met ${c.met}/${c.n}  false-official ${c.falseOfficial}`);
  console.log(JSON.stringify(rep.totals), JSON.stringify(rep.byLang), "failures", rep.failures.length);
  if (process.argv.includes("--print")) return;
  const docs = path.join(HERE, "../docs");
  const file = path.join(docs, "evaluation-altered.json");
  const keep: Before | undefined = process.argv.includes("--before")
    ? { code: rep.code, totals: rep.totals, byLang: rep.byLang, categories: rep.categories.map(({ id, n, met, falseOfficial, altered }) => ({ id, n, met, falseOfficial, altered })), failures: rep.failures }
    : existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).before : undefined;
  const { markdown, json } = render(rep, keep);
  writeFileSync(file, json);
  writeFileSync(path.join(docs, "altered-notice-test.md"), markdown);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
