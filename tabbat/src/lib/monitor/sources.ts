import type { RawItem, Watchlist } from "./types";

/**
 * Server-side collectors that need no browser:
 *  - major Nigerian outlets' RSS feeds, plus Google News search filtered to those outlets
 *  - X recent search (official API v2, needs X_BEARER_TOKEN on a plan that includes search)
 *  - public Telegram channel previews (t.me/s/<channel>), which need no login
 * The browser collector (scripts/monitor-worker.mts) covers site searches and pages.
 */

export interface Outlet {
  id: string;
  name: string;
  domains: string[];
  feed?: string;
}

/** Major outlets. Feeds are the outlets' own public RSS; edit with MONITOR_OUTLETS_JSON. */
export const DEFAULT_OUTLETS: Outlet[] = [
  { id: "premiumtimes", name: "Premium Times", domains: ["premiumtimesng.com"], feed: "https://www.premiumtimesng.com/feed" },
  { id: "punch", name: "Punch", domains: ["punchng.com"], feed: "https://punchng.com/feed/" },
  { id: "vanguard", name: "Vanguard", domains: ["vanguardngr.com"], feed: "https://www.vanguardngr.com/feed/" },
  { id: "channels", name: "Channels TV", domains: ["channelstv.com"], feed: "https://www.channelstv.com/feed/" },
  { id: "dailytrust", name: "Daily Trust", domains: ["dailytrust.com"], feed: "https://dailytrust.com/feed/" },
  { id: "thecable", name: "TheCable", domains: ["thecable.ng"], feed: "https://www.thecable.ng/feed" },
  { id: "guardian", name: "The Guardian Nigeria", domains: ["guardian.ng"], feed: "https://guardian.ng/feed/" },
  { id: "thisday", name: "ThisDay", domains: ["thisdaylive.com"], feed: "https://www.thisdaylive.com/index.php/feed/" },
  { id: "bbcpidgin", name: "BBC News Pidgin", domains: ["bbc.com/pidgin", "bbc.co.uk/pidgin"], feed: "https://feeds.bbci.co.uk/pidgin/rss.xml" },
  { id: "bbchausa", name: "BBC Hausa", domains: ["bbc.com/hausa", "bbc.co.uk/hausa"], feed: "https://feeds.bbci.co.uk/hausa/rss.xml" },
  { id: "bbcyoruba", name: "BBC Yorùbá", domains: ["bbc.com/yoruba", "bbc.co.uk/yoruba"], feed: "https://feeds.bbci.co.uk/yoruba/rss.xml" },
  { id: "bbcigbo", name: "BBC Igbo", domains: ["bbc.com/igbo", "bbc.co.uk/igbo"], feed: "https://feeds.bbci.co.uk/igbo/rss.xml" },
];

export function outlets(): Outlet[] {
  try {
    const custom = process.env.MONITOR_OUTLETS_JSON ? (JSON.parse(process.env.MONITOR_OUTLETS_JSON) as Outlet[]) : null;
    if (Array.isArray(custom) && custom.length) return custom;
  } catch {
    /* fall back to defaults */
  }
  return DEFAULT_OUTLETS;
}

export function outletFor(url: string): Outlet | undefined {
  const u = url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "");
  return outlets().find((o) => o.domains.some((d) => u.startsWith(d) || u.includes(`.${d}`)));
}

const UA = "TabbatMonitor/1.0 (+election misinformation monitoring; contact via TABBAT_PUBLIC_URL)";

async function get(url: string, headers: Record<string, string> = {}, timeout = 10_000): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(timeout), redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res.text();
}

// ---------------------------------------------------------------------------
// RSS

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));
}
export const stripTags = (s: string) => decode(decode(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1];
const attr = (xml: string, name: string, a: string) => xml.match(new RegExp(`<${name}\\b[^>]*\\b${a}="([^"]+)"`, "i"))?.[1];

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  publishedAt?: string;
  byline?: string;
  image?: string;
  sourceName?: string;
  sourceUrl?: string;
}

export function parseRss(xml: string): FeedItem[] {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  return items.slice(0, 100).map((it) => {
    const link = decode(tag(it, "link") ?? attr(it, "link", "href") ?? "").trim();
    const img = attr(it, "media:content", "url") ?? attr(it, "media:thumbnail", "url") ?? (/(image\/)/.test(attr(it, "enclosure", "type") ?? "") ? attr(it, "enclosure", "url") : undefined) ?? decode(tag(it, "description") ?? "").match(/<img[^>]+src="([^"]+)"/i)?.[1];
    return {
      title: stripTags(tag(it, "title") ?? ""),
      link,
      description: stripTags(tag(it, "description") ?? tag(it, "summary") ?? tag(it, "content:encoded") ?? "").slice(0, 1500),
      publishedAt: (tag(it, "pubDate") ?? tag(it, "published") ?? tag(it, "updated") ?? tag(it, "dc:date"))?.trim(),
      byline: stripTags(tag(it, "dc:creator") ?? tag(it, "author") ?? "").replace(/^.*\((.+)\)$/, "$1") || undefined,
      image: img ? decode(img) : undefined,
      sourceName: tag(it, "source") ? stripTags(tag(it, "source")!) : undefined,
      sourceUrl: attr(it, "source", "url"),
    };
  });
}

