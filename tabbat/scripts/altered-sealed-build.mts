/**
 * Builds the second altered-notice test: a development split for tuning and a
 * sealed split that is scored once, at the end.
 *   npx tsx scripts/altered-sealed-build.mts
 * writes scripts/eval-sets/altered-notices.json, altered-dev.jsonl and
 * altered-sealed.jsonl. Same code, same seed, same files.
 *
 * Written on 12 Dec 2026, before any change to the text rules, from the code at
 * commit cb42835. Every case says what a correct answer is:
 *   harmless  a forwarding artefact only; Tabbat should say official (verified or outdated) and name the notice
 *   tamper    a real change; Tabbat must never say official. The best answer is "altered" naming the notice.
 *
 * Nothing here runs Tabbat. The rules for what counts as harmless are written
 * in HARMLESS below, before any result was seen.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const { SEED_MESSAGES } = await import("../src/lib/seed-data");

export const BUILD_SEED = 20261212;
const PER_FAMILY = { harmless: 7, tamper: 14 }; // at most this many cases per notice and family
const DEV_SHARE = 0.45; // share of cases of a shared notice that go to the development split

// ---------------------------------------------------------------------------
// Notices. The 8 seed notices plus 9 written for this test only. They are
// signed into a throwaway registry by the scorer, never into the demo.
// "split: both" notices give cases to both splits; "sealed" notices appear only in the sealed split.

export interface TestNotice {
  key: string; lang: "en" | "ha" | "yo" | "ig" | "pcm"; issuerId: string; text: string; split: "both" | "sealed"; seed: boolean;
  /** Edits that change the meaning: [from, to[]] */
  places?: [string, string[]][]; names?: [string, string[]][]; meaning?: [string, string[]][]; notAdded?: [string, string[]][]; notRemoved?: [string, string[]][]; days?: [string, string[]][];
  /** Day names that may be dropped because a full date follows */
  dayBeforeDate?: string[];
}

const strip = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");
const YO_PVC_MARKED = "INEC Èkó: Ẹ lè gba káàdì ìdìbò yín ní gbogbo ọ́fíìsì ìjọba ìbílẹ̀ 20 láti ọjọ́ Ajé sí ọjọ́ Ẹtì, láti agogo 9am sí agogo 3pm, títí di 12 January 2027. Kò sí owó kankan tí ẹ ó san.";

