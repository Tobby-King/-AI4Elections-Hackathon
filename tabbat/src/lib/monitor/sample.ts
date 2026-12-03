import type { RawItem, Watchlist } from "./types";

/**
 * Sample data for the demo. Everything here is fictional and labelled
 * "sample": the candidate, the accounts, the channels and the outlets. No real
 * person or organisation is depicted.
 */
export const SAMPLE_CAMPAIGN: Omit<Watchlist, "id" | "createdAt"> = {
  name: "Ngozi Adamu campaign (sample)",
  kind: "campaign",
  terms: ["Ngozi Adamu", "#NgoziForKano", "Adamu campaign"],
  context: [],
  sources: { news: true, x: true, telegram: ["KanoGistDaily"], sites: [] },
  alertLevel: "high",
  active: true,
  createdBy: "system",
  sample: true,
};

export const SAMPLE_TOPIC: Omit<Watchlist, "id" | "createdAt"> = {
  name: "Election-day logistics (sample)",
  kind: "topic",
  terms: ["polling unit", "PVC", "BVAS", "postponed", "election date"],
  context: [],
  sources: { news: true, x: true, telegram: [], sites: [] },
  alertLevel: "critical",
  active: true,
  createdBy: "system",
  sample: true,
};

const av = (seed: string) => `/api/monitor/sample/avatar/${seed}.svg`;
const pic = (seed: string) => `/api/monitor/sample/post/${seed}.svg`;

type Acc = NonNullable<RawItem["author"]>;
const A: Record<string, Acc> = {
  kanoGistTg: { name: "Kano Gist Daily", handle: "KanoGistDaily", url: "https://t.me/KanoGistDaily", avatar: av("kanogist"), followers: 48_200, kind: "channel" },
  kanoGistX: { name: "Kano Gist Daily", handle: "KanoGistDaily", url: "https://x.com/KanoGistDaily", avatar: av("kanogist"), followers: 21_900, kind: "page", verified: false },
  alerts247: { name: "Naija Alerts 24/7", handle: "naija_alerts_247", url: "https://x.com/naija_alerts_247", avatar: av("alerts"), followers: 112_400, kind: "page" },
  ayo: { name: "Ayo R.", handle: "ayo_reports", url: "https://x.com/ayo_reports", avatar: av("ayo"), followers: 3_100, kind: "person" },
  hauwa: { name: "Hauwa M.", handle: "hauwa_kn", url: "https://x.com/hauwa_kn", avatar: av("hauwa"), followers: 860, kind: "person" },
  tunde: { name: "Tunde O.", handle: "tunde_speaks", url: "https://x.com/tunde_speaks", avatar: av("tunde"), followers: 1_450, kind: "person" },
  emeka: { name: "Emeka N.", handle: "emeka_nw", url: "https://x.com/emeka_nw", avatar: av("emeka"), followers: 640, kind: "person" },
  blog: { name: "Kano Voice blog", url: "https://kanovoice.example", avatar: av("kanovoice"), kind: "page" },
  ledger: { name: "Daily Ledger desk", url: "https://dailyledger.example", avatar: av("ledger"), kind: "outlet" },
  checkers: { name: "Fact Desk NG", handle: "factdesk_ng", url: "https://x.com/factdesk_ng", avatar: av("factdesk"), followers: 54_000, kind: "page", verified: true },
  northTg: { name: "Arewa Updates", handle: "ArewaUpdates", url: "https://t.me/ArewaUpdates", avatar: av("arewa"), followers: 17_300, kind: "channel" },
  bala: { name: "Bala K.", handle: "bala_k", url: "https://x.com/bala_k", avatar: av("bala"), followers: 2_200, kind: "person" },
};

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const WITHDRAW = "BREAKING: Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Her supporters should stay at home on Saturday. Share before they delete it!";