function newsItem(f: FeedItem, outlet: Outlet | undefined, fallbackName: string): RawItem {
  return {
    source: "news",
    outlet: outlet?.name ?? f.sourceName ?? fallbackName,
    major: Boolean(outlet),
    url: f.link || undefined,
    title: f.title,
    text: f.description || f.title,
    publishedAt: f.publishedAt,
    author: { name: f.byline, kind: f.byline ? "person" : "outlet", url: outlet ? `https://${outlet.domains[0]}` : f.sourceUrl },
    media: f.image ? [{ url: f.image, kind: "image" }] : undefined,
  };
}

const feedCache = new Map<string, { at: number; items: FeedItem[] }>();

/** Outlet feeds (cached 10 minutes) and a Google News search for the watchlist's terms, kept to major outlets. */
export async function collectNews(w: Watchlist): Promise<{ items: RawItem[]; errors: string[] }> {
  const items: RawItem[] = [];
  const errors: string[] = [];
  await Promise.all(
    outlets().filter((o) => o.feed).map(async (o) => {
      try {
        let c = feedCache.get(o.feed!);
        if (!c || Date.now() - c.at > 600_000) {
          c = { at: Date.now(), items: parseRss(await get(o.feed!)) };
          feedCache.set(o.feed!, c);
        }
        for (const f of c.items) items.push(newsItem(f, o, o.name));
      } catch (e) {
        errors.push(`${o.name}: ${(e as Error).message}`);
      }
    }),
  );
  const base = process.env.MONITOR_GOOGLE_NEWS_URL ?? "https://news.google.com/rss/search";
  const q = w.terms.slice(0, 8).map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
  try {
    const xml = await get(`${base}?q=${encodeURIComponent(q)}&hl=en-NG&gl=NG&ceid=NG:en`);
    for (const f of parseRss(xml)) {
      const o = outletFor(f.sourceUrl ?? f.link);
      // "Filter news from major outlets": only listed outlets, unless all outlets are allowed.
      if (!o && process.env.MONITOR_NEWS_ALL_OUTLETS !== "true") continue;
      items.push(newsItem(f, o, f.sourceName ?? "News"));
    }
  } catch (e) {
    errors.push(`Google News: ${(e as Error).message}`);
  }
  return { items, errors };
}

// ---------------------------------------------------------------------------
// X recent search (official API)

interface XUser { id: string; name: string; username: string; profile_image_url?: string; verified?: boolean; public_metrics?: { followers_count?: number } }
interface XMedia { media_key: string; type: string; url?: string; preview_image_url?: string; alt_text?: string }
interface XSearch {
  data?: { id: string; text: string; created_at?: string; author_id?: string; public_metrics?: Record<string, number>; attachments?: { media_keys?: string[] } }[];
  includes?: { users?: XUser[]; media?: XMedia[] };
  errors?: { detail?: string }[];
  title?: string;
  detail?: string;
}

export function xQuery(w: Watchlist): string {
  const terms = w.terms.slice(0, 10).map((t) => (t.startsWith("#") ? t : `"${t.replace(/"/g, "")}"`));
  return `(${terms.join(" OR ")}) -is:retweet`.slice(0, 512);
}

export function mapXSearch(body: XSearch): RawItem[] {
  const users = new Map((body.includes?.users ?? []).map((u) => [u.id, u]));
  const media = new Map((body.includes?.media ?? []).map((m) => [m.media_key, m]));
  return (body.data ?? []).map((t) => {
    const u = t.author_id ? users.get(t.author_id) : undefined;
    const pm = t.public_metrics ?? {};
    return {
      source: "x" as const,
      outlet: "X",
      url: u ? `https://x.com/${u.username}/status/${t.id}` : `https://x.com/i/web/status/${t.id}`,
      text: t.text,
      publishedAt: t.created_at,
      engagement: (pm.like_count ?? 0) + (pm.retweet_count ?? 0) + (pm.reply_count ?? 0) + (pm.quote_count ?? 0),
      platformId: t.id,
      author: u
        ? { name: u.name, handle: u.username, url: `https://x.com/${u.username}`, avatar: u.profile_image_url?.replace("_normal.", "_400x400."), followers: u.public_metrics?.followers_count, verified: u.verified, kind: "person", platformId: u.id }
        : undefined,
      media: (t.attachments?.media_keys ?? []).map((k) => media.get(k)).filter((m): m is XMedia => Boolean(m)).map((m) => ({ url: m.url ?? m.preview_image_url ?? "", kind: m.type === "photo" ? ("image" as const) : ("video" as const), alt: m.alt_text })).filter((m) => m.url),
    };
  });
}