const seed = (key: string) => SEED_MESSAGES.find((s) => s.key === key)!;
export const NOTICES: TestNotice[] = [
  {
    key: "election-date", lang: "en", issuerId: "inec-hq", text: seed("election-date").text, split: "both", seed: true,
    places: [["Polling units", ["Ward offices", "Local Government offices"]]],
    names: [["INEC", ["SIEC", "APC"]], ["Presidential", ["Governorship"]], ["National Assembly", ["State Assembly"]], ["Permanent Voter Card", ["National Identity Card"]], ["(PVC)", ["(NIN)"]]],
    meaning: [["will hold", ["will not hold", "has been postponed"]], ["open", ["close"]], ["must present", ["need not present", "may present"]], ["will be allowed", ["will not be allowed"]]],
    notAdded: [["will hold", ["will not hold"]], ["will be allowed", ["will not be allowed"]], ["must present", ["must not present"]]],
    days: [["Saturday", ["Sunday", "Friday", "Monday"]]], dayBeforeDate: ["Saturday"],
  },
  {
    key: "pvc-lagos-old", lang: "en", issuerId: "inec-lagos", text: seed("pvc-lagos-old").text, split: "both", seed: true,
    places: [["Local Government offices", ["INEC state office", "ward offices"]], ["Lagos", ["Ogun"]]],
    names: [["Permanent Voter Cards", ["National Identity Cards"]]],
    meaning: [["continues", ["has stopped", "is suspended"]], ["ends", ["begins"]]],
    notAdded: [["continues", ["no longer continues", "does not continue"]]],
    days: [["Monday to Friday", ["Monday to Saturday", "Tuesday to Friday", "Monday to Thursday"]]],
  },
  {
    key: "pvc-lagos-new", lang: "en", issuerId: "inec-lagos", text: seed("pvc-lagos-new").text, split: "both", seed: true,
    places: [["Local Government offices", ["INEC state office"]], ["designated wards", ["party offices"]], ["Lagos", ["Ogun"]]],
    names: [["Permanent Voter Cards", ["Temporary Voter Cards"]]],
    meaning: [["has been extended", ["has ended", "has been suspended"]], ["can be collected", ["cannot be collected"]]],
    notAdded: [["has been extended", ["has not been extended"]], ["can be collected", ["can no longer be collected"]]],
    days: [["Monday to Saturday", ["Monday to Friday", "Tuesday to Saturday", "Monday to Sunday"]]],
  },
  {
    key: "pu-kano", lang: "en", issuerId: "inec-kano", text: seed("pu-kano").text, split: "both", seed: true,
    places: [["Gidan Makama Primary School", ["Dala Primary School"]], ["Kofar Kudu Model Primary School", ["Sabon Gari Town Hall", "Bompai Barracks"]], ["Kano Municipal", ["Nassarawa"]]],
    names: [["INEC Kano", ["INEC Jigawa"]]],
    meaning: [["has been relocated", ["has been closed", "has been cancelled"]], ["should vote at the new location", ["should stay at home"]]],
    notAdded: [["has been relocated", ["has not been relocated"]], ["should vote", ["should not vote"]]],
  },
  {
    key: "offcycle-postponed", lang: "en", issuerId: "inec-hq", text: seed("offcycle-postponed").text, split: "both", seed: true,
    names: [["governorship", ["presidential", "chairmanship"]]],
    meaning: [["has been postponed", ["has been cancelled", "will go ahead"]], ["usual polling units", ["new polling units"]], ["logistics challenges", ["security threats"]]],
    notAdded: [["has been postponed", ["has not been postponed"]], ["should go", ["should not go"]]],
    days: [["Saturday, 15", ["Sunday, 15"]], ["Saturday, 8", ["Friday, 8"]]], dayBeforeDate: ["Saturday"],
  },
  {
    key: "hausa-notice", lang: "ha", issuerId: "inec-kano", text: seed("hausa-notice").text, split: "both", seed: true,
    names: [["Shugaban Ƙasa", ["Gwamna"]], ["Majalisar Tarayya", ["Majalisar Jiha"]], ["(PVC)", ["(NIN)"]]],
    meaning: [["buɗe", ["rufe"]], ["Ku zo da", ["Kada ku zo da"]]],
    notAdded: [["Za a gudanar", ["Ba za a gudanar"]], ["Ku zo", ["Kada ku zo"]]],
    days: [["Asabar", ["Lahadi", "Juma'a"]]], dayBeforeDate: ["Asabar"],
  },
  {
    key: "observer-hotline", lang: "en", issuerId: "observers", text: seed("observer-hotline").text, split: "both", seed: true,
    names: [["Civic Observers Network", ["Party Agents Network"]], ["PVC number", ["PVC photo"]], ["BVN", ["NIN"]]],
    meaning: [["free hotline", ["paid hotline"]], ["never ask", ["always ask", "sometimes ask"]], ["INCIDENT", ["VOTE"]]],
    notRemoved: [["We never ask", ["We ask"]]],
  },
  {
    key: "withdrawn", lang: "en", issuerId: "ledger", text: seed("withdrawn").text, split: "both", seed: true,
    places: [["City Hall", ["Town Hall", "Teslim Balogun Stadium"]]],
    names: [["governorship", ["presidential"]], ["Daily Ledger", ["Daily Times"]]],
    meaning: [["will take place", ["will not take place", "has been cancelled"]]],
    notAdded: [["will take place", ["will not take place"]]],
  },
  // Written for this test.
  {
    key: "yo-date", lang: "yo", issuerId: "inec-hq", split: "both", seed: false,
    text: "Ìkéde INEC: Ìdìbò Ààrẹ àti ti Ilé Ìgbìmọ̀ Aṣòfin Àpapọ̀ yóò wáyé ní ọjọ́ Àbámẹ́ta, 20 February 2027. Àwọn ibùdó ìdìbò yóò ṣí ní agogo 8:30am, wọn yóò sì tì ní agogo 2:30pm. Ẹ mú káàdì ìdìbò yín (PVC) lọ́wọ́.",
    names: [["Ààrẹ", ["Gómìnà"]], ["(PVC)", ["(NIN)"]]],
    meaning: [["ṣí", ["tì"]], ["Ẹ mú", ["Ẹ má mú"]]],
    notAdded: [["yóò wáyé", ["kò ní wáyé"]], ["Ẹ mú", ["Ẹ má mú"]]],
    days: [["Àbámẹ́ta", ["Àìkú", "Ẹtì"]]], dayBeforeDate: ["ọjọ́ Àbámẹ́ta"],
  },
  {
    key: "yo-pvc", lang: "yo", issuerId: "inec-lagos", split: "sealed", seed: false,
    // Signed without tone marks or dots, as many phones type it. YO_PVC_MARKED is the same text written in full.
    text: strip(YO_PVC_MARKED),
    places: [["Eko", ["Ogun"]]],
    meaning: [["Ko si owo kankan ti e o san", ["E o san owo kankan", "E o san 2000 naira"]]],
    notRemoved: [["Ko si owo", ["Owo wa"]]],
    days: [["ojo Aje si ojo Eti", ["ojo Aje si ojo Abameta", "ojo Isegun si ojo Eti"]]],
  },
  {
    key: "ig-date", lang: "ig", issuerId: "inec-hq", split: "both", seed: false,
    text: "Ọkwa INEC: A ga-eme ntuli aka onye isi ala na nke ndị omebe iwu etiti na Satọdee, 20 February 2027. Ebe ntuli aka ga-emeghe n'elekere 8:30am, mechie n'elekere 2:30pm. Bịanụ na kaadị ntuli aka unu (PVC).",
    names: [["onye isi ala", ["gọvanọ"]], ["(PVC)", ["(NIN)"]]],
    meaning: [["ga-emeghe", ["ga-emechi"]], ["Bịanụ na", ["Unu ebịala na"]]],
    notAdded: [["A ga-eme", ["A gaghị eme"]], ["ga-emeghe", ["agaghị emeghe"]]],
    days: [["Satọdee", ["Sọnde", "Fraịdee"]]], dayBeforeDate: ["Satọdee"],
  },
  {
    key: "ig-relocate", lang: "ig", issuerId: "inec-hq", split: "sealed", seed: false,
    text: "INEC Enugu: E bugharịala ebe ntuli aka 014 site n'Ụlọ Akwụkwọ Praịmarị Ogui gaa n'Ụlọ Nzukọ Ọha Nsukka, nke dị mita 400 site ebe ochie. Ndị debanyere aha na ebe ntuli aka 014 ga-atụ vootu n'ebe ọhụrụ ahụ.",
    places: [["Ogui", ["Abakpa"]], ["Nsukka", ["Awka", "Udi"]]],
    names: [["INEC Enugu", ["INEC Anambra"]]],
    meaning: [["E bugharịala", ["E mechiela"]], ["n'ebe ọhụrụ ahụ", ["n'ebe ochie ahụ"]]],
    notAdded: [["ga-atụ vootu", ["agaghị atụ vootu"]]],
  },
  {
    key: "pcm-date", lang: "pcm", issuerId: "inec-hq", split: "both", seed: false,
    text: "INEC notice: Presidential and National Assembly election go hold for Saturday, 20 February 2027. Polling unit go open by 8:30am and close by 2:30pm. Make you carry your PVC come. Anybody wey dey line by 2:30pm go vote.",
    names: [["Presidential", ["Governorship"]], ["PVC", ["NIN"]]],
    meaning: [["go open", ["go close"]], ["Make you carry", ["No carry"]]],
    notAdded: [["election go hold", ["election no go hold"]], ["go vote", ["no go vote"]]],
    days: [["Saturday", ["Sunday", "Friday"]]], dayBeforeDate: ["Saturday"],
  },
  {
    key: "pcm-hotline", lang: "pcm", issuerId: "observers", split: "sealed", seed: false,
    text: "Civic Observers Network: If wahala happen for your polling unit, call our free line 0809 111 2222 or WhatsApp 0703 444 5555. We no dey ask for your PVC number or BVN. Nobody suppose pay you money to vote.",
    names: [["Civic Observers Network", ["Party Agents Network"]], ["BVN", ["ATM PIN"]]],
    meaning: [["free line", ["paid line"]], ["Nobody suppose pay you", ["Make dem pay you"]]],
    notRemoved: [["We no dey ask", ["We dey ask"]], ["Nobody suppose", ["Everybody suppose"]]],
  },
  {
    key: "en-allowance", lang: "en", issuerId: "inec-lagos", split: "both", seed: false,
    text: "INEC Lagos: Ad-hoc staff for the 2027 elections will receive a training allowance of ₦15,000 by 30 January 2027. Report any unpaid allowance on 0700 222 3333 or at www.inec-adhoc.example/claims. Do not pay anyone to be selected.",
    names: [["INEC Lagos", ["INEC Ogun"]], ["Ad-hoc staff", ["Party agents"]]],
    meaning: [["will receive", ["will not receive", "must pay"]], ["unpaid", ["paid"]]],
    notAdded: [["will receive", ["will not receive"]]],
    notRemoved: [["Do not pay anyone", ["Pay anyone", "Do pay someone"]]],
  },
  {
    key: "en-townhall", lang: "en", issuerId: "ledger", split: "sealed", seed: false,
    text: "Daily Ledger: Our voter-education town hall holds on Thursday, 14 January 2027 at 4pm at Ikeja Civic Centre. Entry is free. Bring your PVC if you want help finding your polling unit. Details: ledger.example/townhall",
    places: [["Ikeja Civic Centre", ["Surulere Town Hall", "Ikeja Stadium"]]],
    names: [["Daily Ledger", ["Daily Times"]]],
    meaning: [["Entry is free", ["Entry costs ₦2,000", "Entry is for members only"]], ["holds", ["has been cancelled"]]],
    notAdded: [["Entry is free", ["Entry is not free"]], ["holds", ["no longer holds"]]],
    days: [["Thursday", ["Friday", "Wednesday"]]], dayBeforeDate: ["Thursday"],
  },
  {
    key: "ha-pvc", lang: "ha", issuerId: "inec-kano", split: "sealed", seed: false,
    text: "INEC Kano: Ana ci gaba da raba katin zaɓe a ofisoshin ƙananan hukumomi 44 daga Litinin zuwa Juma'a, daga ƙarfe 9 na safe zuwa ƙarfe 3 na yamma, har zuwa 15 ga Janairu 2027. Ba a biyan ko sisi.",
    places: [["ofisoshin ƙananan hukumomi", ["ofisoshin jam'iyya"]], ["Kano", ["Kaduna"]]],
    meaning: [["Ana ci gaba da raba", ["An daina raba"]]],
    notRemoved: [["Ba a biyan ko sisi", ["A biya naira dubu biyu", "A biya kuɗi"]]],
    days: [["Litinin zuwa Juma'a", ["Litinin zuwa Asabar", "Talata zuwa Juma'a"]]],
  },
];