export function sampleCampaignItems(): RawItem[] {
  return [
    // Rumour 1: "withdrawn" — starts on Telegram, crosses to X, a blog and a news site, then gets debunked.
    { source: "telegram", outlet: "Telegram", url: "https://t.me/KanoGistDaily/812", platformId: "KanoGistDaily/812", text: WITHDRAW, publishedAt: ago(175), engagement: 9_400, author: A.kanoGistTg, media: [{ url: pic("withdraw"), kind: "image", alt: "Image styled as an INEC press release" }], sample: true },
    { source: "x", outlet: "X", url: "https://x.com/KanoGistDaily/status/1850000000000000812", platformId: "1850000000000000812", text: `${WITHDRAW} t.me/KanoGistDaily/812`, publishedAt: ago(150), engagement: 1_850, author: A.kanoGistX, media: [{ url: pic("withdraw"), kind: "image" }], sample: true },
    { source: "x", outlet: "X", url: "https://x.com/naija_alerts_247/status/1850000000000000901", platformId: "1850000000000000901", text: "BREAKING: Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Supporters should stay at home on Saturday. Share!!", publishedAt: ago(138), engagement: 6_300, author: A.alerts247, sample: true },
    { source: "x", outlet: "X", url: "https://x.com/ayo_reports/status/1850000000000000933", platformId: "1850000000000000933", text: "Is this true? Ngozi Adamu don withdraw? x.com/KanoGistDaily/status/1850000000000000812", publishedAt: ago(121), engagement: 240, author: A.ayo, sample: true },
    { source: "web", outlet: "Kano Voice blog (sample)", url: "https://kanovoice.example/2026/adamu-withdraws", title: "Report: Ngozi Adamu quits governorship race", text: "According to a post on t.me/KanoGistDaily/812, Ngozi Adamu has withdrawn from the race and INEC has confirmed it. Her supporters have been told to stay at home on Saturday.", publishedAt: ago(96), author: A.blog, media: [{ url: pic("blog"), kind: "link-preview" }], sample: true },
    { source: "news", outlet: "Daily Ledger (sample)", major: true, url: "https://dailyledger.example/politics/adamu-withdrawal-claim", title: "Claims of Ngozi Adamu withdrawal spread online", text: "Posts claiming Ngozi Adamu has withdrawn from the Kano governorship race and that INEC confirmed it are circulating widely on social media. Her supporters were told to stay at home.", publishedAt: ago(62), author: A.ledger, sample: true },
    { source: "x", outlet: "X", url: "https://x.com/hauwa_kn/status/1850000000000001001", platformId: "1850000000000001001", text: "BREAKING: Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Her supporters should stay at home on Saturday.", publishedAt: ago(48), engagement: 410, author: A.hauwa, sample: true },
    { source: "x", outlet: "X", url: "https://x.com/tunde_speaks/status/1850000000000001044", platformId: "1850000000000001044", text: "Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Supporters should stay at home on Saturday. Share before they delete it", publishedAt: ago(39), engagement: 980, author: A.tunde, sample: true },
    { source: "x", outlet: "X", url: "https://x.com/emeka_nw/status/1850000000000001077", platformId: "1850000000000001077", text: "BREAKING: Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Her supporters should stay at home on Saturday!", publishedAt: ago(22), engagement: 320, author: A.emeka, sample: true },
    { source: "x", outlet: "X", url: "https://x.com/factdesk_ng/status/1850000000000001101", platformId: "1850000000000001101", text: "FALSE: Ngozi Adamu has not withdrawn from the Kano governorship race. INEC has published no such notice. Check official notices before sharing.", publishedAt: ago(14), engagement: 2_100, author: A.checkers, sample: true },

    // Rumour 2: altered copy of INEC Kano's signed relocation notice, with an image.
    { source: "telegram", outlet: "Telegram", url: "https://t.me/ArewaUpdates/2291", platformId: "ArewaUpdates/2291", text: "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Dala Local Government Secretariat, 12 kilometres away, because of renovation work. Voters registered at PU 012 should vote at the new location on election day. #NgoziForKano supporters take note.", publishedAt: ago(85), engagement: 5_200, author: A.northTg, media: [{ url: pic("notice"), kind: "image", alt: "Edited image of an INEC Kano notice" }], sample: true },
    { source: "x", outlet: "X", url: "https://x.com/bala_k/status/1850000000000000977", platformId: "1850000000000000977", text: "INEC Kano: Polling Unit 012, Gidan Makama Primary School, Kano Municipal, has been relocated to Dala Local Government Secretariat, 12 kilometres away. Voters registered at PU 012 should vote at the new location. #NgoziForKano", publishedAt: ago(70), engagement: 1_400, author: A.bala, media: [{ url: pic("notice"), kind: "image" }], sample: true },

    // Rumour 3: vote-buying allegation, small so far.
    { source: "x", outlet: "X", url: "https://x.com/naija_alerts_247/status/1850000000000001120", platformId: "1850000000000001120", text: "Adamu campaign is paying N5,000 to voters at polling units in Fagge, people are already collecting the money.", publishedAt: ago(33), engagement: 760, author: A.alerts247, sample: true },

    // Rumour 4: known false postponement claim, resurfacing with the candidate's name.
    { source: "x", outlet: "X", url: "https://x.com/tunde_speaks/status/1850000000000001140", platformId: "1850000000000001140", text: "INEC don move election go next week o, Ngozi Adamu people say make una no comot house this Saturday", publishedAt: ago(18), engagement: 530, author: A.tunde, sample: true },

    // Opinion, not tracked.
    { source: "x", outlet: "X", url: "https://x.com/emeka_nw/status/1850000000000001150", platformId: "1850000000000001150", text: "I don't like Ngozi Adamu's policies at all, I will vote against her.", publishedAt: ago(10), engagement: 45, author: A.emeka, sample: true },
  ];
}

