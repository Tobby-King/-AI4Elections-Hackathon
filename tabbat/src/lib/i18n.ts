/**
 * Voter-facing answers in English, Nigerian Pidgin, Hausa, Yorùbá and Igbo.
 *
 * Written once in plain language. The non-English strings are first drafts
 * and MUST be reviewed by a native speaker before any pilot; see
 * docs/language-review.md for the review checklist and status.
 */
import type { Lang, Rating } from "./types";
import { identifyLanguage } from "./langid";

type Strings = {
  verified: { headline: string; body: string };
  altered: { headline: string; body: string };
  outdated: { headline: string; body: string; expired: string; superseded: string; revoked: string; notYet: string };
  factcheck: { headline: string; body: string };
  unverified: { headline: string; body: string; claims: string };
  ratings: Record<Rating, string>;
  disclaimer: string;
  codeOnly: string;
  unknownCode: string;
};

export const STRINGS: Record<Lang, Strings> = {
  en: {
    verified: {
      headline: "Verified official message",
      body: "This message was signed by {issuer} on {date}. It is valid until {until}.",
    },
    altered: {
      headline: "Altered official message",
      body: "This looks like a message from {issuer}, but words have been changed. Compare it with the original below. Do not act on the changed version.",
    },
    outdated: {
      headline: "Genuine but outdated",
      body: "{issuer} did send this message on {date}, but it is no longer current: {reason}.",
      expired: "it expired on {until}",
      superseded: "a newer notice has replaced it",
      revoked: "the issuer has withdrawn it",
      notYet: "it only takes effect on {from}",
    },
    factcheck: {
      headline: "Matches a published fact-check",
      body: "{source} checked this claim on {date} and rated it {rating}. {summary}",
    },
    unverified: {
      headline: "Not verified, sent to fact-checkers",
      body: "Tabbat cannot confirm this message. It has been sent to human fact-checkers. Check back with ticket {ticket}. Until then, rely only on official INEC channels.",
      claims: "It names {claimed} but carries no matching signature.",
    },
    ratings: { false: "false", misleading: "misleading", "missing-context": "missing context", true: "true" },
    disclaimer: "Tabbat only says “official” when a signature proves it, and only a human fact-checker can say a claim is false.",
    codeOnly: "Compare the text you received with the signed text: “{text}”",
    unknownCode: "No signed message has the code {code}. A real Tabbat code always matches a registry entry, so treat this message with caution.",
  },
  pcm: {
    verified: {
      headline: "Na correct official message",
      body: "{issuer} sign this message for {date}. E dey valid reach {until}.",
    },
    altered: {
      headline: "Dem don change this official message",
      body: "E be like message from {issuer}, but person don change some words. Check the original wey dey below. No follow the one wey dem change.",
    },
    outdated: {
      headline: "Na true message, but e don old",
      body: "{issuer} send this message for {date}, but e no dey current again: {reason}.",
      expired: "e don expire for {until}",
      superseded: "new notice don replace am",
      revoked: "the person wey send am don withdraw am",
      notYet: "e go start only for {from}",
    },
    factcheck: {
      headline: "Fact-checkers don check this matter",
      body: "{source} check this claim for {date}, dem talk say e be {rating}. {summary}",
    },
    unverified: {
      headline: "We no fit confirm am, fact-checkers go check",
      body: "Tabbat no fit confirm this message. We don send am give fact-checkers. Use ticket {ticket} check back. For now, follow only official INEC channels.",
      claims: "E call {claimed} name, but e no get correct signature.",
    },
    ratings: { false: "lie", misleading: "something wey go mislead person", "missing-context": "half story", true: "true" },
    disclaimer: "Tabbat go only talk “official” if signature prove am, and na only human fact-checker fit talk say claim na lie.",
    codeOnly: "Compare wetin you receive with the text wey dem sign: “{text}”",
    unknownCode: "No signed message get this code {code}. Real Tabbat code must match registry, so take care with this message.",
  },
  ha: {
    verified: {
      headline: "Sakon hukuma ne na gaskiya",
      body: "{issuer} ne ya sanya hannu kan wannan sakon a ranar {date}. Yana aiki har zuwa {until}.",
    },
    altered: {
      headline: "An canza sakon hukuma",
      body: "Wannan yana kama da sakon {issuer}, amma an canza wasu kalmomi. Kwatanta shi da ainihin sakon da ke ƙasa. Kada ku yi aiki da wanda aka canza.",
    },
    outdated: {
      headline: "Na gaskiya ne amma ya tsufa",
      body: "{issuer} ya aika wannan sakon a ranar {date}, amma yanzu ba ya aiki: {reason}.",
      expired: "wa'adinsa ya ƙare a ranar {until}",
      superseded: "an maye gurbinsa da sabuwar sanarwa",
      revoked: "wanda ya bayar ya janye shi",
      notYet: "zai fara aiki ne a ranar {from}",
    },
    factcheck: {
      headline: "Masu tantance gaskiya sun duba wannan",
      body: "{source} sun duba wannan ikirari a ranar {date} kuma sun ce {rating} ne. {summary}",
    },
    unverified: {
      headline: "Ba a tabbatar ba, an aika wa masu tantancewa",
      body: "Tabbat ba zai iya tabbatar da wannan sakon ba. An aika shi ga masu tantance gaskiya. Ku sake duba da tikitin {ticket}. Kafin nan, ku dogara da tashoshin INEC na hukuma kawai.",
      claims: "Ya ambaci {claimed} amma ba shi da sa hannun da ya dace.",
    },
    ratings: { false: "ƙarya", misleading: "mai ɓatarwa", "missing-context": "babu cikakken bayani", true: "gaskiya" },
    disclaimer: "Tabbat yana cewa “na hukuma” ne kawai idan sa hannu ya tabbatar da hakan, kuma mai tantance gaskiya ne kaɗai zai iya cewa ikirari ƙarya ne.",
    codeOnly: "Kwatanta sakon da kuka karɓa da wanda aka sanya wa hannu: “{text}”",
    unknownCode: "Babu sakon da aka sanya wa hannu mai lamba {code}. Lambar Tabbat ta gaskiya tana daidai da rajista, don haka ku yi hankali da wannan sakon.",
  },
  yo: {
    verified: {
      headline: "Ifiranṣẹ osise tí a fìdí rẹ̀ múlẹ̀",
      body: "{issuer} ló fọwọ́ sí ifiranṣẹ yìí ní {date}. Ó wúlò títí di {until}.",
    },
    altered: {
      headline: "Wọ́n ti yí ifiranṣẹ osise padà",
      body: "Ó jọ ifiranṣẹ láti ọ̀dọ̀ {issuer}, ṣùgbọ́n wọ́n ti yí àwọn ọ̀rọ̀ kan padà. Ẹ fi wé ojúlówó ifiranṣẹ tó wà nísàlẹ̀. Ẹ má ṣe tẹ̀lé èyí tí wọ́n yí padà.",
    },
    outdated: {
      headline: "Òótọ́ ni, ṣùgbọ́n ó ti pẹ́",
      body: "{issuer} fi ifiranṣẹ yìí ránṣẹ́ ní {date}, ṣùgbọ́n kò wúlò mọ́: {reason}.",
      expired: "àsìkò rẹ̀ parí ní {until}",
      superseded: "ìkéde tuntun ti rọ́pò rẹ̀",
      revoked: "ẹni tó fi ránṣẹ́ ti fà á sẹ́yìn",
      notYet: "yóò bẹ̀rẹ̀ ní {from}",
    },
    factcheck: {
      headline: "Àwọn olùṣàyẹ̀wò òtítọ́ ti ṣàyẹ̀wò èyí",
      body: "{source} ṣàyẹ̀wò ọ̀rọ̀ yìí ní {date}, wọ́n sì sọ pé {rating} ni. {summary}",
    },
    unverified: {
      headline: "A kò tíì fìdí rẹ̀ múlẹ̀, a ti fi ránṣẹ́ sí àwọn olùṣàyẹ̀wò",
      body: "Tabbat kò lè fìdí ifiranṣẹ yìí múlẹ̀. A ti fi ránṣẹ́ sí àwọn olùṣàyẹ̀wò òtítọ́. Ẹ padà wá wò pẹ̀lú tíkẹ́ẹ̀tì {ticket}. Títí di ìgbà náà, ẹ gbẹ́kẹ̀lé àwọn ìkànnì INEC osise nìkan.",
      claims: "Ó dárúkọ {claimed}, ṣùgbọ́n kò ní ìbuwọ́lù tó bá a mu.",
    },
    ratings: { false: "irọ́", misleading: "ṣìnilọ́nà", "missing-context": "àlàyé kò pé", true: "òótọ́" },
    disclaimer: "Tabbat máa ń sọ pé “osise” ni nígbà tí ìbuwọ́lù bá fìdí rẹ̀ múlẹ̀ nìkan, olùṣàyẹ̀wò ènìyàn nìkan ló lè sọ pé irọ́ ni.",
    codeOnly: "Ẹ fi ọ̀rọ̀ tí ẹ gbà wé èyí tí wọ́n fọwọ́ sí: “{text}”",
    unknownCode: "Kò sí ifiranṣẹ tí a fọwọ́ sí tó ní kóòdù {code}. Kóòdù Tabbat gidi máa ń bá ìforúkọsílẹ̀ mu, nítorí náà ẹ ṣọ́ra pẹ̀lú ifiranṣẹ yìí.",
  },
  ig: {
    verified: {
      headline: "Ezigbo ozi gọọmentị",
      body: "{issuer} bịanyere aka n'ozi a na {date}. Ọ dị irè ruo {until}.",
    },
    altered: {
      headline: "A gbanweela ozi gọọmentị a",
      body: "Ọ dị ka ozi sitere n'aka {issuer}, mana a gbanweela ụfọdụ okwu. Tụnyere ya na ozi mbụ dị n'okpuru. Emela ihe ozi a gbanwere kwuru.",
    },
    outdated: {
      headline: "Ọ bụ eziokwu, mana oge ya agafeela",
      body: "{issuer} zipụrụ ozi a na {date}, mana ọ dịghịzi irè: {reason}.",
      expired: "oge ya gwụrụ na {until}",
      superseded: "ọkwa ọhụrụ edochiela ya",
      revoked: "onye zipụrụ ya ewepụla ya",
      notYet: "ọ ga-amalite naanị na {from}",
    },
    factcheck: {
      headline: "Ndị nyocha eziokwu enyochaala nke a",
      body: "{source} nyochara okwu a na {date} ma kwuo na ọ bụ {rating}. {summary}",
    },
    unverified: {
      headline: "Akwadobeghị ya, e zigara ya ndị nyocha",
      body: "Tabbat enweghị ike ịkwado ozi a. E zigara ya ndị nyocha eziokwu. Jiri tiketi {ticket} lelee ọzọ. Ruo mgbe ahụ, tụkwasị obi naanị n'ọwa INEC gọọmentị.",
      claims: "Ọ kpọrọ aha {claimed}, mana o nweghị mbinye aka kwekọrọ.",
    },
    ratings: { false: "ụgha", misleading: "na-eduhie mmadụ", "missing-context": "akụkọ ezughị ezu", true: "eziokwu" },
    disclaimer: "Tabbat na-ekwu “nke gọọmentị” naanị mgbe mbinye aka gosiri ya, ọ bụkwa naanị onye nyocha mmadụ nwere ike ikwu na okwu bụ ụgha.",
    codeOnly: "Tụnyere ozi i natara na nke e binyere aka: “{text}”",
    unknownCode: "Ọ dịghị ozi e binyere aka nwere koodu {code}. Ezigbo koodu Tabbat na-adakọ na ndekọ, ya mere kpachara anya n'ozi a.",
  },
};