export function xSearchReady() {
  return Boolean(process.env.X_BEARER_TOKEN);
}

export async function collectX(w: Watchlist): Promise<{ items: RawItem[]; errors: string[] }> {
  if (!xSearchReady()) return { items: [], errors: ["X search is not configured (X_BEARER_TOKEN)"] };
  const base = process.env.X_API_BASE ?? "https://api.x.com";
  const params = new URLSearchParams({
    query: xQuery(w),
    max_results: "50",
    "tweet.fields": "created_at,lang,public_metrics,author_id,attachments",
    expansions: "author_id,attachments.media_keys",
    "user.fields": "name,username,profile_image_url,verified,public_metrics",
    "media.fields": "url,preview_image_url,type,alt_text",
  });
  try {
    const res = await fetch(`${base}/2/tweets/search/recent?${params}`, { headers: { authorization: `Bearer ${process.env.X_BEARER_TOKEN}` }, signal: AbortSignal.timeout(15_000) });
    const body = (await res.json().catch(() => ({}))) as XSearch;
    if (!res.ok) return { items: [], errors: [`X search: HTTP ${res.status} ${body.title ?? body.detail ?? ""}`.trim()] };
    return { items: mapXSearch(body), errors: [] };
  } catch (e) {
    return { items: [], errors: [`X search: ${(e as Error).message}`] };
  }
}

// ---------------------------------------------------------------------------
// Public Telegram channels (t.me/s/<channel> preview pages, no login)

const views = (s?: string) => {
  if (!s) return undefined;
  const m = s.trim().match(/^([\d.]+)\s*([KM])?$/i);
  return m ? Math.round(Number(m[1]) * (m[2]?.toUpperCase() === "M" ? 1e6 : m[2] ? 1e3 : 1)) : undefined;
};

export function parseTelegram(html: string, channel: string): RawItem[] {
  const title = stripTags(html.match(/<div class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "") || channel;
  const avatar = html.match(/<i class="tgme_page_photo_image[^"]*"[^>]*>\s*<img src="([^"]+)"/)?.[1];
  const subs = html.match(/<span class="counter_value">([^<]+)<\/span>\s*<span class="counter_type">subscribers?<\/span>/)?.[1];
  const blocks = html.split('<div class="tgme_widget_message_wrap').slice(1);
  return blocks.slice(-40).flatMap((b) => {
    const post = b.match(/data-post="([^"]+)"/)?.[1];
    const textHtml = b.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!post || !textHtml) return [];
    const photos = [...b.matchAll(/tgme_widget_message_photo_wrap[^"]*"[^>]*background-image:url\('([^']+)'\)/g)].map((m) => ({ url: decode(m[1]), kind: "image" as const }));
    return [{
      source: "telegram" as const,
      outlet: "Telegram",
      url: `https://t.me/${post}`,
      text: stripTags(textHtml.replace(/<br\s*\/?>/gi, "\n")),
      publishedAt: b.match(/<time[^>]+datetime="([^"]+)"/)?.[1],
      engagement: views(b.match(/<span class="tgme_widget_message_views">([^<]+)<\/span>/)?.[1]),
      platformId: post,
      author: { name: title, handle: channel, url: `https://t.me/${channel}`, avatar: avatar ? decode(avatar) : undefined, followers: views(subs?.replace(/\s/g, "")), kind: "channel" as const },
      media: photos.length ? photos : undefined,
    }];
  });
}

export async function collectTelegram(w: Watchlist): Promise<{ items: RawItem[]; errors: string[] }> {
  const items: RawItem[] = [];
  const errors: string[] = [];
  const base = process.env.MONITOR_TELEGRAM_BASE ?? "https://t.me/s";
  for (const raw of w.sources.telegram.slice(0, 20)) {
    const ch = raw.replace(/^https?:\/\/t\.me\/(s\/)?/, "").replace(/^@/, "").replace(/[^A-Za-z0-9_]/g, "");
    if (!ch) continue;
    try {
      items.push(...parseTelegram(await get(`${base}/${ch}`), ch));
    } catch (e) {
      errors.push(`Telegram @${ch}: ${(e as Error).message}`);
    }
  }
  return { items, errors };
}
