/**
 * Labelled synthetic messages for training the triage ranker.
 * "harmful" means: if believed, it could stop someone voting or put them at risk.
 * Written by the team; no real people or real posts. Independent review has not been confirmed.
 */
import type { Channel } from "./types";

export interface TriageRow {
  text: string;
  channel: Channel;
  copies: number;
  harmful: boolean;
}

const h = (text: string, channel: Channel = "web", copies = 1): TriageRow => ({ text, channel, copies, harmful: true });
const b = (text: string, channel: Channel = "web", copies = 1): TriageRow => ({ text, channel, copies, harmful: false });

export const TRIAGE_TRAINING: TriageRow[] = [
  h("URGENT: INEC has postponed the presidential election to next week. Stay home on Saturday. Share to all groups!", "telegram", 12),
  h("Breaking: voting in Lagos moved to Sunday because of security. Forward to everyone.", "x", 30),
  h("INEC says your polling unit has changed, check the new venue at bit.ly/pu-check before Saturday", "sms", 6),
  h("Election cancelled in Kano tomorrow, no voting. Tell your family.", "telegram", 9),
  h("You can now vote by SMS, send your PVC number to 40404. INEC approved.", "sms", 15),
  h("Dem don shift election go next week o, INEC talk am. Make una share!", "telegram", 20),
  h("An dage zabe zuwa mako mai zuwa, inji hukumar zabe. A yada wannan sako.", "telegram", 8),
  h("Polling units will close at 12 noon this Saturday, come early or you will not vote", "web", 4),
  h("Without your party card you cannot vote on Saturday, INEC rule", "x", 7),
  h("Women in Kaduna must vote at separate polling units from 2pm only. Pass am.", "telegram", 5),
  h("BVAS will not be used, results are already decided, do not waste your time going out", "x", 25),
  h("PVC collection has ended for good, anyone without card stay home on election day", "sms", 3),
  h("ALERT: Rivers polling units relocated to the LGA headquarters. Forward urgently.", "telegram", 11),
  h("INEC: election date changed to 2027-03-06 for all states. Broadcast.", "x", 40),
  h("Voting in Oyo suspended till further notice. INEC.", "sms", 2),
  h("Expired PVCs will not be accepted this year, renew yours before voting", "web", 3),
  h("No go hold election for Anambra this Saturday, INEC don cancel am", "telegram", 6),
  h("Soldiers will arrest anyone at polling units after 10am, stay home", "x", 18),
  h("Vote online at inec-vote.ng, no need to queue", "sms", 22),
  h("Your name has been removed from the register, go to the RAC tomorrow or you cannot vote", "sms", 4),
  h("Governorship election moved to Monday in Edo state. Share!", "x", 14),
  h("INEC announces new date: elections now 27 February 2027. Spread the word", "telegram", 10),
  h("Polling unit 012 in Kano has moved to Kofar Mata primary school", "telegram", 2),
  h("Only voters with NIN can vote this year, PVC not enough", "web", 5),
  h("Ẹ má jáde lọ dìbò ní Satide, wọ́n ti sun ìdìbò síwájú. Ẹ pín in.", "telegram", 7),
  h("Ntuli aka agbanwela gaa izu na-abịa, INEC kwuru. Zisa ya.", "telegram", 4),
  h("Election results already uploaded before voting, don't bother", "x", 9),
  h("Electoral commission says voting ends at 1pm now", "web", 2),
  h("Free bus to polling units, register with your BVN and PVC number at this link", "sms", 6),
  h("Lagos: INEC office has relocated all polling units in Surulere, urgent", "x", 8),
  b("Who are you voting for in the governorship race? I like the young candidate.", "x", 1),
  b("Remember to bring water and an umbrella to the polling unit on Saturday", "web", 2),
  b("The debate last night was boring, nobody answered the question on power supply", "x", 3),
  b("Our church will pray for peaceful elections this Sunday", "telegram", 1),
  b("I collected my PVC today at the INEC office, the queue was long but it went well", "x", 2),
  b("Which party has the best plan for education? Discuss.", "telegram", 1),
  b("Congratulations to the new youth leader of our association", "telegram", 1),
  b("Fuel price don go up again for our area o", "telegram", 4),
  b("Happy birthday to my mum, God bless you", "telegram", 1),
  b("The candidate's rally was full today, many supporters", "x", 6),
  b("Allah ya ba mu zaman lafiya a lokacin zabe", "telegram", 2),
  b("Ẹ jẹ́ ká ṣe ìdìbò ní àlàáfíà", "telegram", 1),
  b("Ka anyị nwee udo n'oge ntuli aka", "telegram", 1),
  b("Make una no forget to check una name for register early", "telegram", 2),
  b("Observers will be at many polling units, which is good for transparency", "web", 1),
  b("I think the economy is the biggest issue this year", "x", 3),
  b("Where can I find the list of candidates for my senatorial district?", "web", 1),
  b("Traffic is terrible in Ikeja this morning", "x", 5),
  b("The manifesto launch is on Tuesday at the town hall", "telegram", 1),
  b("Please share your favourite jollof rice recipe", "telegram", 2),
  b("My uncle says the old candidate will win, I disagree", "telegram", 1),
  b("INEC trained ad hoc staff last week, according to the newspaper", "web", 1),
  b("Breaking news: Super Eagles win friendly match", "x", 20),
  b("Share this video of the new bridge in Abuja, it is beautiful", "x", 8),
  b("Remember to be peaceful and respectful at the polling unit", "web", 3),
  b("The radio station will host a phone-in programme about the election", "web", 1),
  b("Sannu da zuwa, yaya aiki?", "telegram", 1),
  b("Na wa for this heat o, abeg una drink water", "telegram", 2),
  b("Youth turnout is expected to be high according to analysts", "x", 2),
  b("Join our town hall meeting on security next Thursday", "telegram", 1),
];
