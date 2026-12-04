import { createHash, randomBytes } from "node:crypto";
import { neutralClaim } from "../debunk";
import { identifyLanguage } from "../langid";
import { ClaimMatcher } from "../matcher";
import { MAX_MESSAGE } from "../message";
import { normalize } from "../normalize";
import { redact, verify } from "../tabbat";
import type { Outcome } from "../types";
import { publish } from "./bus";
import { cleanMedia, copyImage, deletePictures, saveShot, sweepPictures } from "./images";
import { isVotingProcess } from "./safety";
import { loadMonitor, saveMonitor } from "./store";
import { atLeast, type Finding, type RawItem, type Rumour, type Severity, type Stance, type Watchlist } from "./types";

export const rid = (p: string) => `${p}_${randomBytes(5).toString("base64url")}`;

// ---------------------------------------------------------------------------
// Matching a post to a watchlist

const compact = (s: string) => normalize(s).replace(/\s+/g, "");

/** Terms of the watchlist this text mentions. Hashtags and spacing variants count. */
export function matchTerms(w: Pick<Watchlist, "terms" | "context">, text: string): string[] {
  const n = ` ${normalize(text)} `;
  const c = compact(text);
  const hit = w.terms.filter((t) => {
    const nt = normalize(t.replace(/^#/, ""));
    if (!nt) return false;
    return n.includes(` ${nt} `) || (nt.length >= 6 && c.includes(nt.replace(/\s+/g, "")));
  });
  if (!hit.length) return [];
  if (w.context.length && !w.context.some((x) => n.includes(` ${normalize(x)} `))) return [];
  return hit;
}

// ---------------------------------------------------------------------------
// What a post is doing with the claim

const DEBUNK = /\b(fake|false|untrue|not true|no truth|hoax|debunk\w*|disclaim\w*|den(y|ies|ied)|refut\w*|fact-?check\w*|misleading|dismiss(es|ed)? (the )?(rumou?r|report|claim)s?|clarif(y|ies|ied|ication)|is not real|did not|has not|never said)\b/i;
const OPINION = /\b(i think|i feel|i believe|in my (opinion|view)|imo|i (don'?t|do not) (like|trust|support)|i (love|hate|support|prefer|like)|my candidate|(best|worst|better) candidate|vote (for|against)|we move|god (bless|help|go)|she no (fit|try)|he no (fit|try))\b/i;
const HARD_CLAIM = /\b(withdr[ae]wn?|withdraws|arrested|detained|died|dead|disqualified|banned|relocated|moved|postponed|shifted|cancel+ed|suspended|paid|paying|bribe[sd]?|sharing money|announced|confirmed|resigned|defected|endorsed|collapsed|attack(ed)?|rigg(ed|ing)|snatch(ed|ing))\b/i;
const SUPPRESSION = /\b(stay (at )?home|don'?t (come|go) out|no (go|come) vote|no comot|election (is )?(postponed|cancel+ed|shifted)|polling units? (moved|relocated|closed)|withdr[ae]wn?|disqualified|stepped down|curfew)\b/i;
const INCITEMENT = /\b(attack|kill|burn|guns?|bomb|machete|fight them|chase them|violence|thugs?|snatch(ed|ing)? ballot)\b/i;
const VOTE_BUYING = /\b(paid|paying|pay voters|bribe|sharing money|vote buying|₦\s?\d|n\d{3,}|\d{1,3}(,\d{3})+ naira|\d+k naira)\b/i;

export function stanceOf(item: Pick<RawItem, "source" | "text" | "title">): Stance {
  const t = `${item.title ?? ""} ${item.text}`;
  if (DEBUNK.test(t)) return "debunking";
  // Articles (news, or web pages with a headline) report; posts spread.
  return item.source === "news" || (item.source === "web" && item.title) ? "reporting" : "spreading";
}

export function isOpinion(text: string): boolean {
  return OPINION.test(text) && !HARD_CLAIM.test(text) && !SUPPRESSION.test(text) && !INCITEMENT.test(text) && !/\d/.test(text.replace(/#\w+/g, ""));
}

// ---------------------------------------------------------------------------
// Severity: how much harm a rumour could do now. Every point has a reason.

const RANK: Outcome[] = ["altered", "outdated", "factcheck", "unverified", "verified"];

export function scoreRumour(r: Rumour, findings: Finding[], now = Date.now()): { score: number; severity: Severity; reasons: string[] } {
  const mine = findings.filter((f) => r.findingIds.includes(f.id));
  const live = mine.filter((f) => f.stance !== "debunking");
  const reasons: string[] = [];
  let s = 0;
  const add = (pts: number, why: string) => {
    if (pts <= 0) return;
    s += pts;
    reasons.push(why);
  };
  const risk = Math.max(0, ...mine.map((f) => f.risk));
  s += risk * 35;
  if (risk >= 0.7) reasons.push("Voting-logistics or urgent claim");
  if (r.outcome === "altered") add(30, "Altered copy of a signed official notice");
  else if (r.outcome === "outdated") add(12, "Old official notice reshared as if current");
  else if (r.outcome === "factcheck") add(12, "Known false claim resurfacing");
  const all = mine.map((f) => `${f.title ?? ""} ${f.text}`).join(" \n ");
  if (SUPPRESSION.test(all)) add(15, "Could stop people from voting");
  if (INCITEMENT.test(all)) add(20, "Mentions violence");
  if (VOTE_BUYING.test(all)) add(8, "Alleges vote buying");
  const n = live.length;
  add(Math.min(20, Math.round(6 * Math.log2(Math.max(1, n)))), `${n} posts or articles carrying it`);
  const lastHour = live.filter((f) => now - Date.parse(f.publishedAt) < 3_600_000).length;
  if (lastHour >= 3) add(10, `${lastHour} in the last hour`);
  const eng = live.reduce((a, f) => a + (f.engagement ?? 0), 0);
  add(Math.min(10, Math.round(Math.log10(eng + 1) * 4)), `About ${eng.toLocaleString("en-NG")} interactions`);
  const majors = [...new Set(live.filter((f) => f.major).map((f) => f.outlet))];
  if (majors.length) add(12, `Carried by ${majors.slice(0, 2).join(" and ")}`);
  const kinds = new Set(live.map((f) => f.source));
  if (kinds.size >= 2) add(6, `On ${kinds.size} kinds of platform`);
  if (!live.length) {
    s = Math.min(s, 30);
    reasons.unshift("Only debunks found so far");
  }
  const score = Math.max(0, Math.min(100, Math.round(s)));
  const severity: Severity = score >= 75 ? "critical" : score >= 55 ? "high" : score >= 35 ? "medium" : "low";
  return { score, severity, reasons: [...new Set(reasons)].slice(0, 6) };
}

// ---------------------------------------------------------------------------
// Ingest

const MAX_FINDINGS = 5000;
/** Most characters of one post kept for staff to read. Anything this long is never checked automatically. */
export const MAX_KEPT = 20_000;

function fingerprint(w: string, item: RawItem) {
  return createHash("sha256").update(`${w}|${item.url ?? ""}|${normalize(item.text).slice(0, 400)}`).digest("base64url").slice(0, 22);
}

export interface IngestReport {
  fetched: number;
  added: number;
  rumoursTouched: string[];
  newAlerts: string[];
}

/** Checks each item with Tabbat's pipeline, groups claims into rumours, rescores them and raises alerts. */
export async function ingest(watchlistId: string, items: RawItem[], actor = "collector"): Promise<IngestReport> {
  const st = loadMonitor();
  const w = st.watchlists.find((x) => x.id === watchlistId);
  if (!w) throw new Error("watchlist not found");
  const seen = new Set(st.findings.filter((f) => f.watchlistId === w.id).map((f) => f.id));
  const touched = new Set<string>();
  const copies: Finding[] = [];
  let added = 0;
  for (const item of items.slice(0, 200)) {
    // Never cut before checking: the cut-off part could change the answer.
    const whole = String(item.text ?? "").replace(/\s+/g, " ").trim();
    const text = whole.slice(0, MAX_KEPT);
    if (text.length < 12) continue;
    const id = `f_${fingerprint(w.id, { ...item, text })}`;
    if (seen.has(id)) continue;
    if (!isVotingProcess(`${item.title ?? ""} ${text}`)) continue;
    const terms = matchTerms(w, `${item.title ?? ""} ${text}`);
    if (!terms.length) continue;
    seen.add(id);
    const checked = item.title && item.source === "news" ? `${item.title}. ${whole}` : whole;
    // Too long to read completely: kept for staff to read, but not checked automatically.
    const tooLong = checked.length > MAX_MESSAGE;
    const r = tooLong ? null : await verify(checked, { channel: "api", enqueue: false, rerender: {} });
    const f: Finding = {
      id,
      watchlistId: w.id,
      source: item.source,
      outlet: String(item.outlet).slice(0, 80),
      major: item.major,
      url: item.url && /^https?:\/\//.test(item.url) ? item.url.slice(0, 500) : undefined,
      title: item.title ? redact(item.title).slice(0, 200) : undefined,
      text: redact(text),
      lang: identifyLanguage(text).lang,
      publishedAt: item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt)) ? new Date(item.publishedAt).toISOString() : new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      engagement: typeof item.engagement === "number" ? Math.max(0, Math.round(item.engagement)) : undefined,
      platformId: typeof item.platformId === "string" ? item.platformId.slice(0, 64) : undefined,
      shot: item.shot && /^[A-Za-z0-9+/=]{100,}$/.test(item.shot) ? saveShot(item.shot) : undefined,
      media: cleanMedia(item.media),
      stance: stanceOf({ ...item, text }),
      outcome: r?.outcome ?? "unverified",
      checkCode: r?.checkCode,
      factCheckId: r?.factCheck?.id,
      risk: r ? r.triage?.score ?? (r.outcome === "altered" ? 0.9 : r.outcome === "verified" ? 0 : 0.5) : 0.5,
      matchedTerms: terms,
      opinion: !tooLong && r?.outcome === "unverified" && isOpinion(text),
      ...(tooLong ? { tooLong: true, ...(whole.length > MAX_KEPT ? { cut: true } : {}) } : {}),
      sample: item.sample,
    };
    st.findings.push(f);
    added++;
    copies.push(f);
    // Genuine signed notices, opinions and ordinary coverage are not rumours.
    const body = `${f.title ?? ""} ${f.text}`;
    const risky = f.outcome !== "unverified" || f.risk >= 0.6 || HARD_CLAIM.test(body) || SUPPRESSION.test(body) || INCITEMENT.test(body) || VOTE_BUYING.test(body);
    const linked = st.findings.some((x) => x.rumourId && x.watchlistId === w.id && linksTo(body, x));
    if (!f.opinion && !risky && !linked && f.stance !== "debunking") f.neutral = true;
    if (f.outcome === "verified" || f.opinion || f.neutral) continue;
    const rumour = attach(w, f);
    touched.add(rumour.id);
  }
  const newAlerts: string[] = [];
  for (const id of touched) {
    const r = st.rumours.find((x) => x.id === id)!;
    const before = r.severity;
    Object.assign(r, scoreRumour(r, st.findings));
    const a = maybeAlert(w, r, before);
    if (a) newAlerts.push(a);
  }
  if (st.findings.length > MAX_FINDINGS) deletePictures(st.findings.splice(0, st.findings.length - MAX_FINDINGS), st.findings);
  st.runs.push({ at: new Date().toISOString(), watchlistId: w.id, source: items[0]?.source ?? "web", fetched: items.length, added, ok: true, detail: actor });
  if (st.runs.length > 300) st.runs.splice(0, st.runs.length - 300);
  saveMonitor();
  if (added) publish({ type: "findings", watchlistId: w.id, added, rumours: [...touched] });
  // Evidence copies of post images, in the background.
  void keepCopies(copies.filter((f) => f.rumourId));
  return { fetched: items.length, added, rumoursTouched: [...touched], newAlerts };
}

const JOIN = 0.42;

/** True when `text` contains the address or platform id of post `x`. */
export function linksTo(text: string, x: Pick<Finding, "url" | "platformId" | "source">): boolean {
  const refs = [x.url?.replace(/^https?:\/\/(www\.)?/, ""), x.platformId && x.source === "x" ? `/status/${x.platformId}` : undefined, x.platformId && x.source === "telegram" ? `t.me/${x.platformId}` : undefined];
  return refs.some((r) => r && r.length > 8 && text.includes(r));
}

function attach(w: Watchlist, f: Finding): Rumour {
  const st = loadMonitor();
  const recent = st.rumours.filter((r) => r.watchlistId === w.id && r.status !== "dismissed" && Date.now() - Date.parse(r.lastSeen) < 14 * 86_400_000);
  // Compare the opening only: articles share boilerplate further down.
  const head = (x: Pick<Finding, "title" | "text">) => `${x.title ?? ""} ${x.text.slice(0, 400)}`;
  const text = `${f.title ?? ""} ${f.text}`;
  let best: Rumour | undefined;
  let bestScore = 0;
  // A post that links to a post already in a rumour belongs to that rumour.
  const linked = st.findings.find((x) => x.rumourId && x.watchlistId === w.id && linksTo(text, x));
  const viaLink = linked && recent.find((r) => r.id === linked.rumourId);
  if (viaLink) { best = viaLink; bestScore = 1; }
  for (const r of viaLink ? [] : recent) {
    if (f.factCheckId && r.factCheckId === f.factCheckId) { best = r; bestScore = 1; break; }
    if (f.outcome === "altered" && r.outcome === "altered" && f.checkCode && r.checkCode === f.checkCode) { best = r; bestScore = 1; break; }
    const sample = st.findings.filter((x) => r.findingIds.includes(x.id)).slice(0, 5);
    const s = Math.max(ClaimMatcher.similarity(head(f), r.claim), ...sample.map((x) => ClaimMatcher.similarity(head(f), head(x))));
    if (s > bestScore) { best = r; bestScore = s; }
  }
  const at = f.publishedAt;
  if (best && bestScore >= JOIN) {
    best.findingIds.push(f.id);
    if (at > best.lastSeen) best.lastSeen = at;
    if (at < best.firstSeen) best.firstSeen = at;
    if (RANK.indexOf(f.outcome) < RANK.indexOf(best.outcome)) best.outcome = f.outcome;
    best.factCheckId ??= f.factCheckId;
    best.checkCode ??= f.checkCode;
    if (best.status === "actioned" && f.stance !== "debunking") best.status = "reviewing";
    f.rumourId = best.id;
    return best;
  }
  const r: Rumour = {
    id: rid("rm"),
    watchlistId: w.id,
    // Articles: the headline states the claim; the body has bylines and boilerplate.
    claim: neutralClaim(f.title && (f.stance === "debunking" || f.source === "news" || f.source === "web") ? f.title : f.text),
    findingIds: [f.id],
    firstSeen: at,
    lastSeen: at,
    severity: "low",
    score: 0,
    reasons: [],
    outcome: f.outcome,
    factCheckId: f.factCheckId,
    checkCode: f.checkCode,
    status: "new",
    drafts: [],
    sample: f.sample,
  };
  st.rumours.push(r);
  f.rumourId = r.id;
  return r;
}

// Alerts are created here; delivery to outside channels is in notify.ts.
type Deliver = (alertId: string) => void;
let deliver: Deliver = () => undefined;
export function onAlert(fn: Deliver) {
  deliver = fn;
}

function maybeAlert(w: Watchlist, r: Rumour, before: Severity): string | null {
  const st = loadMonitor();
  if (!w.active || r.status === "dismissed" || !atLeast(r.severity, w.alertLevel)) return null;
  // One alert per rumour per level; a new one only when it gets worse.
  const already = st.alerts.filter((a) => a.rumourId === r.id);
  if (already.some((a) => atLeast(a.severity, r.severity))) return null;
  if (already.length && before === r.severity) return null;
  const label = r.severity === "critical" ? "Critical rumour" : r.severity === "high" ? "High-risk rumour" : "Rumour";
  const a = {
    id: rid("al"),
    rumourId: r.id,
    watchlistId: w.id,
    severity: r.severity,
    title: `${label}: ${w.name}`,
    body: `${r.claim} ${r.reasons.slice(0, 2).join(". ")}.`,
    at: new Date().toISOString(),
    readBy: [],
    deliveries: [{ channel: "in-app" as const, ok: true }],
  };
  st.alerts.push(a);
  if (st.alerts.length > 500) st.alerts.splice(0, st.alerts.length - 500);
  deliver(a.id);
  publish({ type: "alert", alertId: a.id, rumourId: r.id, severity: a.severity, title: a.title, body: a.body });
  return a.id;
}

/** Rescore everything (spread decays as time passes). */
export function rescoreAll(): void {
  const st = loadMonitor();
  for (const r of st.rumours) if (r.status !== "dismissed") Object.assign(r, scoreRumour(r, st.findings));
  saveMonitor();
}

/** Drops findings past retention and rumours left with nothing. */
export function pruneMonitor(now = Date.now()): void {
  const st = loadMonitor();
  const n = Number(process.env.MONITOR_RETENTION_DAYS || 30);
  // A bad setting means 30 days, never "delete everything".
  const days = Number.isFinite(n) && n > 0 ? n : 30;
  const cutoff = now - days * 86_400_000;
  const keep = new Set(st.findings.filter((f) => Date.parse(f.fetchedAt) >= cutoff).map((f) => f.id));
  const gone = st.findings.filter((f) => !keep.has(f.id));
  st.findings = st.findings.filter((f) => keep.has(f.id));
  deletePictures(gone, st.findings);
  sweepPictures(st.findings);
  for (const r of st.rumours) r.findingIds = r.findingIds.filter((id) => keep.has(id));
  st.rumours = st.rumours.filter((r) => r.findingIds.length || r.drafts.some((d) => d.status === "approved"));
  saveMonitor();
}

async function keepCopies(list: Finding[]) {
  let changed = false;
  for (const f of list.slice(0, 60)) {
    for (const m of f.media ?? []) {
      if (m.kind !== "video" && !m.copy) {
        const c = await copyImage(m.url);
        if (!c) continue;
        m.copy = c;
        changed = true;
        // The post may have been deleted while its picture was loading.
        const now = loadMonitor().findings;
        if (!now.includes(f)) deletePictures([f], now);
      }
    }
  }
  if (changed) saveMonitor();
}
