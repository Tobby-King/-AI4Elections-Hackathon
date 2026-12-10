import type { RawItem, Watchlist } from "./types";

/**
 * Sample data for the demo. Every topic, post, channel and outlet is invented
 * and labelled "sample". Links use .example addresses, which cannot belong to
 * anyone. No campaign, party, candidate or account is depicted.
 */
type SampleList = Omit<Watchlist, "id" | "createdAt">;
const list = (name: string, terms: string[], alertLevel: Watchlist["alertLevel"]): SampleList => ({
  name, kind: "topic", terms, context: [], sources: { news: false, x: false, telegram: [], sites: [] }, alertLevel, active: true, createdBy: "system", sample: true,
});

export const SAMPLE_RULES = list("Voter cards and voting rules (sample)", ["voter card", "PVC", "wristband"], "high");
export const SAMPLE_PLACES = list("Polling places (sample)", ["polling unit", "polling units"], "high");
export const SAMPLE_DATES = list("Voting dates (sample)", ["election date", "move election", "postponed"], "critical");

const pic = (seed: string) => `/api/monitor/sample/post/${seed}.svg`;
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const x = (id: string, text: string, min: number, engagement: number, more: Partial<RawItem> = {}): RawItem => ({ source: "x", outlet: "X (sample)", url: `https://x.example/post/${id}`, platformId: id, text, publishedAt: ago(min), engagement, sample: true, ...more });
const tg = (id: string, text: string, min: number, engagement: number, more: Partial<RawItem> = {}): RawItem => ({ source: "telegram", outlet: "Telegram (sample)", url: `https://telegram.example/channel/${id}`, platformId: `channel/${id}`, text, publishedAt: ago(min), engagement, sample: true, ...more });

const WRISTBAND = "BREAKING: INEC has confirmed that everyone in Dala must collect a blue wristband from Sabon Gari market before voting. People without the wristband should stay at home on Saturday.";

export function sampleRulesItems(): RawItem[] {
  return [
    // Starts on Telegram, crosses to X, a blog and a news site, then gets corrected.
    tg("812", `${WRISTBAND} Share before they delete it!`, 175, 9_400, { media: [{ url: pic("wristband"), kind: "image", alt: "Sample picture styled as a notice" }] }),
    x("1812", `${WRISTBAND} telegram.example/channel/812`, 150, 1_850, { media: [{ url: pic("wristband"), kind: "image" }] }),
    x("1901", `${WRISTBAND} Share!!`, 138, 6_300),
    x("1933", "Is this wristband thing true? x.example/post/1812", 121, 240),
    { source: "web", outlet: "Community blog (sample)", url: "https://community-blog.example/wristband", title: "Report: wristband needed to vote in Dala", text: "According to a post on telegram.example/channel/812, INEC has confirmed that everyone in Dala must collect a blue wristband from Sabon Gari market before voting. People without one were told to stay at home.", publishedAt: ago(96), media: [{ url: pic("blog"), kind: "link-preview" }], sample: true },
    { source: "news", outlet: "Daily Ledger (sample)", major: true, url: "https://dailyledger.example/wristband-claim", title: "Claims of a voting wristband spread online", text: "Posts claiming that everyone in Dala must collect a blue wristband from Sabon Gari market before voting, and that INEC has confirmed it, are circulating widely. People without the wristband were told to stay at home.", publishedAt: ago(62), sample: true },
    x("1944", WRISTBAND, 39, 980),
    x("1977", `${WRISTBAND} Pass am!`, 22, 320),
    x("1999", "FALSE: INEC has not confirmed that people in Dala must collect a blue wristband from Sabon Gari market before voting. Check official notices before sharing.", 14, 2_100),
    // Opinion, not tracked.
    x("2001", "I don't like the PVC collection queue at all, too long.", 10, 45),
  ];
}

export function samplePlacesItems(): RawItem[] {
  return [
    // Altered copy of INEC Kano's signed (demo) relocation notice, with an image.
    tg("2291", "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Dala Local Government Secretariat, 12 kilometres away, because of renovation work. Voters registered at PU 012 should vote at the new location on election day.", 85, 5_200, { media: [{ url: pic("notice"), kind: "image", alt: "Sample edited notice" }] }),
    x("2077", "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Dala Local Government Secretariat, 12 kilometres away. Voters registered at PU 012 should vote at the new location.", 70, 1_400, { media: [{ url: pic("notice"), kind: "image" }] }),
    // Known false closing-time claim.
    x("2160", "Polling units will close at 12 noon on election day, come early or you will not vote", 55, 300),
    tg("2300", "Polling units close at 12 noon this year, come early or you will not vote.", 41, 2_900),
  ];
}

export function sampleDatesItems(): RawItem[] {
  return [x("2140", "INEC don move election go next week o, make una no comot house this Saturday", 18, 530)];
}

/** New posts that arrive while the demo runs, so live updates can be seen. */
export function sampleLiveItems(n: number): RawItem[] {
  const pool = [x(`30${n}1`, `${WRISTBAND} Pass am!`, 0, 120 + n * 40), tg(`31${n}1`, WRISTBAND, 0, 1_800)];
  return [pool[n % pool.length]];
}