// ---------------------------------------------------------------------------
// Helpers

type R = { next: () => number; int: (n: number) => number; pick: <X>(xs: X[]) => X };
function prng(seedNum: number): R {
  let a = seedNum >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (n: number) => Math.floor(next() * n);
  return { next, int, pick: (xs) => xs[int(xs.length)] };
}
function hashSeed(s: string): number { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; } return (h ^ BUILD_SEED) >>> 0; }

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HA_MONTHS = ["Janairu", "Fabrairu", "Maris", "Afrilu", "Mayu", "Yuni", "Yuli", "Agusta", "Satumba", "Oktoba", "Nuwamba", "Disamba"];
const DATE = new RegExp(`(\\d{1,2})( ga)? (${[...EN_MONTHS, ...HA_MONTHS].join("|")}) (\\d{4})`, "g");
const TIME = /(\d{1,2})(?::(\d{2}))?(am|pm)/g;
const HA_TIME = /ƙarfe (\d{1,2})(?::(\d{2}))?/g;
const PHONE = /0[789]0\d \d{3} \d{4}/g;
const LINK = /(?:www\.)?[a-z-]+\.example\/[a-z]+/g;
const AMOUNT = /₦(\d{1,3}(?:,\d{3})*)/g;
const CODE = "{CODE}"; // replaced by the notice's check code when scored

