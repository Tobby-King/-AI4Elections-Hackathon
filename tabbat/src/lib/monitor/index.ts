import { db, logAudit, publishFactCheck, simulatedXReply } from "../tabbat";
import { LANGS, type Lang } from "../types";
import { postApprovedToLiveX, xLiveConfig } from "../x-live";
import { publish } from "./bus";
import { draftFor, type DraftRequest } from "./draft";
import { ingest, pruneMonitor, rescoreAll, rid } from "./engine";
import { spreadGraph } from "./graph";
import { alertChannels, wireNotifications } from "./notify";
import { ACTION_LABELS, recommend } from "./recommend";
import { SAMPLE_CAMPAIGN, SAMPLE_TOPIC, sampleCampaignItems, sampleLiveItems, sampleTopicItems } from "./sample";
import { collectNews, collectTelegram, collectX, xSearchReady } from "./sources";
import { loadMonitor, saveMonitor } from "./store";
import { SEVERITY_ORDER, type ActionId, type Draft, type RawItem, type Rumour, type Severity, type SourceKind, type Watchlist } from "./types";

export * from "./types";
export { ACTION_LABELS };

const ACTIONS = Object.keys(ACTION_LABELS) as ActionId[];
const SEVERITIES = SEVERITY_ORDER;

// ---------------------------------------------------------------------------
// Start-up

const g = globalThis as unknown as { __tabbatMonitorReady?: Promise<void>; __tabbatMonitorTimers?: NodeJS.Timeout[] };

/** Seeds the labelled sample watchlists once (unless MONITOR_SAMPLE=off) and wires alert delivery. */
export function ensureMonitor(): Promise<void> {
  wireNotifications();
  g.__tabbatMonitorReady ??= (async () => {
    const st = loadMonitor();
    if (st.watchlists.length || process.env.MONITOR_SAMPLE === "off") return;
    const now = new Date().toISOString();
    const camp: Watchlist = { ...SAMPLE_CAMPAIGN, id: rid("wl"), createdAt: now };
    const topic: Watchlist = { ...SAMPLE_TOPIC, id: rid("wl"), createdAt: now };
    st.watchlists.push(camp, topic);
    saveMonitor();
    await ingest(camp.id, sampleCampaignItems(), "sample");
    await ingest(topic.id, sampleTopicItems(), "sample");
  })();
  return g.__tabbatMonitorReady;
}

// ---------------------------------------------------------------------------
// Watchlists

export interface WatchlistInput {
  name: string;
  kind: "campaign" | "topic";
  terms: string[];
  context?: string[];
  sources?: Partial<Watchlist["sources"]>;
  alertLevel?: Severity;
  active?: boolean;
}

const cleanList = (v: unknown, n: number, len = 80) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean).map((x) => x.slice(0, len)))].slice(0, n) : []);

function validSite(s: string) {
  try {
    const u = new URL(s.replace("{q}", "x"));
    return /^https?:$/.test(u.protocol) && s.includes("{q}");
  } catch {
    return false;
  }
}

