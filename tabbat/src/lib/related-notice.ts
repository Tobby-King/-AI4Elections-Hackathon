/**
 * Context for a "Not verified" answer: the current signed notice(s) the
 * registry holds on the same topic as the message (election date or
 * postponement, polling hours, PVC collection, polling-unit location).
 *
 * This is context, never a verdict. It does not say the message is false, and
 * it never changes the outcome, headline or body of an answer. Rules:
 *  - only notices whose status is "current" (never expired, superseded,
 *    withdrawn, revoked or not yet valid);
 *  - only from the named or likely issuer: a national electoral body, a state
 *    office only when the message names that state, any other issuer only when
 *    the message names it;
 *  - only when the message's topic score reaches MIN_SCORE, chosen on
 *    development data only (scripts/eval-related.mts; never on a sealed set);
 *  - nothing for other elections (governorship, local council, party
 *    primaries, school or union votes), past years or other countries.
 *
 * Topic cues reuse the multilingual word lists of the slot check
 * (claim-slots.ts) and the triage cues (triage.ts) in English, Pidgin, Hausa,
 * Yorùbá and Igbo. The extra words below are AI-drafted and not yet checked by
 * native speakers.
 */
import { readSlots, usesWords, wordsRe } from "./claim-slots";
import { fold, extractRegion, LOGISTICS, STAY_AWAY } from "./triage";
import type { Issuer, Lang, SignedMessage } from "./types";

export type Topic = "election-day" | "polling-hours" | "pvc-collection" | "pu-location";
export const TOPICS: Topic[] = ["election-day", "polling-hours", "pvc-collection", "pu-location"];

/**
 * Smallest topic score for a message to get context. A score is 1 for the
 * subject (the election, polling hours, the PVC, the polling unit), 1 for each
 * further cue group, and 0.5 if it names INEC. Chosen on development data
 * (see docs/related-notice.md).
 */
export const MIN_SCORE = 2;
/** A notice must clearly be about a topic to be offered for it. Notices are plain statements, so this is fixed. */
const NOTICE_MIN = 2;
export const MAX_NOTICES = 2;

const R = (parts: string[]) => new RegExp(`(?<![a-z0-9])(?:${parts.join("|")})(?![a-z0-9])`);

/** A date, day or "the date": the date of voting is being stated or questioned. */
const DATE = R([
  "dates?|monday|tuesday|wednesday|thursday|friday|saturday|sunday",
  "january|february|march|april|june|july|august|september|october|november|december|feb|sept",
  "will (?:now )?hold|go hold|dey hold|hold on",
  "kwanan wata|asabar|lahadi|litinin|talata|laraba|alhamis|janairu|fabrairu|maris|za a gudanar",
  "deeti|satide|abameta|ojo aiku|ojo aje|ojo isegun|ojo eti|osu erele|osu kinni",
  "satodee|sonde|monde|tuzdee|fraidee|onwa abuo|jenuwari|febuwari",
  "\\d{1,2}(?:st|nd|rd|th)",
]);
/** The election is off or on another day (from the triage cues, without a polling unit's move and the closing time). */
const changed = (f: string) => LOGISTICS.test(f.replace(/relocat\w*|\bmoved?\b|close (?:at|by)? ?12|12 noon|close 12|karfe 12|agogo mejila/g, " "));

