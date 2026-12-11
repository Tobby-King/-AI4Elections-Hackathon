import type { Lang, Outcome } from "../types";

/**
 * Monitoring: follows false claims about how voting works (polling places,
 * voting dates, voter cards), groups the posts into rumours, ranks them,
 * recommends what to do, and helps staff draft a response. People approve
 * everything. It is nonpartisan: see safety.ts.
 *
 * It tracks claims, never people. No name, handle, picture or follower count
 * of whoever posted is stored. A post's public link is kept as evidence.
 * Opinion posts are kept out of rumours and everything is deleted after the
 * retention period.
 */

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
  kind: "topic";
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
  /** Ordinary coverage (for example a routine report) with no risky claim. Kept out of rumours. */
  neutral?: boolean;
  sample?: boolean;
  /** Longer than Tabbat reads in one message, so it was not checked automatically. A person must read it. */
  tooLong?: boolean;
  /** Only the first part was kept, because the post was very long. */
  cut?: boolean;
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
  /** The last person who changed the text. With the two-person rule, the approver must be someone else. */
  editedBy?: string;
  status: "draft" | "approved";
  approvedAt?: string;
  approvedBy?: string;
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
  media?: Media[];
  sample?: boolean;
}

/** True while a draft still has a [check: …] part that a person must confirm. */
export const hasUnconfirmed = (...texts: (string | undefined)[]) => texts.some((t) => /\[\s*check\b/i.test(t ?? ""));

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];
export const atLeast = (s: Severity, floor: Severity) => SEVERITY_ORDER.indexOf(s) <= SEVERITY_ORDER.indexOf(floor);