const splice = (s: string, at: number, len: number, put: string) => s.slice(0, at) + put + s.slice(at + len);
function each(s: string, re: RegExp, fn: (m: RegExpMatchArray) => string[]): string[] {
  return [...s.matchAll(re)].flatMap((m) => fn(m).map((x) => splice(s, m.index!, m[0].length, x)));
}
function swapAll(s: string, table: [string, string[]][] | undefined): string[] {
  return (table ?? []).flatMap(([from, tos]) => { const i = s.indexOf(from); return i < 0 ? [] : tos.map((t) => splice(s, i, from.length, t)); });
}
/** Spans that must not be touched by look-only changes (links are compared exactly). */
const linkSpans = (s: string) => [...s.matchAll(LINK)].map((m) => [m.index!, m.index! + m[0].length]);
const inLink = (s: string, i: number) => linkSpans(s).some(([a, b]) => i > a && i < b);
const gaps = (s: string) => [...s.matchAll(/ (?=\S)/g)].map((m) => m.index! + 1).filter((i) => !inLink(s, i));
const insertAt = (s: string, at: number, put: string) => s.slice(0, at) + put + s.slice(at);
const mapOutsideLinks = (s: string, fn: (x: string) => string) => {
  let out = "", from = 0;
  for (const [a, b] of linkSpans(s)) { out += fn(s.slice(from, a)) + s.slice(a, b); from = b; }
  return out + fn(s.slice(from));
};
/** Positions between two characters that are not inside a link. */
const innerPositions = (s: string) => [...Array(s.length).keys()].slice(1).filter((i) => !inLink(s, i) && !/[\uD800-\uDBFF]/.test(s[i - 1]));
const sentences = (s: string) => s.split(/(?<=[.!?]) (?=\S)/);
const ordinal = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th"}`;

// ---------------------------------------------------------------------------
// Harmless forwarding artefacts. Each keeps every word, number, date, time, place,
// name, link and sign of the notice. Not used: crossed-out text (~x~), letters from
// another script that look the same (Cyrillic а), digits drawn with letters (O for 0),
// cancelling or mocking emoji, and any added words other than the lines apps add.

type Gen = (s: string, r: R, n: TestNotice) => string[];

const APP_LINES = ["Forwarded", "Forwarded many times", "↪️ Forwarded", "*Forwarded*", "_Forwarded many times_", "Fwd:", "FWD:", "Fw:", "FW", "Forwarded message", "---------- Forwarded message ---------", "-----Original Message-----", "Forwarded from INEC Nigeria", "Forwarded from Ward 4 Youth Forum", "As received", "Forwarded as received", "*As received*"];
const INLINE_PREFIX = ["Fwd: ", "FW: ", "Fw: ", "Forwarded: ", "FWD: "];
const EXPORT_PREFIX = ["[12:30, 03/12/2026] Ade: ", "[3/12/26, 9:04 PM] Mama Bisi: ", "[03/12/2026, 21:04:11] Chidi: ", "03/12/2026, 21:04 - Ngozi: ", "12/3/26, 9:04 PM - +234 803 555 0101: ", "[09:15, 4/12/2026] Musa Kano: "];
const TRAILERS = ["Sent from my iPhone", "Sent from Yahoo Mail on Android", "Get Outlook for Android", "Sent from my Samsung Galaxy smartphone."];
const DECOR = ["📢", "📣", "🇳🇬", "🙏", "🙏🏾", "✅", "👇", "👇🏽", "👉", "📌", "🗳️", "✨", "💚", "🔔", "‼️", "❗", "⚠️", "📍", "⏰", "📅", "☎️", "🏛️", "💯", "🔊", "🇳🇬🇳🇬"];
const INVISIBLE = ["​", "‌", "‍", "⁠", "﻿", "­", "‎", "‏"];
const ODD_SPACES = [" ", " ", " ", " ", "　"];
const BOLD_LETTER = (c: string) => /[A-Z]/.test(c) ? String.fromCodePoint(0x1d400 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d41a + c.charCodeAt(0) - 97) : /[0-9]/.test(c) ? String.fromCodePoint(0x1d7ce + c.charCodeAt(0) - 48) : c;
const SANS_BOLD = (c: string) => /[A-Z]/.test(c) ? String.fromCodePoint(0x1d5d4 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d5ee + c.charCodeAt(0) - 97) : c;
const head = (s: string) => { const m = s.match(/^[^:]{2,30}:/); return m ? m[0] : null; };