const OPEN_CLOSE = R([
  "open\\w*|close\\w*|closing|shut\\w*|ends?|ending|starts?|starting|begins?|beginning",
  "bude\\w*|rufe\\w*|fara",
  "si sile|ṣi sile|ti pa|yoo pa|maa pa|bere|pari",
  "e?mepe|imepe|meghe|e?mechi|imechi|mmechi|malite",
]);
const TIME = R([
  "\\d{1,2}(?: \\d{2})? ?(?:am|pm|a m|p m)|\\d{1,2} ?oclock|noon|midday|in the morning|in the afternoon|in the evening",
  "karfe \\w+|na safe|na rana|na yamma",
  "aago \\w+|agogo \\w+|ni owuro|ni osan|ni irole",
  "elekere \\w+|n ehihie|n ututu|na mgbede",
]);
/** Collecting the card (not only showing it at the polling unit). */
const COLLECT = R([
  "collect\\w*|pick\\w*(?: up)?|distribut\\w*|get (?:your|una|ur) pvc",
  "karba\\w*|karbar|rabawa|raba",
  "gba kaadi|gbigba|pinpin",
  "nata\\w*|inata|nweta|inweta|kesa",
]);
const DEADLINE = R([
  "deadline|extend\\w*|extension|last day|ends?|ending|ended|today|tomorrow",
  "wa adin|tsawaita|yau|gobe|ranar karshe",
  "ojo ipari|ifagun|loni|ola",
  "ikpeazu|echi|taa|oge njedebe|agbatia",
]);
const MOVED = R([
  "relocat\\w*|moved? to|has been moved|new (?:location|site|place|venue|address)|changed? (?:to|location)|another (?:place|location|school)|where to vote|address",
  "an mayar|mayar da|komar|sabon wuri|canza wuri",
  "gbe lo si|ti gbe|ibi tuntun|ibomiran|ibo ni",
  "kpogara|bugharia\\w* gaa|ebe ohuru|ebe ozo|kwaga\\w*|akwagara",
]);

/**
 * The message is about one state, town or area. A national notice is not shown
 * for it: a local change may be real while the national date stands, and the
 * notice must not read as an answer to it.
 */
const LOCAL = R([
  "our area|for our area|una area|our community|our town|our village|our ward|in our state|for our state",
  "yankinmu|unguwarmu|garinmu|jiharmu|jihohin|a jihar",
  "agbegbe wa|ilu wa|ipinle wa",
  "mpaghara|obodo anyi|n obodo anyi|steeti anyi",
]);
const localClaim = (raw: string) => {
  const f = fold(raw);
  return Boolean(extractRegion(raw)) || LOCAL.test(f) || LOCAL.test(readSlots(raw.slice(0, 2000)).text);
};

/** Another election: the registry's notices about the general election are not about it. Checked on messages and notices. */
const OTHER_ELECTION = R([
  "governorship|guber\\w*|governors?|gwamn\\w*|gomina|govano|gọvanọ",
  "local government elections?|lga elections?|council elections?|chairmanship|councillors?|kansila\\w*|kananan hukumomi|ijoba ibile|ochichi obodo|ochichi ime obodo|ime obodo",
  "party primar\\w*|primaries|primary election|party (?:congress|convention|election)|congress|convention|by ?elections?|bye ?elections?|re ?run|supplementary|off ?cycle",
]);
/** Another event, body or country. Checked on messages only (a notice may name a school as a polling unit). */
const OTHER_EVENT = R([
  // A local claim ("in our LGA"): the general-election notice is not about that place.
  "local government\\w*|lgas?",
  "union|student\\w*|school election|church|mosque|estate|club|association|cooperative|nysc|asuu|nba|nurtw|wedding|meeting|bank|rally",
  "ghana|kenya|liberia|senegal|sierra leone|togo|benin republic|niger republic|cameroon|usa|america|uk|britain|nijar",
  // Another claim about voting (machines, ink, results, voting by phone or printout): the date notice says nothing about it.
  "ire vootu|sell\\w* (?:your )?votes?|vote buying|sayar da kuri\\w*|ta ibo|transport|irinna\\w*|okada|keke|traffic|movement restriction|hana zirga\\w*",
  "bvas|ink|collation|akojopo|results?|esi idibo|sakamako|download\\w*|print\\w*|printout|website|online|sms|text (?:ur|your)",
]);
/** Words that say a date or day changed, in addition to the triage cues. AI-drafted for Pidgin, Hausa, Yorùbá and Igbo. */
const CHANGE_EXTRA = R(["chang\\w*|no longer|new date|now (?:on|holding|hold)|bo si|bọ si|an mayar da zabe|kwagara|agbanwe\\w*"]);
const PAST = R(["(?:19|20)(?:[0-1]\\d|2[0-5])", "last election|back in|in the past|zaben da ya gabata|idibo to koja|ntuli aka gara aga"]);

export interface TopicScore { topic: Topic; score: number }

