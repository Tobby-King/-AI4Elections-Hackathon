import type { Lang, Outcome } from "../types";

/**
 * Monitoring: Tabbat searches public sources for false claims about a
 * campaign or topic, groups the posts into rumours, ranks them, recommends
 * what to do, and helps staff draft a response. People approve everything.
 *
 * For each post it keeps the platform, the public account that posted it
 * (as the platform shows it publicly) and any image, so staff can report it
 * and see who is driving a rumour. Only posts that carry a rumour are kept,
 * only signed-in staff can see them, every view is logged, and everything is
 * deleted after the retention period. Opinion posts are never collected.
 */

/** Public account details, exactly as the platform shows them. Never private data. */
export interface Author {
  name?: string;
  handle?: string;
  /** Link to the public profile, channel or byline page. */
  url?: string;
  /** Public profile picture URL, and our saved copy (served from /api/monitor/image/[file]). */
  avatar?: string;
  avatarCopy?: string;
  followers?: number;
  verified?: boolean;
  kind?: "person" | "channel" | "outlet" | "page" | "unknown";
  /** Platform's own id for the account, when the API gives one. */
  platformId?: string;
}

export interface Media {
  url: string;
  /** Our saved copy, so the evidence survives if the post is deleted. */
  copy?: string;
  kind: "image" | "video" | "link-preview";
  alt?: string;
}

export type SourceKind = "news" | "x" | "telegram" | "web" | "tip" | "sample";
export type Severity = "critical" | "high" | "medium" | "low";
export type Stance = "spreading" | "debunking" | "reporting";

export interface Watchlist {
  id: string;
  name: string;
  kind: "campaign" | "topic";
  /** Names, hashtags and phrases to search for, in any language. */
  terms: string[];
  /** Optional extra words a post must also contain (any of them), to cut noise. */
  context: string[];
  sources: { news: boolean; x: boolean; telegram: string[]; sites: string[] };
  /** Notify at this level and above. */
  alertLevel: Severity;
  active: boolean;
  createdAt: string;
  createdBy: string;
  /** Demo data, clearly labelled. */
  sample?: boolean;
}

export interface Finding {
  id: string;
  watchlistId: string;
  source: SourceKind;
  /** Outlet or platform name, e.g. "Premium Times", "X", "Telegram". */
  outlet: string;
  author?: Author;
  media?: Media[];
  major?: boolean;
  url?: string;
  title?: string;
  text: string;
  lang: Lang;
  publishedAt: string;
  fetchedAt: string;
  /** Likes + reposts + replies where the platform reports them. */
  engagement?: number;
  /** Platform id used to reply on X (official API only). */
  platformId?: string;
  /** Screenshot captured by the browser collector, served from /api/monitor/shot/[id]. */
  shot?: string;
  stance: Stance;
  /** Tabbat's check of the text. */
  outcome: Outcome;
  checkCode?: string;
  factCheckId?: string;
  risk: number;
  matchedTerms: string[];
  rumourId?: string;
  /** Pure opinion with no checkable claim. Kept out of rumours. */
  opinion?: boolean;
  /** Ordinary coverage (e.g. a rally report) with no risky claim. Kept out of rumours. */
  neutral?: boolean;
  sample?: boolean;
}

export interface ActionRec {
  id: ActionId;
  label: string;
  reason: string;
  recommended: boolean;
}

export type ActionId = "share-factcheck" | "debunk" | "reply-x" | "statement" | "correction" | "report-platform" | "alert-inec" | "monitor" | "custom";

export interface Draft {
  id: string;
  action: ActionId;
  lang: Lang;
  title?: string;
  body: string;
  sources: { label: string; ref?: string }[];
  instructions?: string;
  generator: "tabbat-model" | "claude" | "template";
  createdAt: string;
  createdBy: string;
  status: "draft" | "approved";
  approvedAt?: string;
  /** What approving did, e.g. "Posted as a reply to 3 posts on X". */
  outcomeNote?: string;
}

export interface Rumour {
  id: string;
  watchlistId: string;
  claim: string;
  findingIds: string[];
  firstSeen: string;
  lastSeen: string;
  severity: Severity;
  score: number;
  reasons: string[];
  outcome: Outcome;
  factCheckId?: string;
  checkCode?: string;
  status: "new" | "reviewing" | "actioned" | "dismissed";
  drafts: Draft[];
  note?: string;
  sample?: boolean;
}

export interface Alert {
  id: string;
  rumourId: string;
  watchlistId: string;
  severity: Severity;
  title: string;
  body: string;
  at: string;
  readBy: string[];
  deliveries: { channel: "in-app" | "webhook" | "telegram" | "whatsapp"; ok: boolean; detail?: string }[];
}

export interface RunLog {
  at: string;
  watchlistId?: string;
  source: SourceKind | "browser";
  fetched: number;
  added: number;
  ok: boolean;
  detail?: string;
}

export interface MonitorState {
  version: 1;
  watchlists: Watchlist[];
  findings: Finding[];
  rumours: Rumour[];
  alerts: Alert[];
  runs: RunLog[];
  /** Set when staff press "Run now"; the browser worker picks it up. */
  runRequestedAt?: string;
}

/** What a collector hands to ingest(). */
export interface RawItem {
  source: SourceKind;
  outlet: string;
  major?: boolean;
  url?: string;
  title?: string;
  text: string;
  publishedAt?: string;
  engagement?: number;
  platformId?: string;
  shot?: string;
  author?: Author;
  media?: Media[];
  sample?: boolean;
}

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];
export const atLeast = (s: Severity, floor: Severity) => SEVERITY_ORDER.indexOf(s) <= SEVERITY_ORDER.indexOf(floor);