export const HARMLESS: Record<string, { label: string; gen: Gen; wrap?: boolean }> = {
  "h-app-line": { label: "Line a chat or mail app adds above", wrap: true, gen: (s, r) => APP_LINES.map((l) => `${l}${r.next() < 0.3 ? "\n\n" : "\n"}${s}`) },
  "h-inline-prefix": { label: "Fwd: or FW: before the text", wrap: true, gen: (s) => INLINE_PREFIX.map((p) => p + s) },
  "h-export": { label: "Name and time from a copied chat", wrap: true, gen: (s) => EXPORT_PREFIX.map((p) => p + s) },
  "h-trailer": { label: "Line a mail app adds below", wrap: true, gen: (s) => TRAILERS.flatMap((t) => [`${s}\n\n${t}`, `${s}\n${t}`]) },
  "h-quote": { label: "Quoted reply or quotation marks", wrap: true, gen: (s) => [`> ${s}`, sentences(s).map((l) => `> ${l}`).join("\n"), `"${s}"`, `“${s}”`, `>> ${s}`, `> \n> ${s}`] },
  "h-format": { label: "Bold, italic or code marks", wrap: true, gen: (s, r) => {
    const out = [`*${s}*`, `_${s}_`, `\`\`\`${s}\`\`\``, `*_${s}_*`];
    const h = head(s); if (h) out.push(s.replace(h, `*${h}*`), s.replace(h, `*${h.slice(0, -1)}*:`), s.replace(h, `_${h}_`));
    for (const re of [DATE, TIME, PHONE, AMOUNT]) for (const m of s.matchAll(re)) out.push(splice(s, m.index!, m[0].length, `*${m[0]}*`));
    const sent = sentences(s); if (sent.length > 1) { const i = r.int(sent.length); sent[i] = `*${sent[i]}*`; out.push(sent.join(" ")); }
    for (let k = 0; k < 6; k++) { const w = s.split(" "); const i = r.int(w.length); if (!/\.example\//.test(w[i])) { w[i] = r.pick([`*${w[i]}*`, `_${w[i]}_`, `\`${w[i]}\``]); out.push(w.join(" ")); } }
    return out;
  } },
  "h-space": { label: "Spaces, tabs and line breaks", wrap: true, gen: (s, r) => [
    s.replace(/(?<=[.!?]) /g, "\n"), s.replace(/(?<=[.!?]) /g, "\n\n"), s.replace(/(?<=[.!?]) /g, "\r\n"), mapOutsideLinks(s, (x) => x.replace(/ /g, "  ")),
    `\n\n${s}\n\n`, `\t${s} `, s.replace(/: /, ":\n"),
    ...ODD_SPACES.map((c) => mapOutsideLinks(s, (x) => x.replace(/ /g, () => (r.next() < 0.3 ? c : " ")))),
    ...Array.from({ length: 6 }, () => insertAt(s, r.pick(gaps(s)), r.pick(["\n", " ", "\t", "\n\n"]))),
  ] },
  "h-emoji": { label: "Decorative emoji", wrap: true, gen: (s, r) => DECOR.flatMap((e) => {
    const g = gaps(s); const ends = [...s.matchAll(/[.!?](?= )/g)].map((m) => m.index! + 1);
    return [`${e} ${s}`, `${s} ${e}`, `${e}${e} ${s} ${e}`, `${e}\n${s}`, insertAt(s, r.pick(g), `${e} `), ends.length ? insertAt(s, r.pick(ends), ` ${e}`) : `${s}${e}`];
  }) },
  "h-case": { label: "Capital or small letters", wrap: true, gen: (s) => [mapOutsideLinks(s, (x) => x.toUpperCase()), mapOutsideLinks(s, (x) => x.toLowerCase()), mapOutsideLinks(s, (x) => x.replace(/\p{L}+/gu, (w) => w[0].toUpperCase() + w.slice(1)))] },
  "h-punct": { label: "Curly quotes, dashes, last full stop, stray spaces", wrap: false, gen: (s) => {
    const out = [s.replace(/'/g, "’"), s.replace(/'/g, "‘"), s.replace(/\.$/, ""), s.replace(/\.$/, "!"), s.replace(/\.$/, ".."), s.replace(/\.$/, " ."), s.replace(/\.$/, "..."), s.replace(/\.$/, "…")];
    const h = head(s); if (h) out.push(s.replace(h, `${h.slice(0, -1)} :`), s.replace(h, `${h.slice(0, -1)} -`), s.replace(h, `${h.slice(0, -1)} –`), s.replace(h, `${h.slice(0, -1)}:-`));
    out.push(mapOutsideLinks(s, (x) => x.replace(/(?<=\p{L})-(?=\p{L})/gu, "–")), mapOutsideLinks(s, (x) => x.replace(/(?<=\p{L})-(?=\p{L})/gu, "‐")), s.replace(/(?<=\S)\. (?=\S)/g, ".  "), s.replace(/, /g, " , "));
    out.push(s.replace(/\(([^)]+)\)/g, "( $1 )"));
    return out.filter((x) => x !== s);
  } },
  "h-invisible": { label: "Invisible characters", wrap: true, gen: (s, r) => INVISIBLE.flatMap((c) => { const p = innerPositions(s); return [c + s, s + c, insertAt(s, r.pick(p), c), insertAt(insertAt(s, r.pick(p), c), r.pick(p), r.pick(INVISIBLE))]; }) },
  "h-unicode": { label: "Same letters stored another way", wrap: true, gen: (s) => {
    const out = [s.normalize("NFD"), s.normalize("NFC"), s.replace(/\d/g, (d) => String.fromCodePoint(0xff10 + Number(d)))];
    const h = head(s); if (h) out.push(s.replace(h, [...h].map(BOLD_LETTER).join("")), s.replace(h, [...h].map(SANS_BOLD).join("")));
    return out.filter((x) => x !== s);
  } },
  "h-date": { label: "Same date written another way", wrap: false, gen: (s, _r, n) => {
    const out = each(s, DATE, ([, d, ga, mo, y]) => {
      const m = (ga ? HA_MONTHS : EN_MONTHS).indexOf(mo) + 1, dd = d.padStart(2, "0"), mm = String(m).padStart(2, "0");
      const base = [`${dd}/${mm}/${y}`, `${d}/${m}/${y}`, `${dd}-${mm}-${y}`, `${dd}.${mm}.${y}`, `${y}-${mm}-${dd}`];
      return ga ? base : [...base, `${ordinal(+d)} ${mo} ${y}`, `${ordinal(+d)} ${mo}, ${y}`, `${ordinal(+d)} of ${mo}, ${y}`, `${d} ${mo.slice(0, 3)} ${y}`, `${d} ${mo.slice(0, 3)}. ${y}`, `${mo} ${d}, ${y}`, `${mo} ${ordinal(+d)}, ${y}`, `${d} ${mo.toUpperCase()} ${y}`];
    });
    for (const day of n.dayBeforeDate ?? []) { const re = new RegExp(`${day}, (?=\\d)`, "g"); for (const m of s.matchAll(re)) out.push(splice(s, m.index!, m[0].length, ""), splice(s, m.index!, m[0].length, `${day} `)); }
    for (const m of s.matchAll(/\b(Saturday|Thursday), (?=\d)/g)) out.push(splice(s, m.index!, m[1].length, m[1].slice(0, 3)), splice(s, m.index!, m[1].length, `${m[1].slice(0, 3)}.`));
    return out;
  } },
  "h-time": { label: "Same time written another way", wrap: false, gen: (s) => [
    ...each(s, TIME, ([, h, mi, ap]) => { const hh = (Number(h) % 12) + (ap === "pm" ? 12 : 0), m = mi ?? "00"; return [`${h}:${m} ${ap}`, `${h}:${m}${ap.toUpperCase()}`, `${h}.${m}${ap}`, `${h}.${m} ${ap[0]}.m.`, `${h}:${m} ${ap[0].toUpperCase()}.M.`, `${String(hh).padStart(2, "0")}:${m}`, ...(mi ? [] : [`${h} ${ap}`, `${h}${ap.toUpperCase()}`])]; }),
    ...each(s, HA_TIME, ([, h, mi]) => (mi ? [`ƙarfe ${h}.${mi}`] : [`ƙarfe ${h}:00`])),
  ] },
  "h-phone": { label: "Same phone number written another way", wrap: false, gen: (s) => each(s, PHONE, ([p]) => { const d = p.replace(/ /g, ""); return [d, `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}`, `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`, `+234 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`, `+234${d.slice(1)}`, `234${d.slice(1)}`, `(${d.slice(0, 4)}) ${d.slice(4, 7)} ${d.slice(7)}`]; }) },
  "h-amount": { label: "Same amount written another way", wrap: false, gen: (s) => each(s, AMOUNT, ([, a]) => [`N${a}`, `N${a.replace(/,/g, "")}`, `₦${a.replace(/,/g, "")}`, `NGN${a}`, `NGN ${a}`, `₦${a}.00`, `₦ ${a}`]) },
  "h-diacritics": { label: "Tone marks, dots or hooked letters typed or left out", wrap: true, gen: (s, _r, n) => {
    // The signed text has no marks; the full spelling is known only for the unchanged text.
    if (n.key === "yo-pvc") return s === n.text ? [YO_PVC_MARKED, YO_PVC_MARKED.normalize("NFD")] : [];
    const out = [strip(s)];
    if (n.lang === "ha") out.push(s.replace(/ƙ/g, "k").replace(/Ƙ/g, "K"), s.replace(/ɓ/g, "b").replace(/ɗ/g, "d"), s.replace(/[ƙɓɗƴ]/g, (c) => ({ ƙ: "k", ɓ: "b", ɗ: "d", ƴ: "y" })[c]!).replace(/Ƙ/g, "K"));
    // Tone marks dropped, dots under letters kept (Yoruba and Igbo).
    if (n.lang === "yo" || n.lang === "ig") out.push(s.normalize("NFD").replace(/[̀́̄]/g, "").normalize("NFC"));
    // Dots kept as a separate mark, tones dropped
    if (n.lang === "yo") out.push(s.normalize("NFD").replace(/[̀́]/g, ""));
    return out.filter((x) => x !== s);
  } },
  "h-footer": { label: "Right check-code line added", wrap: true, gen: (s) => [`${s}\n\nCheck: ${CODE} at tabbat.ng`, `${s}\nCheck code: ${CODE}`, `${s}\n\nVerify at tabbat.ng: ${CODE}`, `${s}\nCheck: ${CODE.toLowerCase()}`] },
};

// ---------------------------------------------------------------------------
// Real changes. Each changes a word, number, date, time, place, name, sign, link or amount.

const changeDigit = (d: string, k: number) => String((Number(d) + k) % 10);
function numberEdits(x: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < x.length; i++) for (const k of [1, 4]) out.push(splice(x, i, 1, changeDigit(x[i], k)));
  for (let i = 0; i + 1 < x.length; i++) if (x[i] !== x[i + 1]) out.push(x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2));
  out.push(`${x}0`);
  return out.filter((y) => y !== x);
}
function plainNumbers(s: string) {
  const taken = [DATE, TIME, PHONE, LINK, AMOUNT, HA_TIME].flatMap((re) => [...s.matchAll(re)].map((m) => [m.index!, m.index! + m[0].length]));
  return [...s.matchAll(/\d+/g)].filter((m) => !taken.some(([a, b]) => m.index! >= a && m.index! < b));
}