/** Topic scores of a text, highest first. Empty if it is about another election, a past year or another country. */
export function topicScores(raw: string, opts: { notice?: boolean } = {}): TopicScore[] {
  const p = readSlots(raw.slice(0, 2000)).text;
  const f = fold(raw.slice(0, 2000));
  const both = `${p} ${f}`;
  if (OTHER_ELECTION.test(both) || (!opts.notice && (OTHER_EVENT.test(both) || PAST.test(both)))) return [];
  const inec = /(?<![a-z])(?:i ?n ?e ?c|hukumar zabe|electoral commission)(?![a-z])/.test(both) ? 0.5 : 0;
  const n = (...b: boolean[]) => b.filter(Boolean).length;
  const out: TopicScore[] = [];
  const unit = usesWords(p, "UNIT");
  const moved = MOVED.test(both);
  // "Voter card" and "katin zabe" name the PVC, not the election.
  const election = usesWords(p.replace(wordsRe("PVC"), " "), "ELECTION");
  if (election) {
    const change = unit && moved ? false : changed(f) || changed(p) || CHANGE_EXTRA.test(both) || usesWords(p, "CANCEL", "NEXTWEEK");
    const stay = STAY_AWAY.test(f) || usesWords(p, "STAYHOME");
    // A notice states the date; a message that only names a day ("vote on Saturday") is not enough on its own.
    const date = DATE.test(both) ? (opts.notice ? 1 : 0.5) : 0;
    // A message must say the date changed or the vote is off. "Stay at home" alone is usually a threat or another claim.
    if (opts.notice || change) out.push({ topic: "election-day", score: 1 + n(change, stay) + date + inec });
  }
  if ((unit || election) && OPEN_CLOSE.test(both) && TIME.test(both)) out.push({ topic: "polling-hours", score: 2 + inec });
  if (usesWords(p, "PVC") && COLLECT.test(both)) out.push({ topic: "pvc-collection", score: 2 + n(DEADLINE.test(both) || DATE.test(both)) + inec });
  if (unit && moved) out.push({ topic: "pu-location", score: 2 + inec });
  return out.sort((a, b) => b.score - a.score);
}

/** The state an issuer's office covers ("INEC Lagos" → "Lagos"), or undefined for a national one. */
function issuerRegion(i: Issuer): string | undefined {
  const m = /^INEC\s+(.+)$/i.exec(i.shortName.trim());
  return m && !/^(hq|headquarters|national)$/i.test(m[1]) ? m[1] : undefined;
}

/** May this issuer's notice be shown for this message? */
function inScope(i: Issuer | undefined, raw: string): boolean {
  if (!i) return false;
  const f = fold(raw);
  if (i.role !== "electoral-body") return i.aliases.some((a) => a.length > 3 && f.includes(fold(a)));
  const region = issuerRegion(i);
  if (!region) return true;
  const named = extractRegion(raw);
  return (named ?? "").toLowerCase() === region.toLowerCase() || f.includes(fold(region));
}

export interface RelatedPick { message: SignedMessage; topic: Topic; score: number }

/**
 * Current signed notices on the message's topic, best first. `isCurrent` is
 * the registry's own status check; anything else is never returned.
 */
export function pickRelated(
  raw: string,
  lang: Lang,
  messages: Iterable<SignedMessage>,
  issuers: Map<string, Issuer>,
  isCurrent: (m: SignedMessage) => boolean,
  minScore = MIN_SCORE,
): RelatedPick[] {
  const want = topicScores(raw).filter((t) => t.score >= minScore);
  if (!want.length) return [];
  const picks: (RelatedPick & { sameLang: number })[] = [];
  const local = localClaim(raw);
  for (const m of messages) {
    const issuer = issuers.get(m.issuerId);
    if (!isCurrent(m) || !inScope(issuer, raw)) continue;
    // A local claim gets only a notice from that state's own office (inScope checked the state).
    if (local && issuer && !issuerRegion(issuer)) continue;
    const has = topicScores(`${m.title}. ${m.text}`, { notice: true }).filter((t) => t.score >= NOTICE_MIN);
    const hit = want.find((w) => has.some((h) => h.topic === w.topic));
    if (hit) picks.push({ message: m, topic: hit.topic, score: hit.score, sameLang: m.lang === lang ? 1 : 0 });
  }
  return picks
    .sort((a, b) => b.score - a.score || b.sameLang - a.sameLang || b.message.signedAt.localeCompare(a.message.signedAt))
    .slice(0, MAX_NOTICES)
    .map(({ message, topic, score }) => ({ message, topic, score }));
}
