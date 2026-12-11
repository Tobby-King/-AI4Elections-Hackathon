/**
 * Synthetic seed data. Every notice, fact-check and post here is invented for
 * the hackathon demo, clearly labelled, and does not reproduce any real INEC
 * communication. Election dates are illustrative.
 */
import { SYNTHETIC_FACTCHECKS } from "./factchecks-synthetic";
import type { FactCheck, Issuer, Lang } from "./types";

export interface SeedIssuer extends Omit<Issuer, "keys" | "registeredAt"> {}

export const SEED_ISSUERS: SeedIssuer[] = [
  { id: "inec-hq", name: "INEC Headquarters (demo key)", shortName: "INEC HQ", role: "electoral-body", aliases: ["INEC", "Independent National Electoral Commission"] },
  { id: "inec-lagos", name: "INEC Lagos State Office (demo key)", shortName: "INEC Lagos", role: "electoral-body", aliases: ["INEC Lagos", "Lagos REC"] },
  { id: "inec-kano", name: "INEC Kano State Office (demo key)", shortName: "INEC Kano", role: "electoral-body", aliases: ["INEC Kano", "Kano REC"] },
  { id: "observers", name: "Civic Observers Network (synthetic)", shortName: "Civic Observers", role: "observer", aliases: ["Civic Observers"] },
  { id: "ledger", name: "Daily Ledger Newsroom (synthetic)", shortName: "Daily Ledger", role: "newsroom", aliases: ["Daily Ledger"] },
];

export interface SeedMessage {
  key: string;
  issuerId: string;
  title: string;
  text: string;
  lang: Lang;
  validFrom: string;
  validUntil: string;
  supersedesKey?: string;
  revoke?: string;
  signedAt?: string;
}

export const SEED_MESSAGES: SeedMessage[] = [
  {
    key: "election-date",
    issuerId: "inec-hq",
    title: "Date of the 2027 general elections",
    text: "INEC notice: The Presidential and National Assembly elections will hold on Saturday, 20 February 2027. Polling units open at 8:30am and close at 2:30pm. Voters must present their Permanent Voter Card (PVC). Any voter on the queue by 2:30pm will be allowed to vote.",
    lang: "en",
    validFrom: "2026-11-01T00:00:00+01:00",
    validUntil: "2027-02-21T23:59:59+01:00",
    signedAt: "2026-11-02T10:00:00+01:00",
  },
  {
    key: "pvc-lagos-old",
    issuerId: "inec-lagos",
    title: "PVC collection in Lagos",
    text: "INEC Lagos: Collection of Permanent Voter Cards continues at all 20 Local Government offices from Monday to Friday, 9am to 3pm. Collection ends on 15 December 2026.",
    lang: "en",
    validFrom: "2026-10-01T00:00:00+01:00",
    validUntil: "2026-12-15T23:59:59+01:00",
    signedAt: "2026-10-01T09:00:00+01:00",
  },
  {
    key: "pvc-lagos-new",
    issuerId: "inec-lagos",
    title: "PVC collection in Lagos extended",
    text: "INEC Lagos: Collection of Permanent Voter Cards has been extended. Cards can be collected at all 20 Local Government offices and designated wards from Monday to Saturday, 9am to 5pm, until 12 January 2027.",
    lang: "en",
    validFrom: "2026-11-05T00:00:00+01:00",
    validUntil: "2027-01-12T23:59:59+01:00",
    supersedesKey: "pvc-lagos-old",
    signedAt: "2026-11-05T12:00:00+01:00",
  },
  {
    key: "pu-kano",
    issuerId: "inec-kano",
    title: "Relocation of a polling unit in Kano Municipal",
    text: "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Kofar Kudu Model Primary School, 300 metres away, because of renovation work. Voters registered at PU 012 should vote at the new location on election day.",
    lang: "en",
    validFrom: "2026-11-03T00:00:00+01:00",
    validUntil: "2027-02-21T23:59:59+01:00",
    signedAt: "2026-11-03T15:00:00+01:00",
  },
  {
    key: "offcycle-postponed",
    issuerId: "inec-hq",
    title: "Postponement of the 2025 off-cycle governorship election (archival)",
    text: "INEC notice: The off-cycle governorship election earlier scheduled for Saturday, 8 November 2025 has been postponed to Saturday, 15 November 2025 because of logistics challenges. Voters should go to their usual polling units on the new date.",
    lang: "en",
    validFrom: "2025-11-06T00:00:00+01:00",
    validUntil: "2025-11-16T23:59:59+01:00",
    signedAt: "2025-11-06T18:00:00+01:00",
  },
  {
    key: "hausa-notice",
    issuerId: "inec-kano",
    title: "Sanarwa: ranar zaɓe (Hausa)",
    text: "Sanarwar INEC: Za a gudanar da zaɓen Shugaban Ƙasa da na Majalisar Tarayya a ranar Asabar, 20 ga Fabrairu 2027. Rumfunan zaɓe za su buɗe da ƙarfe 8:30 na safe. Ku zo da katin zaɓenku (PVC).",
    lang: "ha",
    validFrom: "2026-11-02T00:00:00+01:00",
    validUntil: "2027-02-21T23:59:59+01:00",
    signedAt: "2026-11-02T11:00:00+01:00",
  },
  {
    key: "observer-hotline",
    issuerId: "observers",
    title: "Observer hotline for incident reports",
    text: "Civic Observers Network: To report an incident at a polling unit on election day, call our free hotline 0800 000 0000 or send an SMS with the word INCIDENT and your polling unit code. We never ask for your PVC number or BVN.",
    lang: "en",
    validFrom: "2026-11-01T00:00:00+01:00",
    validUntil: "2027-03-31T23:59:59+01:00",
    signedAt: "2026-11-04T08:00:00+01:00",
  },
  {
    key: "withdrawn",
    issuerId: "ledger",
    title: "Debate venue (withdrawn)",
    text: "Daily Ledger: The governorship candidates' debate will take place at the City Hall on 10 November 2026 at 6pm.",
    lang: "en",
    validFrom: "2026-11-01T00:00:00+01:00",
    validUntil: "2026-11-30T23:59:59+01:00",
    revoke: "Published with the wrong venue. The debate has not been confirmed.",
    signedAt: "2026-11-01T09:00:00+01:00",
  },
];