export function fill(tpl: string, vars: Record<string, string | undefined>): string {
  return tpl.replace(/\{(\w+)\}/g, (_m, k) => vars[k] ?? "");
}

const LOCALES: Record<Lang, string> = { en: "en-NG", pcm: "en-NG", ha: "ha-NG", yo: "yo-NG", ig: "ig-NG" };

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  try {
    return new Intl.DateTimeFormat(LOCALES[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

// ---------------------------------------------------------------------------
// Language identification lives in langid.ts (shared with the browser).

export function detectLang(text: string): Lang {
  return identifyLanguage(text).lang;
}

// ---------------------------------------------------------------------------
// The big one-line answer word.

export type BigWord = "verified" | "altered" | "outdated" | "factcheck" | "unverified" | "revoked" | "not-yet-valid" | "no-match";

/** Drafted 3 December 2026. NOT yet reviewed by a native speaker (except English). */
export const BIG_WORDS: Record<Lang, Record<BigWord, string>> = {
  en: { verified: "Official", altered: "Altered", outdated: "Outdated", factcheck: "Fact-checked", unverified: "In review", revoked: "Withdrawn", "not-yet-valid": "Not yet valid", "no-match": "No match" },
  pcm: { verified: "Na official", altered: "Dem change am", outdated: "E don old", factcheck: "Dem don check am", unverified: "Dem dey check am", revoked: "Dem withdraw am", "not-yet-valid": "E never start", "no-match": "We no see am" },
  ha: { verified: "Na hukuma", altered: "An canza", outdated: "Ya tsufa", factcheck: "An tantance", unverified: "Ana dubawa", revoked: "An janye", "not-yet-valid": "Bai fara ba", "no-match": "Ba a samu ba" },
  yo: { verified: "Osise", altered: "Wọ́n yí i padà", outdated: "Ó ti pẹ́", factcheck: "A ti yẹ̀ ẹ́ wò", unverified: "À ń yẹ̀ ẹ́ wò", revoked: "Wọ́n fà á sẹ́yìn", "not-yet-valid": "Kò tíì bẹ̀rẹ̀", "no-match": "A kò rí i" },
  ig: { verified: "Nke gọọmentị", altered: "A gbanwere ya", outdated: "Oge ya agafeela", factcheck: "E nyochara ya", unverified: "A na-enyocha ya", revoked: "E wepụrụ ya", "not-yet-valid": "Ọ malitebeghị", "no-match": "Ahụghị ya" },
};

/** Languages whose strings a native speaker has approved. Add one only with a named reviewer in docs/language-review.md. */
export const REVIEWED_LANGS: readonly Lang[] = ["en"];
