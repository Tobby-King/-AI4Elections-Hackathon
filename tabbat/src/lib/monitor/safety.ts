/**
 * Monitoring safety rules.
 *
 * 1. Live search is OFF unless MONITOR_LIVE_SEARCH=true. While it is off no
 *    collector, image copy or alert may contact another server.
 * 2. Topics must be about how voting works, never about a campaign, party or
 *    candidate. A word list cannot recognise every person's name, so each
 *    search term must also contain a voting-process word, and posts are kept
 *    only when they mention one.
 */
export const liveSearchOn = () => process.env.MONITOR_LIVE_SEARCH === "true";
export const LIVE_OFF = "Live search is off. Monitoring shows sample data only.";

/** Call before any outside request made by Monitoring. */
export function assertLive(): void {
  if (!liveSearchOn()) throw new Error(LIVE_OFF);
}

const PARTISAN =
  /\b(campaigns?|campaigning|candidates?|aspirants?|flag ?bearers?|running mates?|manifestos?|rall(y|ies)|opponents?|supporters?|vote (for|against)|(support|endorse|defeat|elect|re-?elect) \w+|apc|pdp|apga|nnpp|adc|sdp|labou?r party|political part(y|ies))\b/i;
/** Party short names and the names the Ask Tabbat gate already refuses. It cannot know every person's name. */
const NAMES =
  /\b(aac|adp|lp|nrm|prp|ypp|zlp|accord party|action alliance|peoples democratic party|all progressives congress|tinubu|atiku|obi|kwankwaso|buhari|jonathan)\b/i;

/** Splits hashtags (#VoteForAda), joins dotted letters (A.P.C) and drops accents and hidden characters. */
const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/([\p{Ll}\d])(?=\p{Lu})|(\p{Lu})(?=\p{Lu}\p{Ll})/gu, "$& ")
    .replace(/\b(?:\p{L}[. ]+){2,}\p{L}\b/gu, (m) => m.replace(/[. ]/g, ""))
    .replace(/[^\p{L}\d]+/gu, " ");
export const isPartisan = (s: string) => [s, plain(s)].some((x) => PARTISAN.test(x) || NAMES.test(x));

/** Words about when, where or how to vote, in the five languages. */
const PROCESS =
  /\b(poll|polls|polling|vot(e|es|er|ers|ing)|elections?|ballots?|pvcs?|bvas|nin|inec|collation|accreditation|register|registration|postpon\w*|queue|zabe|zaben|kuri'?a|katin|idibo|ntuli aka|kaadi idibo)\b/i;
export const isVotingProcess = (s: string) => PROCESS.test(s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ɓ/g, "b").replace(/ɗ/g, "d").replace(/ƙ/g, "k"));

/** A search term must itself be about voting, so a person's name cannot sit beside a voting word. */
export const isVotingTerm = (s: string) => isVotingProcess(s) || isVotingProcess(plain(s));

export const PARTISAN_REFUSAL = "Tabbat is nonpartisan. Use an election topic such as polling places, voting dates or voter cards, not a campaign, party or candidate.";