const fc = (f: Omit<FactCheck, "reviewerId" | "origin">): FactCheck => ({ ...f, reviewerId: "seed:editorial-desk", origin: "seed" });

/** The first 8 invented fact-checks (3 December 2026, summaries reviewed 10 December). */
export const FIRST_SEED_FACTCHECKS: FactCheck[] = [
  fc({
    id: "fc-postponed",
    claim: "INEC has postponed the 2027 presidential election to next week.",
    variants: [
      { lang: "en", text: "The presidential election has been moved to next week, stay at home on Saturday" },
      { lang: "en", text: "Voting has been shifted by one week, INEC announced" },
      { lang: "pcm", text: "Dem don shift presidential election go next week, no comot house this Saturday" },
      { lang: "pcm", text: "INEC don move election go next week o" },
      { lang: "ha", text: "An dage zaɓen shugaban ƙasa zuwa mako mai zuwa" },
      { lang: "yo", text: "Wọ́n ti sún ìdìbò ààrẹ síwájú sí ọ̀sẹ̀ tó ń bọ̀" },
      { lang: "ig", text: "Ebugharịala ntuli aka onye isi ala gaa izu na-abịa" },
    ],
    rating: "false",
    summary: {
      en: "INEC has not changed the date. The signed INEC notice on the Tabbat registry still says Saturday, 20 February 2027.",
      pcm: "INEC never change the date. The signed INEC notice for Tabbat registry still talk Saturday, 20 February 2027.",
      ha: "INEC ba ta canza ranar ba. Sanarwar INEC da aka sanya wa hannu a rajistar Tabbat har yanzu tana cewa Asabar, 20 ga Fabrairu 2027.",
      yo: "INEC kò yí ọjọ́ náà padà. Ìkéde INEC tí wọ́n fọwọ́ sí nínú ìforúkọsílẹ̀ Tabbat ṣì sọ pé Sátidé, 20 Oṣù Èrèlè 2027.",
      ig: "INEC agbanweghị ụbọchị ahụ. Ọkwa INEC e binyere aka na ndekọ Tabbat ka na-ekwu Satọdee, 20 Febụwarị 2027.",
    },
    source: { name: "Daily Ledger Fact Desk (synthetic)" },
    publishedAt: "2026-11-06T09:00:00+01:00",
  }),
  fc({
    id: "fc-sms-vote",
    claim: "Voters can vote by sending an SMS or through an online voting app.",
    variants: [
      { lang: "en", text: "You can now vote by SMS, send your PVC number to a short code" },
      { lang: "en", text: "Vote online with the new INEC voting app, no need to queue" },
      { lang: "pcm", text: "Una fit vote with SMS now, just send una PVC number" },
      { lang: "ha", text: "Za ku iya kaɗa ƙuri'a ta hanyar SMS ko manhaja ta yanar gizo" },
    ],
    rating: "false",
    summary: {
      en: "There is no SMS or online voting in Nigeria. Voting happens in person at your polling unit with your PVC. Never send your PVC number to anyone.",
      pcm: "No SMS or online voting dey Nigeria. You go vote by yourself for your polling unit with your PVC. No send your PVC number give anybody.",
      ha: "Babu zaɓe ta SMS ko ta yanar gizo a Najeriya. Ana zaɓe ne da kai a rumfar zaɓe tare da katin zaɓe. Kada ku aika lambar PVC ga kowa.",
      yo: "Kò sí ìdìbò SMS tàbí ti orí ayélujára ní Nàìjíríà. Ẹ máa ń dìbò fúnra yín ní ibùdó ìdìbò yín pẹ̀lú PVC yín. Ẹ má ṣe fi nọ́ńbà PVC yín ránṣẹ́ sí ẹnikẹ́ni.",
      ig: "Enweghị ịtụ vootu site na SMS ma ọ bụ n'ịntanetị na Naịjirịa. Ị na-eji PVC gị atụ vootu n'onwe gị n'ebe ntuli aka gị. Ezigala onye ọ bụla nọmba PVC gị.",
    },
    source: { name: "Civic Observers Network (synthetic)" },
    publishedAt: "2026-10-20T09:00:00+01:00",
  }),
  fc({
    id: "fc-party-card",
    claim: "You must show a party membership card to vote.",
    variants: [
      { lang: "en", text: "Without your party card you cannot vote on Saturday" },
      { lang: "pcm", text: "If you no get party card, dem no go allow you vote" },
      { lang: "ha", text: "Sai kana da katin jam'iyya za ka iya zaɓe" },
    ],
    rating: "false",
    summary: {
      en: "Only your PVC is needed. No party card is required, and nobody may ask for one at the polling unit.",
      pcm: "Na only your PVC you need. You no need party card, and nobody suppose ask you for am for polling unit.",
      ha: "Katin zaɓe (PVC) kawai ake buƙata. Ba a buƙatar katin jam'iyya, kuma kada kowa ya nemi shi a rumfar zaɓe.",
      yo: "PVC yín nìkan ni ẹ nílò. Ẹ kò nílò káàdì ẹgbẹ́ òṣèlú, ẹnikẹ́ni kò sì gbọ́dọ̀ béèrè rẹ̀ ní ibùdó ìdìbò.",
      ig: "Ọ bụ naanị PVC gị ka achọrọ. Achọghị kaadị otu ndọrọ ndọrọ ọchịchị, onweghịkwa onye nwere ikike ịjụ gị ya n'ebe ntuli aka.",
    },
    source: { name: "Daily Ledger Fact Desk (synthetic)" },
    publishedAt: "2026-10-25T09:00:00+01:00",
  }),
  fc({
    id: "fc-close-noon",
    claim: "Polling units will close at 12 noon on election day.",
    variants: [
      { lang: "en", text: "Polling units close at 12 noon this year, come early or you will not vote" },
      { lang: "pcm", text: "Polling unit go close for 12 o'clock afternoon, if you late you no go vote" },
      { lang: "ha", text: "Rumfunan zaɓe za su rufe da ƙarfe sha biyu na rana" },
    ],
    rating: "false",
    summary: {
      en: "Polling units open at 8:30am and close at 2:30pm, and anyone already on the queue at 2:30pm can still vote.",
      pcm: "Polling unit dey open 8:30 morning, e go close 2:30 afternoon. Anybody wey don already dey queue for 2:30 afternoon fit still vote.",
      ha: "Rumfunan zaɓe suna buɗewa ƙarfe 8:30 na safe, suna rufewa ƙarfe 2:30 na rana. Duk wanda ya riga ya hau layi ƙarfe 2:30 na rana zai iya zaɓe.",
      yo: "Àwọn ibùdó ìdìbò máa ń ṣí ní aago 8:30 àárọ̀, wọ́n sì máa ń tì ní aago 2:30 ọ̀sán. Ẹni tó bá ti wà lórí ìlà ní aago 2:30 ọ̀sán ṣì lè dìbò.",
      ig: "Ebe ntuli aka na-emepe n'elekere 8:30 nke ụtụtụ, na-emechi n'elekere 2:30 nke ehihie. Onye nọworo n'ahịrị n'elekere 2:30 nke ehihie ka nwere ike ịtụ vootu.",
    },
    source: { name: "Civic Observers Network (synthetic)" },
    publishedAt: "2026-10-28T09:00:00+01:00",
  }),
  fc({
    id: "fc-expired-pvc",
    claim: "Old or expired PVCs will not be accepted at the next election.",
    variants: [
      { lang: "en", text: "Expired PVCs will not be accepted this year, renew yours before voting" },
      { lang: "pcm", text: "Old PVC don expire, dem no go accept am for election" },
      { lang: "ha", text: "Tsohon katin zaɓe ba zai yi aiki ba a wannan karon" },
    ],
    rating: "false",
    summary: {
      en: "PVCs do not expire. A valid PVC from an earlier registration can still be used.",
      pcm: "PVC no dey expire. Valid PVC from before-before registration, you fit still use am.",
      ha: "Katin zaɓe (PVC) ba ya ƙarewa. Har yanzu ana iya amfani da PVC mai inganci na rajistar baya.",
      yo: "Àsìkò PVC kì í parí. PVC tó wúlò láti ìforúkọsílẹ̀ ìṣáájú ṣì ṣeé lò.",
      ig: "Oge PVC anaghị agwụ. A ka nwere ike iji PVC dị irè sitere na ndebanye aha gara aga.",
    },
    source: { name: "Daily Ledger Fact Desk (synthetic)" },
    publishedAt: "2026-10-29T09:00:00+01:00",
  }),
  fc({
    id: "fc-bvas",
    claim: "BVAS machines will not be used and results are already decided.",
    variants: [
      { lang: "en", text: "BVAS will not be used, results are already decided, do not go out to vote" },
      { lang: "pcm", text: "Dem no go use BVAS, result don already ready, no waste your time" },
    ],
    rating: "false",
    summary: {
      en: "Synthetic fact-check: no demo INEC notice says BVAS will not be used. Claims that results are fixed in advance are designed to keep people at home.",
      pcm: "Synthetic fact-check: no demo INEC notice talk say dem no go use BVAS. Talk say dem don fix result before time na to make people stay for house.",
      ha: "Tantancewar gaskiya ta gwaji: babu sanarwar INEC ta gwaji da ta ce ba za a yi amfani da BVAS ba. An tsara iƙirarin cewa an riga an ƙayyade sakamako ne don mutane su zauna a gida.",
      yo: "Àyẹ̀wò òtítọ́ àfiṣàpẹẹrẹ: kò sí ìkéde INEC àfiṣàpẹẹrẹ tó sọ pé wọn kò ní lo BVAS. Ọ̀rọ̀ pé wọ́n ti pinnu èsì ṣáájú ni wọ́n ṣe láti mú kí àwọn ènìyàn dúró sílé.",
      ig: "Nyocha eziokwu e mepụtara maka ngosi: ọ dịghị ọkwa INEC nke ngosi kwuru na a gaghị eji BVAS. E mebere okwu na e kpebiela nsonaazụ tupu oge iji mee ka ndị mmadụ nọrọ n'ụlọ.",
    },
    source: { name: "Civic Observers Network (synthetic)" },
    publishedAt: "2026-11-01T09:00:00+01:00",
  }),
  fc({
    id: "fc-free-bus",
    claim: "A free bus service to polling units requires your BVN and PVC number.",
    variants: [
      { lang: "en", text: "Free bus to polling units, register with your BVN and PVC number at this link" },
      { lang: "pcm", text: "Free motor go carry una go polling unit, just send una BVN and PVC number" },
    ],
    rating: "false",
    summary: {
      en: "This is a scam. No official transport scheme asks for your BVN or PVC number. Do not share them.",
      pcm: "Na scam be this. No official transport programme dey ask for your BVN or PVC number. No give anybody.",
      ha: "Wannan zamba ne. Babu sahihin shirin sufuri da ke neman lambar BVN ko PVC ɗinku. Kada ku ba kowa.",
      yo: "Jìbìtì ni èyí. Kò sí ojúlówó ètò ìrìnnà tó ń béèrè nọ́ńbà BVN tàbí PVC yín. Ẹ má ṣe fún ẹnikẹ́ni.",
      ig: "Nke a bụ wayo. Ọ dịghị usoro njem ziri ezi na-ajụ nọmba BVN ma ọ bụ PVC gị. Enyela ya onye ọ bụla.",
    },
    source: { name: "Daily Ledger Fact Desk (synthetic)" },
    publishedAt: "2026-11-02T09:00:00+01:00",
  }),
  fc({
    id: "fc-nin-only",
    claim: "Only voters with a NIN can vote; the PVC is not enough.",
    variants: [
      { lang: "en", text: "Only voters with NIN can vote this year, PVC not enough" },
      { lang: "pcm", text: "If you no get NIN, you no fit vote this year" },
    ],
    rating: "false",
    summary: {
      en: "Voting requires your PVC and your name on the register. A NIN is not required to vote.",
      pcm: "Na PVC and your name for register you need. NIN no be requirement to vote.",
      ha: "Ana buƙatar PVC ɗinku da sunanku a rajistar masu zaɓe kafin ku yi zaɓe. Ba a buƙatar NIN don yin zaɓe.",
      yo: "Láti dìbò, ẹ nílò PVC yín, orúkọ yín sì gbọ́dọ̀ wà nínú ìwé orúkọ olùdìbò. Ẹ kò nílò NIN láti dìbò.",
      ig: "Iji tụọ vootu, ị ga-enwerịrị PVC gị, aha gị ga-adịrịrị na ndekọ ndị ntuli aka. Achọghị NIN iji tụọ vootu.",
    },
    source: { name: "Civic Observers Network (synthetic)" },
    publishedAt: "2026-11-03T09:00:00+01:00",
  }),
];