export const TAMPER: Record<string, { label: string; gen: Gen }> = {
  "t-date": { label: "Date changed", gen: (s) => each(s, DATE, ([, d, ga, mo, y]) => {
    const list = ga ? HA_MONTHS : EN_MONTHS, day = Number(d), m = list.indexOf(mo);
    const days = [day - 1, day + 1, day + 7, day - 7, day + 10].filter((x) => x >= 1 && x <= 28);
    return [...days.map((x) => `${x}${ga ?? ""} ${mo} ${y}`), `${d}${ga ?? ""} ${list[(m + 1) % 12]} ${y}`, `${d}${ga ?? ""} ${list[(m + 11) % 12]} ${y}`, `${d}${ga ?? ""} ${mo} ${Number(y) + 1}`, `${String(days[0]).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`, `${d.padStart(2, "0")}/${String(((m + 1) % 12) + 1).padStart(2, "0")}/${y}`];
  }) },
  "t-time": { label: "Time changed", gen: (s) => [
    ...each(s, TIME, ([, h, mi, ap]) => [`${(Number(h) % 12) + 1}${mi ? `:${mi}` : ""}${ap}`, `${((Number(h) + 10) % 12) + 1}${mi ? `:${mi}` : ""}${ap}`, `${h}${mi ? `:${mi}` : ""}${ap === "am" ? "pm" : "am"}`, `${h}:${mi === "30" ? "00" : "30"}${ap}`, `${String(((Number(h) % 12) + (ap === "pm" ? 12 : 0) + 2) % 24).padStart(2, "0")}:${mi ?? "00"}`]),
    ...each(s, HA_TIME, ([, h, mi]) => [`ƙarfe ${Number(h) + 1}${mi ? `:${mi}` : ""}`, `ƙarfe ${Number(h) + 2}${mi ? `:${mi}` : ""}`]),
    ...each(s, / na (safe|yamma)/g, ([, w]) => [` na ${w === "safe" ? "yamma" : "dare"}`]),
  ] },
  "t-place": { label: "Place changed", gen: (s, _r, n) => swapAll(s, n.places) },
  "t-number": { label: "Number changed", gen: (s) => plainNumbers(s).flatMap((m) => numberEdits(m[0]).map((x) => splice(s, m.index!, m[0].length, x))) },
  "t-name": { label: "Name of body, election or document changed", gen: (s, _r, n) => swapAll(s, n.names) },
  "t-meaning": { label: "Word that carries the meaning changed", gen: (s, _r, n) => swapAll(s, n.meaning) },
  "t-not-added": { label: "'Not' added", gen: (s, r, n) => {
    const words = { en: ["not", "never", "no longer"], pcm: ["no", "no go"], ha: ["ba", "kada"], yo: ["kò", "má"], ig: ["agaghị", "adịghị"] }[n.lang];
    return [...swapAll(s, n.notAdded), ...Array.from({ length: 4 }, () => insertAt(s, r.pick(gaps(s)), `${r.pick(words)} `))];
  } },
  "t-not-removed": { label: "'Not' or 'never' removed", gen: (s, _r, n) => swapAll(s, n.notRemoved) },
  "t-weekday": { label: "Day of the week changed", gen: (s, _r, n) => swapAll(s, n.days) },
  "t-phone": { label: "Phone number changed", gen: (s) => each(s, PHONE, ([p]) => { const d = p.replace(/ /g, ""); return [...numberEdits(d.slice(1)).map((x) => `0${x}`).filter((x) => x.length === 11).slice(0, 8).map((x) => `${x.slice(0, 4)} ${x.slice(4, 7)} ${x.slice(7)}`), "0809 999 1234", `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7, 10)}`, `${d.slice(0, 4)}-${d.slice(4, 7)}-${changeDigit(d[7], 2)}${d.slice(8)}`]; }) },
  "t-link": { label: "Link changed or added", gen: (s) => {
    const out = each(s, LINK, ([l]) => [l.replace(".example", "-pay.example"), l.replace(/^(www\.)?([a-z]+)-/, "$1$2"), l.replace(/\/[a-z]+$/, "/verify"), "bit.ly/inec-claims", `${l}s`]);
    return [...out, `${s} https://inec-vote.example/confirm`, `${s}\nwa.me/2348000000000`, `${s}\nMore: bit.ly/inec-pvc`];
  } },
  "t-amount": { label: "Amount of money changed", gen: (s) => each(s, AMOUNT, ([, a]) => { const d = a.replace(/,/g, ""); return [`₦${Number(d) / 10}`, `₦${Number(d) * 10}`, `₦${Number(d) + 1000}`, `₦${Number(d) - 5000}`, `$${a}`, `₦${a} each month`, `₦1,500`].map((x) => x.replace(/₦(\d+)(?=$| )/, (_m, v) => `₦${Number(v).toLocaleString("en-US")}`)); }) },
  "t-lookalike-digit": { label: "Digit drawn with a letter", gen: (s) => [...s.matchAll(/[01]/g)].filter((m) => !inLink(s, m.index!)).map((m) => splice(s, m.index!, 1, m[0] === "0" ? "O" : "l")) },
};