export function saveWatchlist(input: WatchlistInput, actor: string, id?: string): Watchlist {
  const st = loadMonitor();
  const name = String(input.name ?? "").trim().slice(0, 80);
  const terms = cleanList(input.terms, 20);
  if (!name) throw new Error("Give the watchlist a name.");
  if (!terms.length) throw new Error("Add at least one name, hashtag or phrase to search for.");
  if (terms.some((t) => t.replace(/^#/, "").length < 3)) throw new Error("Each search term needs at least 3 letters.");
  const sites = cleanList(input.sources?.sites, 10, 300).filter(validSite);
  const base = id ? st.watchlists.find((w) => w.id === id) : undefined;
  if (id && !base) throw new Error("watchlist not found");
  const w: Watchlist = {
    id: base?.id ?? rid("wl"),
    name,
    kind: input.kind === "topic" ? "topic" : "campaign",
    terms,
    context: cleanList(input.context, 10),
    sources: {
      news: input.sources?.news ?? base?.sources.news ?? true,
      x: input.sources?.x ?? base?.sources.x ?? true,
      telegram: cleanList(input.sources?.telegram, 20, 64).map((c) => c.replace(/^https?:\/\/t\.me\/(s\/)?/, "").replace(/^@/, "")).filter((c) => /^[A-Za-z0-9_]{4,64}$/.test(c)),
      sites,
    },
    alertLevel: SEVERITIES.includes(input.alertLevel as Severity) ? (input.alertLevel as Severity) : base?.alertLevel ?? "high",
    active: input.active ?? base?.active ?? true,
    createdAt: base?.createdAt ?? new Date().toISOString(),
    createdBy: base?.createdBy ?? actor,
    sample: base?.sample,
  };
  if (base) Object.assign(base, w);
  else st.watchlists.push(w);
  saveMonitor();
  logAudit(actor, base ? "monitor.watchlist.update" : "monitor.watchlist.create", w.id, `${w.name}: ${w.terms.join(", ")}`);
  publish({ type: "watchlists" });
  return w;
}

export function deleteWatchlist(id: string, actor: string): void {
  const st = loadMonitor();
  const w = st.watchlists.find((x) => x.id === id);
  if (!w) throw new Error("watchlist not found");
  st.watchlists = st.watchlists.filter((x) => x.id !== id);
  st.findings = st.findings.filter((f) => f.watchlistId !== id);
  st.rumours = st.rumours.filter((r) => r.watchlistId !== id);
  st.alerts = st.alerts.filter((a) => a.watchlistId !== id);
  saveMonitor();
  logAudit(actor, "monitor.watchlist.delete", id, w.name);
  publish({ type: "watchlists" });
}

// ---------------------------------------------------------------------------
// Views

export function sourcesStatus() {
  const x = xLiveConfig();
  return {
    news: { ready: true, note: "Major outlets' feeds and Google News" },
    x: { ready: xSearchReady(), note: xSearchReady() ? "Official X search API" : "Add X_BEARER_TOKEN (a paid X API plan includes search)" },
    xReplies: { ready: x.ready && process.env.MONITOR_X_REPLIES === "true", note: x.ready ? (process.env.MONITOR_X_REPLIES === "true" ? "Approved replies are posted on X" : "Set MONITOR_X_REPLIES=true to post approved replies") : "Live X account not connected" },
    telegram: { ready: true, note: "Public channels, no login" },
    browser: { ready: Boolean(process.env.MONITOR_WORKER_SECRET), note: process.env.MONITOR_WORKER_SECRET ? "Browser collector connected" : "Start the browser collector (docs/monitoring.md)" },
    alerts: alertChannels(),
  };
}

export function rumourSummary(r: Rumour) {
  const st = loadMonitor();
  const fs = st.findings.filter((f) => r.findingIds.includes(f.id));
  const live = fs.filter((f) => f.stance !== "debunking");
  const platforms = [...new Set(fs.map((f) => f.source))] as SourceKind[];
  const hour = live.filter((f) => Date.now() - Date.parse(f.publishedAt) < 3_600_000).length;
  return {
    id: r.id,
    watchlistId: r.watchlistId,
    claim: r.claim,
    severity: r.severity,
    score: r.score,
    reasons: r.reasons,
    outcome: r.outcome,
    status: r.status,
    firstSeen: r.firstSeen,
    lastSeen: r.lastSeen,
    posts: live.length,
    debunks: fs.length - live.length,
    lastHour: hour,
    reach: live.reduce((a, f) => a + (f.engagement ?? 0), 0),
    platforms,
    accounts: new Set(live.map((f) => f.author?.handle ?? f.author?.name ?? f.outlet)).size,
    avatars: [...new Map(live.filter((f) => f.author).map((f) => [f.author!.handle ?? f.author!.name, f.author!.avatarCopy ? `/api/monitor/image/${f.author!.avatarCopy}` : f.author!.avatar])).values()].filter(Boolean).slice(0, 4) as string[],
    drafts: r.drafts.length,
    approved: r.drafts.filter((d) => d.status === "approved").length,
    sample: r.sample,
    timeline: bins(live.map((f) => f.publishedAt)),
  };
}

/** Posts per 30-minute slot over the last 6 hours, for sparklines. */
function bins(times: string[]) {
  const out = new Array(12).fill(0);
  const now = Date.now();
  for (const t of times) {
    const i = 11 - Math.floor((now - Date.parse(t)) / 1_800_000);
    if (i >= 0 && i < 12) out[i]++;
  }
  return out;
}

export function overview(watchlistId: string | undefined, actor: string) {
  const st = loadMonitor();
  const lists = st.watchlists;
  const w = watchlistId ? lists.find((x) => x.id === watchlistId) : undefined;
  const rumours = st.rumours
    .filter((r) => (!w || r.watchlistId === w.id) && r.status !== "dismissed")
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.score - a.score || b.lastSeen.localeCompare(a.lastSeen))
    .map(rumourSummary);
  const scoped = st.findings.filter((f) => !w || f.watchlistId === w.id);
  const day = scoped.filter((f) => Date.now() - Date.parse(f.fetchedAt) < 86_400_000);
  const alerts = st.alerts.filter((a) => !w || a.watchlistId === w.id).slice(-30).reverse();
  return {
    watchlists: lists.map((x) => ({ ...x, rumours: st.rumours.filter((r) => r.watchlistId === x.id && r.status !== "dismissed").length, critical: st.rumours.filter((r) => r.watchlistId === x.id && r.status !== "dismissed" && r.severity === "critical").length })),
    selected: w?.id ?? null,
    rumours,
    dismissed: st.rumours.filter((r) => (!w || r.watchlistId === w.id) && r.status === "dismissed").length,
    kpis: {
      critical: rumours.filter((r) => r.severity === "critical").length,
      high: rumours.filter((r) => r.severity === "high").length,
      rumours: rumours.length,
      postsToday: day.length,
      notTracked: day.filter((f) => f.opinion || f.neutral).length,
      platforms: new Set(day.map((f) => f.source)).size,
    },
    alerts: alerts.map((a) => ({ ...a, read: a.readBy.includes(actor) })),
    unread: st.alerts.filter((a) => !a.readBy.includes(actor)).length,
    sources: sourcesStatus(),
    lastRun: st.runs.at(-1) ?? null,
    runs: st.runs.slice(-12).reverse(),
  };
}

export function rumourDetail(id: string, actor: string) {
  const st = loadMonitor();
  const r = st.rumours.find((x) => x.id === id);
  if (!r) throw new Error("rumour not found");
  const w = st.watchlists.find((x) => x.id === r.watchlistId)!;
  const fs = st.findings.filter((f) => r.findingIds.includes(f.id)).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  const fc = r.factCheckId ? db().state.factChecks.find((f) => f.id === r.factCheckId) : undefined;
  // Author details are personal data: every view is logged.
  logAudit(actor, "monitor.rumour.view", r.id, `${fs.filter((f) => f.author).length} accounts`);
  // Who is carrying it, by reach.
  const spreaders = new Map<string, { name?: string; handle?: string; url?: string; avatar?: string; followers?: number; verified?: boolean; kind?: string; platforms: Set<SourceKind>; posts: number; reach: number; first: string; debunker: boolean }>();
  for (const f of fs) {
    if (!f.author) continue;
    const key = (f.author.handle ?? f.author.name ?? f.outlet).toLowerCase();
    const s = spreaders.get(key) ?? { ...f.author, avatar: f.author.avatarCopy ? `/api/monitor/image/${f.author.avatarCopy}` : f.author.avatar, platforms: new Set(), posts: 0, reach: 0, first: f.publishedAt, debunker: f.stance === "debunking" };
    s.platforms.add(f.source);
    s.posts++;
    s.reach += f.engagement ?? 0;
    s.followers = Math.max(s.followers ?? 0, f.author.followers ?? 0) || undefined;
    spreaders.set(key, s);
  }
  return {
    rumour: { ...rumourSummary(r), drafts: r.drafts, note: r.note, factCheckId: r.factCheckId, checkCode: r.checkCode },
    watchlist: { id: w.id, name: w.name, kind: w.kind },
    factCheck: fc ? { id: fc.id, claim: fc.claim, rating: fc.rating, summary: fc.summary.en, source: fc.source.name, publishedAt: fc.publishedAt } : null,
    findings: fs.map((f) => ({ ...f, author: f.author ? { ...f.author, avatar: f.author.avatarCopy ? `/api/monitor/image/${f.author.avatarCopy}` : f.author.avatar } : undefined, media: f.media?.map((m) => ({ ...m, url: m.copy ? `/api/monitor/image/${m.copy}` : m.url, original: m.url })), shot: f.shot ? `/api/monitor/image/${f.shot}` : undefined })),
    spreaders: [...spreaders.values()].map((s) => ({ ...s, platforms: [...s.platforms] })).sort((a, b) => Number(a.debunker) - Number(b.debunker) || b.reach + (b.followers ?? 0) / 20 - (a.reach + (a.followers ?? 0) / 20)),
    graph: spreadGraph(r, st.findings),
    recommendations: recommend(r, st.findings, w, fc),
  };
}

// ---------------------------------------------------------------------------
// Drafting and decisions

export async function createDraft(rumourId: string, input: Partial<DraftRequest>, actor: string): Promise<Draft> {
  const st = loadMonitor();
  const r = st.rumours.find((x) => x.id === rumourId);
  if (!r) throw new Error("rumour not found");
  const w = st.watchlists.find((x) => x.id === r.watchlistId)!;
  const action = ACTIONS.includes(input.action as ActionId) ? (input.action as ActionId) : "custom";
  if (action === "custom" && !input.instructions?.trim() && !input.previous) throw new Error("Describe what you want drafted.");
  const req: DraftRequest = {
    action,
    lang: LANGS.includes(input.lang as Lang) ? (input.lang as Lang) : "en",
    tone: (["neutral", "formal", "warm", "urgent"] as const).find((t) => t === input.tone) ?? "neutral",
    length: (["short", "medium", "long"] as const).find((t) => t === input.length) ?? "short",
    instructions: typeof input.instructions === "string" ? input.instructions.slice(0, 1000) : undefined,
    previous: input.previous?.body ? { title: String(input.previous.title ?? "").slice(0, 200), body: String(input.previous.body).slice(0, 6000) } : undefined,
  };
  const d = await draftFor(r, w, st.findings, req, actor);
  r.drafts.push(d);
  if (r.drafts.length > 30) r.drafts.splice(0, r.drafts.length - 30);
  if (r.status === "new") r.status = "reviewing";
  saveMonitor();
  logAudit(actor, "monitor.draft.create", r.id, `${ACTION_LABELS[action]} (${d.generator})`);
  publish({ type: "rumour", rumourId: r.id, watchlistId: r.watchlistId });
  return d;
}

export function editDraft(rumourId: string, draftId: string, patch: { title?: string; body?: string }, actor: string): Draft {
  const r = loadMonitor().rumours.find((x) => x.id === rumourId);
  const d = r?.drafts.find((x) => x.id === draftId);
  if (!r || !d) throw new Error("draft not found");
  if (d.status === "approved") throw new Error("This draft is already approved. Make a new one to change it.");
  if (typeof patch.body === "string") {
    if (!patch.body.trim()) throw new Error("The draft is empty.");
    d.body = patch.body.slice(0, d.action === "reply-x" ? 280 : 6000);
  }
  if (typeof patch.title === "string") d.title = patch.title.slice(0, 200) || undefined;
  saveMonitor();
  logAudit(actor, "monitor.draft.edit", r.id, d.id);
  return d;
}

/** A person approves a draft. What happens next depends on the action. */
export async function approveDraft(rumourId: string, draftId: string, actor: string, patch?: { title?: string; body?: string }): Promise<Draft> {
  const st = loadMonitor();
  const r = st.rumours.find((x) => x.id === rumourId);
  const d = r?.drafts.find((x) => x.id === draftId);
  if (!r || !d) throw new Error("draft not found");
  if (d.status === "approved") return d;
  if (patch) editDraft(rumourId, draftId, patch, actor);
  const fs = st.findings.filter((f) => r.findingIds.includes(f.id));
  let note = "Approved and saved. Copy it and send it through the right channel.";
  if (d.action === "debunk") {
    const fc = publishFactCheck(actor, {
      claim: r.claim,
      rating: "false",
      summaryEn: d.body,
      lang: fs[0]?.lang ?? "en",
      variants: fs.filter((f) => f.stance !== "debunking").slice(0, 6).map((f) => f.text),
      reply: d.body.split(/(?<=[.!?])\s/)[0]?.slice(0, 200),
    });
    r.factCheckId = fc.id;
    note = "Published as a fact-check. Every future copy, on every channel, now gets this answer automatically.";
  } else if (d.action === "reply-x" || d.action === "share-factcheck") {
    const xs = fs.filter((f) => f.source === "x" && f.stance !== "debunking" && f.platformId);
    const live = xs.filter((f) => !f.sample);
    if (xs.length && xs.every((f) => f.sample)) {
      simulatedXReply(d.body, actor);
      note = `Posted on the simulated X feed (sample data). With live X connected it would reply under ${xs.length} posts.`;
    } else if (live.length && xLiveConfig().ready && process.env.MONITOR_X_REPLIES === "true") {
      await postApprovedToLiveX(live.slice(0, 10).map((f) => f.platformId!), d.body, actor);
      note = `Replied under ${Math.min(10, live.length)} posts on X.`;
    } else {
      note = "Approved. Posting replies on X is off, so copy the text and post it from your account.";
    }
  }
  d.status = "approved";
  d.approvedAt = new Date().toISOString();
  d.outcomeNote = note;
  r.status = "actioned";
  saveMonitor();
  logAudit(actor, "monitor.draft.approve", r.id, `${ACTION_LABELS[d.action]}: ${note}`);
  publish({ type: "rumour", rumourId: r.id, watchlistId: r.watchlistId });
  return d;
}

export function setRumourStatus(rumourId: string, status: Rumour["status"], note: string | undefined, actor: string): void {
  const r = loadMonitor().rumours.find((x) => x.id === rumourId);
  if (!r) throw new Error("rumour not found");
  if (!["new", "reviewing", "actioned", "dismissed"].includes(status)) throw new Error("unknown status");
  r.status = status;
  r.note = note?.slice(0, 300) || r.note;
  saveMonitor();
  logAudit(actor, `monitor.rumour.${status}`, r.id, note);
  publish({ type: "rumour", rumourId: r.id, watchlistId: r.watchlistId });
}

export function unreadAlerts(actor: string) {
  const st = loadMonitor();
  const un = st.alerts.filter((a) => !a.readBy.includes(actor));
  return { count: un.length, critical: un.filter((a) => a.severity === "critical").length };
}

export function markAlertsRead(ids: string[] | "all", actor: string): number {
  const st = loadMonitor();
  let n = 0;
  for (const a of st.alerts) if ((ids === "all" || ids.includes(a.id)) && !a.readBy.includes(actor)) { a.readBy.push(actor); n++; }
  saveMonitor();
  return n;
}

// ---------------------------------------------------------------------------
// Collection runs

let running: Promise<{ added: number; errors: string[] }> | null = null;
let liveTick = 0;

/** Runs the server-side collectors for active watchlists. Browser collection is requested from the worker. */
export function runCollectors(watchlistId?: string): Promise<{ added: number; errors: string[] }> {
  if (running) return running;
  running = (async () => {
    await ensureMonitor();
    const st = loadMonitor();
    st.runRequestedAt = new Date().toISOString();
    publish({ type: "run", status: "started" });
    const errors: string[] = [];
    let added = 0;
    for (const w of st.watchlists.filter((x) => x.active && (!watchlistId || x.id === watchlistId))) {
      const batches: { source: SourceKind; items: RawItem[] }[] = [];
      if (w.sample) {
        // Sample watchlists receive a sample post now and then, so live updates can be seen.
        if (w.kind === "campaign" && process.env.MONITOR_SAMPLE_LIVE !== "off") batches.push({ source: "sample", items: sampleLiveItems(liveTick++) });
      } else {
        const jobs = await Promise.all([w.sources.news ? collectNews(w) : null, w.sources.x ? collectX(w) : null, w.sources.telegram.length ? collectTelegram(w) : null]);
        const kinds: SourceKind[] = ["news", "x", "telegram"];
        jobs.forEach((j, i) => {
          if (!j) return;
          errors.push(...j.errors.filter((e) => !(kinds[i] === "x" && e.includes("not configured"))));
          batches.push({ source: kinds[i], items: j.items });
        });
      }
      for (const b of batches) {
        if (!b.items.length) continue;
        try {
          added += (await ingest(w.id, b.items, `collector:${b.source}`)).added;
        } catch (e) {
          errors.push(`${w.name}: ${(e as Error).message}`);
        }
      }
    }
    rescoreAll();
    pruneMonitor();
    if (errors.length) {
      st.runs.push({ at: new Date().toISOString(), source: "news", fetched: 0, added: 0, ok: false, detail: errors.slice(0, 4).join("; ").slice(0, 400) });
      saveMonitor();
    }
    publish({ type: "run", status: "finished", detail: `${added} new` });
    return { added, errors };
  })().finally(() => {
    running = null;
  });
  return running;
}

/** What the browser collector should search. */
export function workerJobs() {
  const st = loadMonitor();
  return {
    runRequestedAt: st.runRequestedAt ?? null,
    intervalMinutes: Number(process.env.MONITOR_INTERVAL_MINUTES ?? 10),
    watchlists: st.watchlists.filter((w) => w.active && !w.sample && w.sources.sites.length).map((w) => ({ id: w.id, terms: w.terms, sites: w.sources.sites })),
  };
}

/** Schedules collection in the server process. Started once from instrumentation. */
export function startMonitorScheduler(): void {
  if (g.__tabbatMonitorTimers || process.env.MONITOR_SCHEDULER === "off") return;
  const every = Math.max(2, Number(process.env.MONITOR_INTERVAL_MINUTES ?? 10)) * 60_000;
  const sampleEvery = Math.max(15, Number(process.env.MONITOR_SAMPLE_LIVE_SECONDS ?? 75)) * 1000;
  g.__tabbatMonitorTimers = [
    setInterval(() => void runCollectors().catch(() => undefined), every),
    // Demo: a new sample post on the sample campaign at a gentle pace.
    setInterval(() => {
      const st = loadMonitor();
      const w = st.watchlists.find((x) => x.sample && x.kind === "campaign" && x.active);
      if (!w || process.env.MONITOR_SAMPLE_LIVE === "off") return;
      void ingest(w.id, sampleLiveItems(liveTick++), "sample").catch(() => undefined);
    }, sampleEvery),
  ];
  for (const t of g.__tabbatMonitorTimers) t.unref?.();
  void ensureMonitor();
}