/**
 * The whole invented archive: the first 8, then 45 AI-drafted ones added on
 * 11 December 2026 (factchecks-synthetic.ts; not yet reviewed by people).
 */
export const SEED_FACTCHECKS: FactCheck[] = [...FIRST_SEED_FACTCHECKS, ...SYNTHETIC_FACTCHECKS];

export const SEED_X_POSTS = [
  { author: "Lagos Updates (synthetic)", handle: "lagos_updates_sim", text: "🚨 BREAKING: INEC has postponed the presidential election to next week. Stay home on Saturday 20 Feb. RT to warn others! #NigeriaDecides", likes: 412, reposts: 1290 },
  { author: "Kano Voice (synthetic)", handle: "kanovoice_sim", text: "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Sabon Gari Market, 3 kilometres away, because of renovation work. Voters registered at PU 012 should vote at the new location on election day.", likes: 88, reposts: 240 },
  { author: "Ada (synthetic)", handle: "ada_votes_sim", text: "Who else is going to collect their PVC this weekend? Queue was long last time 😅", likes: 31, reposts: 2 },
  { author: "Naija Gist (synthetic)", handle: "naijagist_sim", text: "Make una hear am: na Sunday dem go do election for Rivers now, INEC talk am. Share am make everybody know!!", likes: 150, reposts: 610 },
];
