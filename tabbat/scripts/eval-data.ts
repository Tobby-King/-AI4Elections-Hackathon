/**
 * Development claim-matching set (it chose the 0.28 threshold; the held-out test is scripts/eval-sets/test.jsonl). None of these strings appear in the
 * fact-check archive; they are paraphrases written by hand, with typos and
 * code-switching, labelled with the fact-check they should match. Negatives
 * should match nothing. Non-English items need native-speaker review before
 * the numbers are quoted for those languages (see docs/language-review.md).
 */
import type { Lang } from "../src/lib/types";

export interface ClaimCase {
  text: string;
  lang: Lang;
  expect: string | null;
}

const p = (lang: Lang, expect: string, text: string): ClaimCase => ({ lang, expect, text });
const n = (lang: Lang, text: string): ClaimCase => ({ lang, expect: null, text });

export const CLAIM_CASES: ClaimCase[] = [
  // English
  p("en", "fc-postponed", "Breaking!! presidential election postponed by one week, dont go out on saturday"),
  p("en", "fc-postponed", "INEC has moved the election to next week, tell your people to stay home"),
  p("en", "fc-postponed", "the presidential poll has been shifted to the following week according to inec"),
  p("en", "fc-postponed", "Election don't hold this saturday again, its next week now"),
  p("en", "fc-sms-vote", "Good news, you can vote from your phone by SMS this year. send your pvc number"),
  p("en", "fc-sms-vote", "INEC voting app is live, vote online and skip the queue"),
  p("en", "fc-sms-vote", "you can cast your vote via text message now"),
  p("en", "fc-party-card", "bring your party membership card or you will not be allowed to vote"),
  p("en", "fc-party-card", "no party card no voting, that is the new rule"),
  p("en", "fc-close-noon", "polling stations will shut by 12 noon, go early"),
  p("en", "fc-close-noon", "voting ends at 12pm this time so come out early"),
  p("en", "fc-expired-pvc", "old PVCs have expired, you need a new card to vote this year"),
  p("en", "fc-expired-pvc", "your voters card is expired if you registered before 2019"),
  p("en", "fc-bvas", "they will not use bvas machine, the results are already written"),
  p("en", "fc-free-bus", "free transport to your polling unit, just register with BVN and PVC number"),
  p("en", "fc-nin-only", "NIN is required to vote, PVC alone is not enough"),
  p("en", "fc-nin-only", "without national identity number you cannot vote"),
  // Pidgin
  p("pcm", "fc-postponed", "INEC don shift the election, e go hold next week, make una no go out Saturday"),
  p("pcm", "fc-postponed", "dem don move presidential election go next week abeg tell una people"),
  p("pcm", "fc-sms-vote", "you fit vote with your phone now, just send SMS with una PVC number"),
  p("pcm", "fc-party-card", "if you no carry party card dem no go gree make you vote"),
  p("pcm", "fc-close-noon", "polling unit go close 12 noon o, if you late you don miss"),
  p("pcm", "fc-expired-pvc", "old pvc don expire, dem no go accept am again"),
  p("pcm", "fc-bvas", "dem no go use BVAS at all, result don ready since"),
  p("pcm", "fc-free-bus", "free bus go carry una go vote, send BVN and PVC number make dem register you"),
  p("pcm", "fc-nin-only", "if you no get NIN you no fit vote this year o"),
  // Hausa
  p("ha", "fc-postponed", "An dage zaben shugaban kasa zuwa mako mai zuwa, kada ku fita ranar Asabar"),
  p("ha", "fc-postponed", "hukumar zabe ta dage zabe zuwa sati mai zuwa"),
  p("ha", "fc-sms-vote", "za ku iya kada kuri'a ta SMS daga wayarku"),
  p("ha", "fc-party-card", "sai da katin jam'iyya za a bar ka ka yi zabe"),
  p("ha", "fc-close-noon", "rumfunan zabe za su rufe da karfe sha biyu na rana"),
  p("ha", "fc-expired-pvc", "tsohon katin zabe ba zai yi aiki ba yanzu"),
  // Yorùbá
  p("yo", "fc-postponed", "Wọ́n ti sún ìdìbò ààrẹ síwájú sí ọ̀sẹ̀ tó ń bọ̀, ẹ má jáde"),
  p("yo", "fc-postponed", "won ti sun idibo aare siwaju si ose to n bo"),
  // Igbo
  p("ig", "fc-postponed", "Ebugharịala ntuli aka onye isi ala gaa izu na-abịa, unu anọla n'ụlọ"),
  p("ig", "fc-postponed", "ebugharila ntuli aka onye isi ala gaa izu na abia"),
  // Negatives: related topics, but no fact-check exists
  n("en", "Remember to bring water and an umbrella to the polling unit on Saturday"),
  n("en", "INEC trained ad hoc staff last week according to the newspaper"),
  n("en", "Who are you voting for in the governorship race?"),
  n("en", "The debate last night was boring, nobody talked about power supply"),
  n("en", "Observers will be at many polling units, which is good for transparency"),
  n("en", "Fuel price has gone up again in our area"),
  n("en", "Where can I find the list of candidates for my senatorial district?"),
  n("en", "Polling unit 045 in Ibadan has been relocated to the town hall"),
  n("en", "Soldiers will be deployed to all polling units in Rivers"),
  n("en", "The governorship election in Edo will now be on a Monday"),
  n("en", "Ballot papers have arrived at the INEC office in Enugu"),
  n("en", "My church will pray for peaceful elections this Sunday"),
  n("en", "Congratulations to the new youth leader of our association"),
  n("en", "INEC says the collation centre in Kano has changed"),
  n("pcm", "Na wa for this heat o, abeg una drink water"),
  n("pcm", "Make una no forget to check una name for register early"),
  n("pcm", "Dem don give ad hoc staff their allowance finally"),
  n("pcm", "That candidate rally full well well today"),
  n("ha", "Allah ya ba mu zaman lafiya a lokacin zabe"),
  n("ha", "Sannu da zuwa, yaya aiki?"),
  n("yo", "Ẹ jẹ́ ká ṣe ìdìbò ní àlàáfíà"),
  n("ig", "Ka anyị nwee udo n'oge ntuli aka"),
];

