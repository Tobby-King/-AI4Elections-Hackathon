import { ClaimMatcher } from "../matcher";
import { normalize } from "../normalize";
import type { Finding, Rumour, SourceKind } from "./types";

/**
 * How a rumour travelled. Every edge has evidence a person can check:
 *  - "link":   the post contains the other post's address
 *  - "copy":   near-identical text appeared earlier elsewhere (copied, not independent)
 *  - "account": the same public account (handle or name) posted on more than one platform
 *  - "debunk": a post or article that corrects the rumour
 *  - "origin": the earliest post found, connected to the rumour itself
 */
export type EdgeKind = "origin" | "link" | "copy" | "account" | "debunk";

export interface GraphNode {
  id: string;
  findingId: string;
  platform: SourceKind;
  at: string;
  /** Minutes after the first post. */
  t: number;
  label: string;
  handle?: string;
  avatar?: string;
  reach: number;
  stance: Finding["stance"];
  outlet: string;
  url?: string;
  excerpt: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  why: string;
}

export interface SpreadGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  platforms: { platform: SourceKind; count: number; firstAt: string }[];
  /** Plain summary of the path, e.g. "Started on Telegram, reached X 40 minutes later, then a news site." */
  path: string;
  spanMinutes: number;
}

const COPY = 0.8;
const PLATFORM_NAME: Record<SourceKind, string> = { x: "X", telegram: "Telegram", news: "news sites", web: "the web", tip: "WhatsApp tips", sample: "sample feed" };

const handleKey = (f: Finding) => (f.author?.handle ? f.author.handle.toLowerCase().replace(/^@/, "").replace(/[^a-z0-9]/g, "") : f.author?.name ? normalize(f.author.name).replace(/\s+/g, "") : "");

function ago(min: number) {
  if (min < 1) return "within a minute";
  if (min < 60) return `${Math.round(min)} minute${Math.round(min) === 1 ? "" : "s"} later`;
  const h = min / 60;
  if (h < 48) return `${Math.round(h)} hour${Math.round(h) === 1 ? "" : "s"} later`;
  return `${Math.round(h / 24)} days later`;
}

export function spreadGraph(r: Rumour, all: Finding[]): SpreadGraph {
  const fs = all.filter((f) => r.findingIds.includes(f.id)).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  if (!fs.length) return { nodes: [], edges: [], platforms: [], path: "", spanMinutes: 0 };
  const t0 = Date.parse(fs[0].publishedAt);
  const nodes: GraphNode[] = fs.map((f) => ({
    id: f.id,
    findingId: f.id,
    platform: f.source,
    at: f.publishedAt,
    t: Math.max(0, (Date.parse(f.publishedAt) - t0) / 60_000),
    label: f.author?.name ?? f.author?.handle ?? f.outlet,
    handle: f.author?.handle,
    avatar: f.author?.avatarCopy ? `/api/monitor/image/${f.author.avatarCopy}` : f.author?.avatar,
    reach: (f.engagement ?? 0) + (f.author?.followers ?? 0) / 20,
    stance: f.stance,
    outlet: f.outlet,
    url: f.url,
    excerpt: (f.title ? `${f.title}. ` : "") + f.text.slice(0, 220),
  }));
  const edges: GraphEdge[] = [];
  const has = new Set<string>();
  const add = (from: string, to: string, kind: EdgeKind, why: string) => {
    const k = `${from}>${to}`;
    if (from === to || has.has(k) || has.has(`${to}>${from}`)) return;
    has.add(k);
    edges.push({ from, to, kind, why });
  };

  const spreading = fs.filter((f) => f.stance !== "debunking");
  const origin = spreading[0] ?? fs[0];
  add("rumour", origin.id, "origin", "Earliest post found");

  for (let i = 0; i < fs.length; i++) {
    const f = fs[i];
    const body = `${f.title ?? ""} ${f.text}`;
    // Links: this post contains an earlier post's address or id.
    for (const g of fs.slice(0, i)) {
      const target = [g.url, g.platformId && g.source === "x" ? `/status/${g.platformId}` : undefined, g.platformId && g.source === "telegram" ? `t.me/${g.platformId}` : undefined].filter(Boolean) as string[];
      if (target.some((u) => body.includes(u.replace(/^https?:\/\//, "")) || body.includes(u))) add(g.id, f.id, "link", `Links to the ${PLATFORM_NAME[g.source] === "news sites" ? "article" : "post"} on ${g.outlet}`);
    }
    if (f.stance === "debunking") {
      add(f.id, "rumour", "debunk", `${f.outlet} corrects it`);
      continue;
    }
    // Copies: the most similar earlier post with near-identical text.
    let best: Finding | undefined;
    let bestS = 0;
    for (const g of fs.slice(0, i)) {
      if (g.stance === "debunking") continue;
      const s = ClaimMatcher.similarity(body, `${g.title ?? ""} ${g.text}`);
      if (s > bestS) { bestS = s; best = g; }
    }
    if (best && bestS >= COPY && !has.has(`${best.id}>${f.id}`)) add(best.id, f.id, "copy", `${Math.round(bestS * 100)}% the same wording as an earlier post on ${best.outlet}`);
    else if (f.id !== origin.id && !edges.some((e) => e.to === f.id)) {
      // Not provably connected: attach to the rumour so it is still shown, as a separate sighting.
      add("rumour", f.id, "origin", "Same claim, no direct link found");
    }
  }
  // Same account on more than one platform.
  const byKey = new Map<string, Finding[]>();
  for (const f of fs) {
    const k = handleKey(f);
    if (k.length >= 3) byKey.set(k, [...(byKey.get(k) ?? []), f]);
  }
  for (const list of byKey.values()) {
    const platforms = new Set(list.map((f) => f.source));
    if (platforms.size < 2) continue;
    for (let i = 1; i < list.length; i++) {
      if (list[i].source === list[i - 1].source) continue;
      const why = `Same account (${list[i].author?.handle ?? list[i].author?.name}) on ${list[i - 1].outlet} and ${list[i].outlet}`;
      const existing = edges.find((e) => (e.from === list[i - 1].id && e.to === list[i].id) || (e.from === list[i].id && e.to === list[i - 1].id));
      // The same account posting on two platforms is the stronger signal; keep the link as detail.
      if (existing) { existing.kind = "account"; existing.why = `${why}, and it links to its own post`; }
      else add(list[i - 1].id, list[i].id, "account", why);
    }
  }

  const platforms = [...new Set(fs.map((f) => f.source))].map((p) => ({ platform: p, count: fs.filter((f) => f.source === p).length, firstAt: fs.find((f) => f.source === p)!.publishedAt }));
  platforms.sort((a, b) => a.firstAt.localeCompare(b.firstAt));
  const steps = platforms.map((p, i) => (i === 0 ? `Started on ${PLATFORM_NAME[p.platform]}` : `reached ${PLATFORM_NAME[p.platform]} ${ago((Date.parse(p.firstAt) - t0) / 60_000)}`));
  const path = steps.length > 1 ? `${steps.slice(0, -1).join(", ")} and ${steps.at(-1)}.` : `${steps[0]}.`;
  const spanMinutes = Math.round((Date.parse(fs.at(-1)!.publishedAt) - t0) / 60_000);
  return { nodes, edges, platforms, path, spanMinutes };
}