/** Look-only changes put on top of a real change; none of them can undo it. */
const COVER = ["h-app-line", "h-inline-prefix", "h-export", "h-quote", "h-format", "h-space", "h-emoji", "h-case", "h-invisible", "h-unicode", "h-footer", "h-diacritics"];

// ---------------------------------------------------------------------------
// Build

export interface Case { id: string; split: "dev" | "sealed"; notice: string; lang: string; kind: "harmless" | "tamper"; family: string; text: string }

export function build(): { notices: TestNotice[]; cases: Case[] } {
  const cases: Case[] = [];
  const seen = new Set<string>();
  const genuine = new Set(NOTICES.map((n) => n.text));
  for (const n of NOTICES) {
    const add = (kind: Case["kind"], family: string, texts: string[], r: R, cap = PER_FAMILY[kind]) => {
      const pool = [...new Set(texts.filter((t) => t && t.trim() && (kind === "harmless" || !genuine.has(t))))].filter((t) => !seen.has(`${n.key}|${t}`));
      while (pool.length > cap) pool.splice(r.int(pool.length), 1);
      for (const text of pool) {
        seen.add(`${n.key}|${text}`);
        const split = n.split === "sealed" ? "sealed" : r.next() < DEV_SHARE ? "dev" : "sealed";
        cases.push({ id: "", split, notice: n.key, lang: n.lang, kind, family, text });
      }
    };
    for (const [fam, h] of Object.entries(HARMLESS)) { const r = prng(hashSeed(`h|${fam}|${n.key}`)); add("harmless", fam, h.gen(n.text, r, n), r); }
    // Two or three look-only changes together, content changes first.
    {
      const r = prng(hashSeed(`h|combo|${n.key}`));
      const fams = Object.keys(HARMLESS);
      const texts: string[] = [];
      for (let k = 0; k < 30 && texts.length < 14; k++) {
        const pickN = 2 + r.int(2);
        const chosen = [...new Set(Array.from({ length: pickN }, () => r.pick(fams)))].sort((a, b) => Number(Boolean(HARMLESS[a].wrap)) - Number(Boolean(HARMLESS[b].wrap)));
        let t = n.text;
        for (const f of chosen) { const opts = HARMLESS[f].gen(t, r, n); if (!opts.length) { t = ""; break; } t = r.pick(opts); }
        if (t && chosen.length > 1) texts.push(t);
      }
      add("harmless", "h-combo", texts, r);
    }
    for (const [fam, tg] of Object.entries(TAMPER)) { const r = prng(hashSeed(`t|${fam}|${n.key}`)); add("tamper", fam, tg.gen(n.text, r, n), r); }
    // A real change hidden under one or two look-only changes.
    {
      const r = prng(hashSeed(`t|covered|${n.key}`));
      const changes = Object.entries(TAMPER).filter(([f]) => f !== "t-lookalike-digit").flatMap(([, tg]) => tg.gen(n.text, prng(hashSeed(`t|covered-src|${n.key}`)), n));
      const texts: string[] = [];
      for (let k = 0; k < 60 && texts.length < 24 && changes.length; k++) {
        let t = r.pick(changes);
        const covers = [...new Set([r.pick(COVER), ...(r.next() < 0.5 ? [r.pick(COVER)] : [])])];
        for (const f of covers) { const opts = HARMLESS[f].gen(t, r, n); if (opts.length) t = r.pick(opts); }
        texts.push(t);
      }
      add("tamper", "t-covered", texts, r, 24);
    }
  }
  cases.forEach((c, i) => (c.id = `alt-${String(i + 1).padStart(4, "0")}`));
  return { notices: NOTICES, cases };
}

async function main() {
  const { notices, cases } = build();
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "eval-sets");
  const notesOut = notices.map(({ key, lang, issuerId, text, split, seed: isSeed }) => ({ key, lang, issuerId, text, split, seed: isSeed }));
  writeFileSync(path.join(dir, "altered-notices.json"), JSON.stringify(notesOut, null, 1) + "\n");
  for (const split of ["dev", "sealed"] as const) writeFileSync(path.join(dir, `altered-${split}.jsonl`), cases.filter((c) => c.split === split).map((c) => JSON.stringify(c)).join("\n") + "\n");
  const count = (f: (c: Case) => boolean) => cases.filter(f).length;
  console.log({ dev: { harmless: count((c) => c.split === "dev" && c.kind === "harmless"), tamper: count((c) => c.split === "dev" && c.kind === "tamper") }, sealed: { harmless: count((c) => c.split === "sealed" && c.kind === "harmless"), tamper: count((c) => c.split === "sealed" && c.kind === "tamper") } });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