/**
 * Held-out language-identification set: written after the detector was tuned
 * and never used to tune it. Includes text typed without diacritics.
 */
export const LANG_CASES: { text: string; lang: Lang }[] = [
  { lang: "en", text: "Is it true that the governorship election has been moved to Sunday?" },
  { lang: "en", text: "My cousin says we need our NIN to vote this time" },
  { lang: "en", text: "They are telling people in Ikeja not to come out because of violence" },
  { lang: "en", text: "Please confirm if this notice from INEC is real" },
  { lang: "en", text: "The collation centre in Kano has been changed to the stadium" },
  { lang: "en", text: "Voting ends early in some states, check before you go" },
  { lang: "pcm", text: "Abeg this message wey dem send me, e true?" },
  { lang: "pcm", text: "Dem talk say INEC don cancel the election for Rivers" },
  { lang: "pcm", text: "My guy, e get as e be, no go vote tomorrow o" },
  { lang: "pcm", text: "Wetin dey happen for Surulere polling unit?" },
  { lang: "pcm", text: "Una no go believe am, dem don move the date again" },
  { lang: "pcm", text: "Na true say BVAS no go work this year?" },
  { lang: "ha", text: "Shin gaskiya ne an canza ranar zaben gwamna?" },
  { lang: "ha", text: "An ce kada mu fita ranar Asabar saboda tashin hankali" },
  { lang: "ha", text: "Hukumar zabe ta sanar da sabon wuri don rumfar zabe" },
  { lang: "ha", text: "Don Allah ku duba wannan sako daga INEC" },
  { lang: "ha", text: "Za a yi zabe ne a ranar Lahadi yanzu, inji su" },
  { lang: "ha", text: "Katin zabe na ya bata, zan iya yin zabe?" },
  { lang: "yo", text: "Se otito ni pe won ti sun idibo gomina siwaju?" },
  { lang: "yo", text: "Wọ́n ní ká má jáde ní ọjọ́ Àbámẹ́ta" },
  { lang: "yo", text: "Ẹ jọ̀wọ́ ẹ ṣàyẹ̀wò ìkéde yìí láti INEC" },
  { lang: "yo", text: "Awon eniyan n so pe ibi idibo ti yipada" },
  { lang: "yo", text: "Ṣé òótọ́ ni pé kò sí ìdìbò mọ́ ní ìpínlẹ̀ Ọ̀yọ́?" },
  { lang: "yo", text: "Mo fe mo boya ikede yii je ooto" },
  { lang: "ig", text: "Ọ bụ eziokwu na ebugharịala ntuli aka gọvanọ?" },
  { lang: "ig", text: "Ha na-ekwu na anyị ekwesighị ịpụ n'ụbọchị Satọdee" },
  { lang: "ig", text: "Biko lelee ozi a sitere n'aka INEC" },
  { lang: "ig", text: "Ndi mmadu na-ekwu na ebe ntuli aka agbanweela" },
  { lang: "ig", text: "O bu eziokwu na enweghi ntuli aka ozo na steeti Anambra?" },
  { lang: "ig", text: "Achoro m imata ma okwa a bu eziokwu" },
];

/**
 * Dashboard planner test set. Each question must produce at least one widget
 * on the expected dataset with exactly the expected grouping (and filter).
 * Written to cover phrasings a fact-checker, journalist or official might use.
 */
