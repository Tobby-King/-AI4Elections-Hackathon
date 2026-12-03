/**
 * Monitoring safety rules.
 *
 * 1. Live search is OFF unless MONITOR_LIVE_SEARCH=true. While it is off no
 *    collector, image copy or alert may contact another server.
 * 2. Topics must be about how voting works, never about a campaign, party or
 *    candidate. A word list cannot recognise every person's name, so every
 *    topic must also contain a voting-process word, and posts are kept only
 *    when they mention one.
 */
export const liveSearchOn = () => process.env.MONITOR_LIVE_SEARCH === "true";
export const LIVE_OFF = "Live search is off. Monitoring shows sample data only.";

/** Call before any outside request made by Monitoring. */
export function assertLive(): void {
  if (!liveSearchOn()) throw new Error(LIVE_OFF);
}

const PARTISAN =
  /\b(campaigns?|campaigning|candidates?|aspirants?|flag ?bearers?|running mates?|manifestos?|rall(y|ies)|opponents?|supporters?|vote (for|against)|(support|endorse|defeat|elect|re-?elect) \w+|apc|pdp|apga|nnpp|adc|sdp|labou?r party|political part(y|ies))\b/i;
export const isPartisan = (s: string) => PARTISAN.test(s);

/** Words about when, where or how to vote, in the five languages. */
const PROCESS =
  /\b(poll|polls|polling|vot(e|es|er|ers|ing)|elections?|ballots?|pvcs?|bvas|nin|inec|collation|accreditation|register|registration|postpon\w*|queue|zabe|zaben|kuri'?a|katin|idibo|ntuli aka|kaadi idibo)\b/i;
export const isVotingProcess = (s: string) => PROCESS.test(s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ɓ/g, "b").replace(/ɗ/g, "d").replace(/ƙ/g, "k"));

export const PARTISAN_REFUSAL = "Tabbat is nonpartisan. Use an election topic such as polling places, voting dates or voter cards, not a campaign, party or candidate.";