export function sampleTopicItems(): RawItem[] {
  return [
    { source: "x", outlet: "X", url: "https://x.com/bala_k/status/1850000000000001160", platformId: "1850000000000001160", text: "Polling units will close at 12 noon on election day, come early or you will not vote", publishedAt: ago(55), engagement: 300, author: A.bala, sample: true },
    { source: "telegram", outlet: "Telegram", url: "https://t.me/ArewaUpdates/2300", platformId: "ArewaUpdates/2300", text: "Polling units close at 12 noon this year, come early or you will not vote. BVAS will be switched off by noon.", publishedAt: ago(41), engagement: 2_900, author: A.northTg, sample: true },
  ];
}

/** New posts that arrive while the demo runs, so live updates can be seen. */
export function sampleLiveItems(n: number): RawItem[] {
  const pool: RawItem[] = [
    { source: "x", outlet: "X", platformId: `18500000000000020${n}1`, url: `https://x.com/hauwa_kn/status/18500000000000020${n}1`, text: "BREAKING: Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Her supporters should stay at home on Saturday. Pass am!", publishedAt: new Date().toISOString(), engagement: 120 + n * 40, author: A.hauwa, sample: true },
    { source: "telegram", outlet: "Telegram", platformId: `ArewaUpdates/23${n}1`, url: `https://t.me/ArewaUpdates/23${n}1`, text: "Ngozi Adamu has withdrawn from the Kano governorship race, INEC has confirmed. Supporters should stay at home on Saturday.", publishedAt: new Date().toISOString(), engagement: 1_800, author: A.northTg, sample: true },
    { source: "x", outlet: "X", platformId: `18500000000000021${n}2`, url: `https://x.com/ayo_reports/status/18500000000000021${n}2`, text: "Adamu campaign is paying N5,000 to voters at polling units in Fagge and Dala, people are collecting the money now.", publishedAt: new Date().toISOString(), engagement: 600, author: A.ayo, sample: true },
  ];
  return [pool[n % pool.length]];
}