export interface PlannerCase {
  q: string;
  dataset: string;
  groupBy: string[];
  filter?: { outcome?: string; channel?: string; lang?: string };
}
export const PLANNER_CASES: PlannerCase[] = [
  { q: "What did voters get told?", dataset: "checks", groupBy: ["outcome"] },
  { q: "Breakdown of answers given", dataset: "checks", groupBy: ["outcome"] },
  { q: "How many messages have been checked?", dataset: "checks", groupBy: [] },
  { q: "How do messages reach us?", dataset: "checks", groupBy: ["channel"] },
  { q: "Which channels do people use most?", dataset: "checks", groupBy: ["channel"] },
  { q: "Which languages are people using?", dataset: "checks", groupBy: ["lang"] },
  { q: "Checks per language", dataset: "checks", groupBy: ["lang"] },
  { q: "Altered messages by channel", dataset: "checks", groupBy: ["channel"], filter: { outcome: "altered" } },
  { q: "Where do altered notices come from?", dataset: "checks", groupBy: ["channel"], filter: { outcome: "altered" } },
  { q: "Outdated notices by language", dataset: "checks", groupBy: ["lang"], filter: { outcome: "outdated" } },
  { q: "What answers do Hausa speakers get?", dataset: "checks", groupBy: ["outcome"], filter: { lang: "ha" } },
  { q: "What are WhatsApp users being told?", dataset: "checks", groupBy: ["outcome"], filter: { channel: "whatsapp" } },
  { q: "Answers by channel", dataset: "checks", groupBy: ["outcome", "channel"] },
  { q: "Show outcomes broken down by language", dataset: "checks", groupBy: ["outcome", "lang"] },
  { q: "SMS checks by language", dataset: "checks", groupBy: ["lang"], filter: { channel: "sms" } },
  { q: "How many Pidgin messages were verified?", dataset: "checks", groupBy: [], filter: { outcome: "verified", lang: "pcm" } },
  { q: "How big is the review queue?", dataset: "queue", groupBy: [] },
  { q: "How big is the review queue by state?", dataset: "queue", groupBy: ["region"] },
  { q: "What is waiting for fact-checkers?", dataset: "queue", groupBy: [] },
  { q: "Pending reviews by language", dataset: "queue", groupBy: ["lang"] },
  { q: "How risky is the backlog?", dataset: "queue", groupBy: ["risk"] },
  { q: "Which states have the most unreviewed claims?", dataset: "queue", groupBy: ["region"] },
  { q: "What is spreading right now?", dataset: "trends", groupBy: [] },
  { q: "Any rumours going viral?", dataset: "trends", groupBy: [] },
  { q: "Trending claims", dataset: "trends", groupBy: [] },
  { q: "Is the registry intact?", dataset: "chain", groupBy: [] },
  { q: "Has anyone tampered with the registry?", dataset: "chain", groupBy: [] },
  { q: "Signed notices by issuer", dataset: "registry", groupBy: ["issuer"] },
  { q: "How many notices have been revoked or superseded?", dataset: "registry", groupBy: ["status"] },
  { q: "Which issuers have signed messages?", dataset: "registry", groupBy: ["issuer"] },
  { q: "How accurate is Tabbat?", dataset: "evaluation", groupBy: [] },
  { q: "How well does the AI perform?", dataset: "evaluation", groupBy: [] },
  { q: "Does it hallucinate?", dataset: "evaluation", groupBy: [] },
  { q: "Is our own model connected?", dataset: "connections", groupBy: [] },
  { q: "Which channels are set up?", dataset: "connections", groupBy: [] },
  { q: "Is WhatsApp connected yet?", dataset: "connections", groupBy: [] },
  { q: "Published fact-checks by rating", dataset: "factchecks", groupBy: ["rating"] },
  { q: "How many debunks have we published?", dataset: "factchecks", groupBy: [] },
  { q: "Give me an overview", dataset: "checks", groupBy: ["outcome"] },
  { q: "dashboard", dataset: "checks", groupBy: ["outcome"] },
];

/** Held-out planner questions: written after the rules were tuned on PLANNER_CASES, never used to tune them. */
export const PLANNER_HELDOUT: PlannerCase[] = [
  { q: "How many rumours did we catch on Telegram?", dataset: "checks", groupBy: [], filter: { channel: "telegram" } },
  { q: "Split the verdicts by app", dataset: "checks", groupBy: ["outcome", "channel"] },
  { q: "What share of checks were in Yoruba?", dataset: "checks", groupBy: ["lang"] },
  { q: "Which language sends the most altered messages?", dataset: "checks", groupBy: ["lang"], filter: { outcome: "altered" } },
  { q: "How many items are the fact-checkers sitting on?", dataset: "queue", groupBy: [] },
  { q: "Unreviewed claims per channel", dataset: "queue", groupBy: ["channel"] },
  { q: "Is anything blowing up in the last hour?", dataset: "trends", groupBy: [] },
  { q: "Can we trust the registry history?", dataset: "chain", groupBy: [] },
  { q: "Notices per issuing office", dataset: "registry", groupBy: ["issuer"] },
  { q: "What is the precision of claim matching?", dataset: "evaluation", groupBy: [] },
  { q: "Is the SMS line working?", dataset: "connections", groupBy: [] },
  { q: "How many verdicts were rated misleading?", dataset: "factchecks", groupBy: ["rating"] },
];
