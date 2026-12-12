/**
 * Generative dashboard. A person asks a question; a planner picks which
 * widgets answer it; the server computes every number.
 *
 * Hallucination guard rails:
 *  - The planner (Tabbat's own model, or the built-in rules) only ever picks
 *    from a fixed catalogue of datasets, dimensions and widget kinds. It never
 *    sees any data and never writes a number.
 *  - Plans are validated and repaired here before use.
 *  - The planner's one-line summary may not contain digits.
 *  - Counts of checked messages below MIN_GROUP are hidden, and so is any
 *    number that would give a hidden one away (small-groups.ts).
 */
import Anthropic from "@anthropic-ai/sdk";
import { ensureDemoTraffic, hasDemoTraffic } from "./demo-traffic";
import { completedArrayItems, completedString, llmJson, llmJsonStream, modelAvailable } from "./llm";
import { scopeOf, type ScopeReply } from "./scope";
import { messageStatus } from "./registry";
import { model as triageModel } from "./triage";
import { ANY, safeCounts } from "./small-groups";
import * as T from "./tabbat";
import { whatsappConfig } from "./whatsapp";
import { xLiveStatus } from "./x-live";
import { LANG_NAMES, type Channel, type Lang, type Outcome } from "./types";

// ---------------------------------------------------------------------------
// Catalogue

export const DATASETS = ["checks", "queue", "registry", "factchecks", "trends", "evaluation", "connections", "chain"] as const;
export type Dataset = (typeof DATASETS)[number];
export const KINDS = ["kpi", "bar", "matrix", "list", "stats", "status"] as const;
export type Kind = (typeof KINDS)[number];
export const DIMS = ["outcome", "channel", "lang", "status", "region", "risk", "issuer", "rating", "origin"] as const;
export type Dim = (typeof DIMS)[number];

const ALLOWED_DIMS: Record<Dataset, Dim[]> = {
  checks: ["outcome", "channel", "lang"],
  queue: ["status", "region", "lang", "risk", "channel"],
  registry: ["issuer", "status"],
  factchecks: ["rating", "origin"],
  trends: [],
  evaluation: [],
  connections: [],
  chain: [],
};

const OUTCOMES: Outcome[] = ["verified", "altered", "outdated", "factcheck", "unverified"];
const CHANNELS: Channel[] = ["web", "whatsapp", "telegram", "sms", "ussd", "x"];
const LANGS_ORDER: Lang[] = ["en", "pcm", "ha", "yo", "ig"];

const LABELS: Record<string, Record<string, string>> = {
  outcome: { verified: "Verified", altered: "Altered", outdated: "Outdated", factcheck: "Fact-checked", unverified: "To fact-checkers" },
  channel: { web: "Web chat", whatsapp: "WhatsApp", telegram: "Telegram", sms: "SMS", ussd: "USSD", x: "X", api: "API" },
  lang: LANG_NAMES,
  status: { open: "Open", resolved: "Published", dismissed: "Dismissed", current: "Current", expired: "Expired", superseded: "Superseded", revoked: "Revoked", "not-yet-valid": "Not yet valid" },
  risk: { high: "High risk (70+)", medium: "Medium (40–69)", low: "Low (under 40)" },
  rating: { false: "False", misleading: "Misleading", "missing-context": "Missing context", true: "True" },
  origin: { seed: "Demo archive (invented)", public: "Public fact-checkers", queue: "From the review queue" },
};
const ORDER: Partial<Record<Dim, string[]>> = { outcome: OUTCOMES, channel: CHANNELS, lang: LANGS_ORDER, risk: ["high", "medium", "low"], status: ["open", "resolved", "dismissed", "current", "expired", "superseded", "revoked", "not-yet-valid"] };

export interface WidgetPlan {
  kind: Kind;
  title: string;
  dataset: Dataset;
  groupBy: Dim[];
  outcome: Outcome | "any";
  channel: Channel | "any";
  lang: Lang | "any";
}

export interface AnswerPlan {
  title: string;
  summary: string;
  widgets: WidgetPlan[];
}

// ---------------------------------------------------------------------------
// Validation and repair

export function normalizePlan(w: Partial<WidgetPlan>): WidgetPlan | null {
  const dataset = DATASETS.includes(w.dataset as Dataset) ? (w.dataset as Dataset) : null;
  if (!dataset) return null;
  const groupBy = [...new Set((w.groupBy ?? []).filter((d) => ALLOWED_DIMS[dataset].includes(d as Dim)))].slice(0, 2) as Dim[];
  const outcome = OUTCOMES.includes(w.outcome as Outcome) && dataset === "checks" ? (w.outcome as Outcome) : "any";
  const channel = CHANNELS.includes(w.channel as Channel) && dataset === "checks" ? (w.channel as Channel) : "any";
  const lang = LANGS_ORDER.includes(w.lang as Lang) && (dataset === "checks" || dataset === "queue") ? (w.lang as Lang) : "any";
  let kind: Kind;
  if (dataset === "trends") kind = "list";
  else if (dataset === "evaluation") kind = "stats";
  else if (dataset === "connections" || dataset === "chain") kind = "status";
  else kind = groupBy.length === 0 ? "kpi" : groupBy.length === 1 ? "bar" : "matrix";
  const title = String(w.title ?? "").replace(/\s+/g, " ").trim().slice(0, 70) || defaultTitle({ kind, dataset, groupBy, outcome, channel, lang, title: "" });
  return { kind, title, dataset, groupBy, outcome, channel, lang };
}

const OUTCOME_NOUN: Record<string, string> = { verified: "Verified messages", altered: "Altered messages", outdated: "Outdated notices", factcheck: "Fact-checked rumours", unverified: "Unverified messages" };

function defaultTitle(w: WidgetPlan): string {
  let base = { checks: "Messages checked", queue: "Review queue", registry: "Signed notices", factchecks: "Published fact-checks", trends: "Claims spreading now", evaluation: "Measured performance", connections: "Connections", chain: "Registry integrity" }[w.dataset];
  if (w.dataset === "checks" && w.outcome !== "any") base = OUTCOME_NOUN[w.outcome];
  if (w.dataset === "queue" && w.groupBy.length && !w.groupBy.includes("status")) base = "Open claims";
  const by = w.groupBy.map((d) => ({ outcome: "answer", channel: "channel", lang: "language", status: "status", region: "state", risk: "risk", issuer: "issuer", rating: "rating", origin: "source" })[d]).join(" and ");
  const where = [w.lang !== "any" ? `in ${LANG_NAMES[w.lang]}` : "", w.channel !== "any" ? `via ${LABELS.channel[w.channel]}` : ""].filter(Boolean).join(" ");
  return [base, by ? `by ${by}` : "", where].filter(Boolean).join(" ");
}

// ---------------------------------------------------------------------------
// Computing data (the only place numbers come from)

export interface Row {
  key: string;
  label: string;
  value: number | null;
}

export interface ResolvedWidget extends WidgetPlan {
  id: string;
  subtitle: string;
  value?: number | null;
  rows?: Row[];
  total?: number;
  matrix?: { rows: { key: string; label: string }[]; cols: { key: string; label: string }[]; cells: (number | null)[][] };
  items?: { title: string; detail: string; badge?: string }[];
  stats?: { label: string; value: string; foot?: string }[];
  statuses?: { label: string; ok: boolean; note: string }[];
  suppressed?: boolean;
}

const MIN = T.MIN_GROUP;
const label = (dim: Dim, key: string) => LABELS[dim]?.[key] ?? key;

function sortKeys(dim: Dim, keys: string[], counts: Map<string, number>): string[] {
  const order = ORDER[dim];
  if (order) return [...order.filter((x) => keys.includes(x)), ...keys.filter((x) => !order.includes(x))];
  return keys.sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
}

type Rec = Record<string, string>;

const HIDDEN_NOTE = "some numbers hidden to protect groups under 5";

/** The numbers the public transparency page shows, so the choice here is made around them. */
export function transparencyShows(): string[][] {
  const c = T.transparency().checks as { byOutcome: Record<string, number | null>; byChannel: Record<string, number | null>; byLang: Record<string, number | null>; total: number; totalHidden?: boolean };
  const out: string[][] = c.totalHidden || !c.total ? [] : [[ANY, ANY, ANY]];
  [c.byOutcome, c.byChannel, c.byLang].forEach((rec, d) => {
    for (const [k, v] of Object.entries(rec ?? {})) if (typeof v === "number") out.push([d === 0 ? k : ANY, d === 1 ? k : ANY, d === 2 ? k : ANY]);
  });
  return out;
}

/** Safe counts of checked messages, the same for every view on every page. */
const checkCounts = () => safeCounts(T.db().state.metrics, MIN, transparencyShows());

function records(w: WidgetPlan): { recs: { r: Rec; n: number }[]; subtitle: string } {
  const db = T.db();
  switch (w.dataset) {
    case "checks": {
      const recs = Object.entries(db.state.metrics).map(([key, n]) => {
        const [outcome, channel, lang] = key.split("|");
        return { r: { outcome, channel, lang }, n };
      });
      return { recs, subtitle: `All time${hasDemoTraffic() ? " · includes synthetic demo traffic" : ""} · ${HIDDEN_NOTE}` };
    }
    case "queue": {
      // Without a status grouping, "the queue" means what still waits for a person.
      const byStatus = w.groupBy.includes("status");
      const recs = db.state.queue.filter((q) => byStatus || q.status === "open").flatMap((q) => {
        const risk = q.score >= 0.7 ? "high" : q.score >= 0.4 ? "medium" : "low";
        return q.channels.map((channel, i) => ({ r: { status: q.status, region: q.region ?? "Not stated", lang: q.lang, risk, channel }, n: w.groupBy.includes("channel") || i === 0 ? 1 : 0 }));
      });
      return { recs, subtitle: byStatus ? "All tickets, open and closed" : "Open, waiting for a person" };
    }
    case "registry": {
      const idx = T.index();
      const recs = [...idx.messages.values()].map((m) => ({ r: { issuer: idx.issuers.get(m.issuerId)?.shortName ?? m.issuerId, status: messageStatus(m, idx) }, n: 1 }));
      return { recs, subtitle: "Public registry of signed messages" };
    }
    case "factchecks": {
      const recs = db.state.factChecks.map((f) => ({ r: { rating: f.rating, origin: f.origin }, n: 1 }));
      return { recs, subtitle: "Published verdicts in the archive" };
    }
    default:
      return { recs: [], subtitle: "" };
  }
}

function filterRecs(w: WidgetPlan, recs: { r: Rec; n: number }[]) {
  return recs.filter(({ r }) => (w.outcome === "any" || r.outcome === w.outcome) && (w.channel === "any" || r.channel === w.channel) && (w.lang === "any" || r.lang === w.lang));
}

function filterNote(w: WidgetPlan): string {
  const parts = [w.outcome !== "any" ? label("outcome", w.outcome) : "", w.channel !== "any" ? `via ${label("channel", w.channel)}` : "", w.lang !== "any" ? `in ${label("lang", w.lang)}` : ""].filter(Boolean);
  return parts.length ? `Only: ${parts.join(", ")} · ` : "";
}

let idSeq = 0;

export function resolveWidget(plan: WidgetPlan): ResolvedWidget {
  const id = `w${Date.now().toString(36)}${(idSeq++).toString(36)}`;
  const base = { ...plan, id };

  if (plan.dataset === "trends") {
    const tr = T.trends();
    return { ...base, subtitle: "Three or more reports in the last hour · tracks claims, never people", items: tr.slice(0, 6).map((t) => ({ title: t.region ? `Spreading in ${t.region}` : "Spreading nationwide", detail: `${t.lastHour} reports in the last hour, ${t.copies} in total`, badge: t.ticket })) };
  }
  if (plan.dataset === "evaluation") {
    const ev = T.evaluationSummary();
    const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
    return {
      ...base,
      subtitle: ev ? `Synthetic test sets · ${ev.generatedAt.slice(0, 10)}` : "Run npm run eval to measure",
      stats: ev
        ? [
            { label: "Forwarded notices still matched", value: pct(ev.normalisation) },
            { label: "Tampered notices caught", value: pct(ev.altered.detection), foot: `${ev.altered.n} tampered copies tested, ${ev.altered.falseVerified} falsely verified` },
            { label: "Match precision, tuning set", value: pct(ev.matching.precision), foot: `recall ${pct(ev.matching.recall)}, ${ev.matching.perLang.reduce((a, l) => a + l.n, 0)} samples` },
            ...(ev.fresh ? [
              { label: "Match precision, sealed test", value: pct(ev.fresh.heldOut.precision), foot: `${ev.fresh.heldOut.answered} answers · recall ${pct(ev.fresh.heldOut.recall)} of ${ev.fresh.heldOut.positives} known claims, ${ev.fresh.heldOut.n} messages, run once ${ev.fresh.heldOut.date}` },
              { label: "Organisers' claims, close matches", value: `${ev.fresh.organisers.close} of ${ev.fresh.organisers.answered}`, foot: `${ev.fresh.organisers.claims} claims, none exact` },
            ] : []),
            ev.triageSealed ? { label: "Less reviewer reading (sealed set)", value: pct(1 - ev.triageSealed.tabbat / ev.triageSealed.random), foot: `sealed set of ${ev.triageSealed.n} invented messages in five languages, to find 80% of harmful items: ${ev.triageSealed.tabbat} items read instead of ${ev.triageSealed.random} in random order; a plain keyword list needed ${ev.triageSealed.keyword}${ev.triageSealed.organisers ? `. On the organisers' 300 claims: Tabbat ${ev.triageSealed.organisers.tabbat} reads, keyword list ${ev.triageSealed.organisers.keyword}` : ""}. Reading time is simulated` } : { label: "Less reviewer reading", value: "not measured", foot: `ranker fitted on ${triageModel().trainedOn} development messages; no sealed result yet` },
            ...(ev.language ? [{ label: "Language detected correctly", value: pct(ev.language.accuracy), foot: `${ev.language.n} messages tested, asked ${ev.language.asked} times` }] : []),
            ...(ev.planner ? [{ label: "Dashboard questions planned right", value: pct(ev.planner.accuracy), foot: `${ev.planner.n} questions, ${ev.planner.engine} planner` }] : []),
          ]
        : [],
    };
  }
  if (plan.dataset === "connections") {
    const wa = whatsappConfig();
    const xl = xLiveStatus();
    const llm = T.llmStatusCached();
    return {
      ...base,
      subtitle: "Where Tabbat answers, and its own model",
      statuses: [
        { label: "Web chat", ok: true, note: "Built in" },
        { label: "SMS and USSD", ok: true, note: "Africa's Talking callbacks" },
        { label: "Telegram", ok: Boolean(process.env.TELEGRAM_WEBHOOK_SECRET), note: process.env.TELEGRAM_WEBHOOK_SECRET ? "Webhook ready" : "Not set up" },
        { label: "WhatsApp", ok: wa.ready, note: wa.ready ? "Cloud API connected" : "Needs Meta keys" },
        { label: "X (live)", ok: xl.ready, note: xl.ready ? "Answering mentions" : "Off" },
        { label: "Tabbat model", ok: llm.ready, note: llm.ready ? `${llm.model ?? "online"}` : "Not connected; built-in rules in use" },
      ],
    };
  }
  if (plan.dataset === "chain") {
    const r = T.chainReport();
    const idx = T.index();
    return {
      ...base,
      subtitle: "Recomputed on the server just now",
      statuses: [
        { label: r.ok ? "Chain intact" : "Chain broken", ok: r.ok, note: r.ok ? `${r.checked} entries verified` : `${r.errors.length} problems` },
        { label: "Head hash", ok: true, note: `${idx.headHash.slice(0, 16)}…` },
        { label: "Registered issuers", ok: true, note: String(idx.issuers.size) },
      ],
    };
  }

  const { recs: all, subtitle } = records(plan);
  const recs = filterRecs(plan, all);
  const sub = filterNote(plan) + subtitle;
  const total = recs.reduce((a, x) => a + x.n, 0);
  const privacy = plan.dataset === "checks";
  // Counts of checked messages all come from one fixed set of safe numbers, so no two views can be subtracted.
  const safe = privacy ? checkCounts() : null;
  const count = (at: Partial<Record<Dim, string>>, n: number): number | null => {
    if (!safe) return n;
    const part = (dim: "outcome" | "channel" | "lang") => at[dim] ?? (plan[dim] === "any" ? ANY : plan[dim]);
    for (const dim of ["outcome", "channel", "lang"] as const) if (at[dim] && plan[dim] !== "any" && plan[dim] !== at[dim]) return 0;
    return safe(part("outcome"), part("channel"), part("lang"));
  };

  if (plan.groupBy.length === 0) {
    const v = count({}, total);
    return { ...base, subtitle: sub, value: v, ...(v === null ? { suppressed: true } : { total: v }) };
  }
  if (plan.groupBy.length === 1) {
    const dim = plan.groupBy[0];
    const counts = new Map<string, number>();
    for (const { r, n } of recs) counts.set(r[dim] ?? "Unknown", (counts.get(r[dim] ?? "Unknown") ?? 0) + n);
    const keys = sortKeys(dim, [...new Set([...(ORDER[dim] && plan.dataset === "checks" ? ORDER[dim]! : []), ...counts.keys()])], counts);
    const rows = keys.map((key) => ({ key, label: label(dim, key), value: count({ [dim]: key }, counts.get(key) ?? 0) }));
    // With a hidden row, a total would let anyone subtract, so it is not sent.
    const suppressed = rows.some((r) => r.value === null);
    return { ...base, subtitle: sub, rows, ...(suppressed ? {} : { total }), suppressed };
  }
  const [d1, d2] = plan.groupBy;
  const counts = new Map<string, number>();
  const c1 = new Map<string, number>();
  const c2 = new Map<string, number>();
  for (const { r, n } of recs) {
    const a = r[d1] ?? "Unknown";
    const b = r[d2] ?? "Unknown";
    counts.set(`${a}\u0000${b}`, (counts.get(`${a}\u0000${b}`) ?? 0) + n);
    c1.set(a, (c1.get(a) ?? 0) + n);
    c2.set(b, (c2.get(b) ?? 0) + n);
  }
  const rk = sortKeys(d1, [...c1.keys()], c1);
  const ck = sortKeys(d2, [...c2.keys()], c2);
  const cells = rk.map((a) => ck.map((b) => count({ [d1]: a, [d2]: b }, counts.get(`${a}\u0000${b}`) ?? 0)));
  return {
    ...base,
    subtitle: sub,
    // Only what is shown is added up.
    total: cells.flat().reduce((a: number, v) => a + (v ?? 0), 0),
    suppressed: cells.flat().some((v) => v === null),
    matrix: {
      rows: rk.map((x) => ({ key: x, label: label(d1, x) })),
      cols: ck.map((x) => ({ key: x, label: label(d2, x) })),
      cells,
    },
  };
}

// ---------------------------------------------------------------------------
// Built-in planner (no AI): keyword intents. Always available.

const has = (q: string, re: RegExp) => re.test(q);

const NOT_VERIFIED = /\bunverified\b|\bun-verified\b|\b(not|never|isn't|isn’t|wasn't|wasn’t|weren't|weren’t|aren't|aren’t|couldn't be|couldn’t be|cannot be|can't be|can’t be)( \w+)? verified\b/;
/** Words about closed tickets. */
const CLOSED = /\b(dismissed|resolved|closed|rejected|handled)\b/;

function mentioned(q: string) {
  const outcome: Outcome | "any" = has(q, NOT_VERIFIED) ? "unverified" : has(q, /\baltered|tamper|edited|changed\b/) ? "altered" : has(q, /\boutdated|expired|old notice|recycled|superseded/) ? "outdated" : has(q, /\bverified|genuine|official\b/) ? "verified" : has(q, /\bsent to fact/) ? "unverified" : has(q, /\bmatched|known rumou?r/) ? "factcheck" : "any";
  const channel: Channel | "any" = has(q, /whatsapp/) ? "whatsapp" : has(q, /\bsms\b|text message/) ? "sms" : has(q, /\bussd\b/) ? "ussd" : has(q, /telegram/) ? "telegram" : has(q, /\b(x|twitter)\b/) ? "x" : has(q, /\bweb\b/) ? "web" : "any";
  const lang: Lang | "any" = has(q, /hausa/) ? "ha" : has(q, /yoruba|yorùbá/) ? "yo" : has(q, /\bigbo\b/) ? "ig" : has(q, /pidgin|naija/) ? "pcm" : has(q, /\benglish\b/) ? "en" : "any";
  // Naming two or more channels or languages ("SMS and USSD", "Hausa vs Igbo") is a comparison, not a filter.
  const channelsNamed = [/whatsapp/, /\bsms\b|text message/, /\bussd\b/, /telegram/, /\b(x|twitter)\b/, /\bweb\b/].filter((re) => has(q, re)).length;
  const langsNamed = [/hausa/, /yoruba|yorùbá/, /\bigbo\b/, /pidgin|naija/, /\benglish\b/].filter((re) => has(q, re)).length;
  return { outcome, channel, lang, compareChannels: channelsNamed >= 2, compareLangs: langsNamed >= 2 };
}

const FACT_CHECKS = /\bfact-?checks?\b.*(publish|archive|rating|rated|how many|total)|(publish\w*|archived?|ratings? of|rated|how many|total) (\w+ ){0,2}fact-?checks?\b|\bratings?\b|\bdebunk|\bverdicts? published|\bpublished verdicts?/;

/** Words that ask about a stretch of time. */
const TIME = /\b(today|tonight|yesterday|this (morning|afternoon|evening|week|month|year|weekend)|(last|past|previous) (\w+ )?(minutes?|hours?|days?|nights?|weeks?|months?|years?|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|since|recently|lately|so far this|daily|per (hour|day|week|month)|(each|every) (hour|day|week|month)|over time|(on|since|until|before|after) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(\d{1,2} )?(january|february|march|april|june|july|august|september|october|november|december)\b|an? (hour|day|week|month) ago|(hours?|days?|weeks?|months?) ago)\b/;

/** Tabbat keeps running totals only. When a question names a time, this says so. */
export function timeNote(question: string, plans: Pick<WidgetPlan, "dataset">[]): string {
  const q = ` ${question.toLowerCase().normalize("NFC")} `;
  if (!TIME.test(q)) return "";
  const counted = plans.some((p) => p.dataset === "checks" || p.dataset === "registry" || p.dataset === "factchecks" || p.dataset === "queue");
  const spreading = plans.some((p) => p.dataset === "trends");
  if (spreading && /\b(last|past) hour\b/.test(q) && !plans.some((p) => p.dataset === "checks")) return "";
  if (spreading) return "The spreading list covers the last hour only. Tabbat has no other times.";
  return counted ? "Tabbat only keeps all-time totals, so these numbers are not for the time you asked about." : "";
}

const withNote = (summary: string, note: string) => (note ? `${note} ${summary}` : summary);

export function rulePlan(question: string): AnswerPlan {
  const q = ` ${question.toLowerCase().normalize("NFC")} `;
  const m = mentioned(q);
  const wantsBy = (re: RegExp) => has(q, re);
  const W = (p: Partial<WidgetPlan>) => normalizePlan({ outcome: "any", channel: "any", lang: "any", groupBy: [], ...p })!;
  const plans: WidgetPlan[] = [];
  let title = "Overview";
  let summary = "What voters were told and how they reached Tabbat.";

  if (has(q, /accura|perform|precision|recall|reliab|how good|how well|evaluat|benchmark|test(ed|s)?\b|hallucinat/)) {
    title = "How well Tabbat works";
    summary = "Measured on synthetic test sets, with failures listed in the evaluation report.";
    plans.push(W({ dataset: "evaluation", title: "Measured performance" }));
  } else if (has(q, /connect|integrat|set ?up|online|which channels (are|work)|is the model|our model|own model/)) {
    title = "Connections";
    summary = "Which channels are live and whether Tabbat's own model is reachable.";
    plans.push(W({ dataset: "connections", title: "Connections" }));
  } else if (has(q, /spread|trend|viral|going round|right now|fast/)) {
    title = "What is spreading";
    summary = "Claims reported several times in the last hour, grouped by claim, never by person.";
    plans.push(W({ dataset: "trends", title: "Claims spreading now" }), W({ dataset: "queue", groupBy: ["region"], title: "Open claims by state" }));
  } else if (has(q, /registry|signed|issuer|chain|tamper-?evident|revoked|superseded|\bkeys?\b/) || (has(q, /notice/) && m.outcome === "any")) {
    title = "Signed notices and the registry";
    summary = "The public registry of signed notices and whether its history is intact.";
    plans.push(W({ dataset: "chain", title: "Registry integrity" }), W({ dataset: "registry", groupBy: ["status"], title: "Signed notices by status" }), W({ dataset: "registry", groupBy: ["issuer"], title: "Signed notices by issuer" }));
  } else if (has(q, FACT_CHECKS)) {
    title = "Published fact-checks";
    summary = "Verdicts in the archive that now answer every future copy automatically.";
    plans.push(W({ dataset: "factchecks", title: "Published fact-checks" }), W({ dataset: "factchecks", groupBy: ["rating"], title: "Fact-checks by rating" }));
  } else if (has(q, CLOSED) || (has(q, /\btickets?|queue|claims?\b/) && has(q, /\bstatus|published\b/))) {
    title = "Tickets by status";
    summary = "How many tickets are open, published or dismissed.";
    plans.push(W({ dataset: "queue", groupBy: ["status"], title: "Tickets by status" }));
  } else if (has(q, /queue|review|backlog|waiting|pending|workload|ticket|\bopen claims?\b|\brisk(s|y|iest)?\b|fact-?checkers? (have|need|are)/)) {
    title = "Review queue";
    summary = "Unverified messages waiting for a person, ranked by likely harm.";
    const dims: Dim[] = [];
    if (wantsBy(/\brisk/)) dims.push("risk");
    if (wantsBy(/region|\bstates?\b|where|location/)) dims.push("region");
    if (wantsBy(/language|lang\b|hausa|pidgin|yoruba|igbo/)) dims.push("lang");
    if (wantsBy(/channel|whatsapp|sms|telegram/)) dims.push("channel");
    plans.push(W({ dataset: "queue", title: "Waiting for review" }));
    if (dims.length) plans.push(W({ dataset: "queue", groupBy: dims.slice(0, 1) }));
    else plans.push(W({ dataset: "queue", groupBy: ["risk"], title: "Open claims by risk" }), W({ dataset: "queue", groupBy: ["region"], title: "Open claims by state" }));
  } else if (has(q, /\b(states?|regions?|where in|which part|location)\b/) && has(q, /rumou?r|claim|unverified|misinformation|fake|false|spread/)) {
    // Only queued claims carry a state; checks are deliberately not located.
    title = "Claims by state";
    summary = "Open claims waiting for fact-checkers, by the state they mention.";
    plans.push(W({ dataset: "queue", groupBy: ["region"], title: "Open claims by state" }), W({ dataset: "trends", title: "Claims spreading now" }));
  } else {
    const dims: Dim[] = [];
    const byOutcome = /answer|outcome|verdict|told|result|altered|fake|false|verified|outdated|what (did|do) (voters|people) (get|see)/;
    const byChannel = /channel|whatsapp|sms|ussd|telegram|platform|reach|arriv|come from|where do|which app/;
    const byLang = /language|lang\b|hausa|pidgin|yoruba|yorùbá|igbo|english/;
    // "X by Y": group by what follows "by"/"per"/"across"; what is named before it becomes a filter.
    const [before, after = ""] = q.split(/\b(?:by|per|across|for each|split by|broken down by|in each)\b/);
    // A generic dimension named before "by" ("answers by channel") is a second grouping, not a filter.
    const generic: [Dim, RegExp, string][] = [["outcome", /\b(answers?|outcomes?|verdicts?|results?)\b/, m.outcome], ["channel", /\bchannels?\b/, m.channel], ["lang", /\blanguages?\b/, m.lang]];
    if (after) for (const [dim, re, specific] of generic) if (re.test(before) && specific === "any") dims.push(dim);
    for (const [dim, re] of [["outcome", byOutcome], ["channel", byChannel], ["lang", byLang]] as [Dim, RegExp][]) if (re.test(after) && !dims.includes(dim)) dims.push(dim);
    if (m.compareChannels && !dims.includes("channel")) dims.push("channel");
    if (m.compareLangs && !dims.includes("lang")) dims.push("lang");
    if (!dims.length) {
      if (byChannel.test(q) && m.channel === "any") dims.push("channel");
      if (byLang.test(q) && m.lang === "any") dims.push("lang");
      if (byOutcome.test(q) && m.outcome === "any") dims.push("outcome");
    }
    const filters = {
      outcome: dims.includes("outcome") ? "any" : m.outcome,
      channel: dims.includes("channel") ? "any" : m.channel,
      lang: dims.includes("lang") ? "any" : m.lang,
    } as const;
    if (!dims.length && filters.outcome === "any" && filters.channel === "any" && filters.lang === "any") {
      plans.push(W({ dataset: "checks", title: "Messages checked" }), W({ dataset: "queue", title: "Waiting for review" }), W({ dataset: "registry", title: "Signed notices" }), W({ dataset: "checks", groupBy: ["outcome"], title: "Answers given" }));
    } else {
      if (!dims.length) dims.push(filters.outcome === "any" ? "outcome" : "channel");
      plans.push(W({ dataset: "checks", ...filters }));
      plans.push(W({ dataset: "checks", groupBy: dims.slice(0, 2), ...filters }));
      title = plans[1].title;
      summary = "Counts of answers given, from aggregated records only.";
    }
  }
  return { title, summary, widgets: plans.slice(0, 4) };
}

// ---------------------------------------------------------------------------
// Model planner

const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "widgets"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    widgets: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "dataset", "groupBy", "outcome", "channel", "lang"],
        properties: {
          title: { type: "string" },
          dataset: { type: "string", enum: [...DATASETS] },
          groupBy: { type: "array", maxItems: 2, items: { type: "string", enum: [...DIMS] } },
          outcome: { type: "string", enum: ["any", ...OUTCOMES] },
          channel: { type: "string", enum: ["any", ...CHANNELS] },
          lang: { type: "string", enum: ["any", ...LANGS_ORDER] },
        },
      },
    },
  },
} as const;

const PLANNER_SYSTEM = `You plan dashboard widgets for Tabbat, a Nigerian election-message verification service.
You never see data and you never write numbers. You only choose widgets from this catalogue; the server computes them.

Datasets and the dimensions each may be grouped by:
- checks: messages people checked. groupBy: outcome (verified, altered, outdated, factcheck, unverified), channel (web, whatsapp, telegram, sms, ussd, x), lang (en, pcm=Pidgin, ha=Hausa, yo=Yoruba, ig=Igbo). Filters: outcome, channel, lang.
- queue: unverified messages waiting for fact-checkers. groupBy: status (open, resolved, dismissed), region (Nigerian state), lang, risk (high, medium, low), channel. Filter: lang.
- registry: signed official notices. groupBy: issuer, status (current, expired, superseded, revoked).
- factchecks: published fact-checks. groupBy: rating, origin.
- trends: claims spreading fast right now (no groupBy).
- evaluation: measured accuracy of Tabbat (no groupBy).
- connections: which channels and Tabbat's own model are connected (no groupBy).
- chain: whether the registry's hash chain is intact (no groupBy).

Rules:
- Pick 1 to 4 widgets that best answer the question. No groupBy = a single headline number. One = bar chart. Two = table.
- Use filters only when the question names a specific outcome, channel or language to focus on; otherwise "any".
- Titles are short and plain. The summary is one plain sentence describing what the widgets show. Never include digits or numbers in titles or the summary.
- If the question is not about Tabbat's data, return an overview: checks total, checks by outcome, checks by channel.`;

const planCache = new Map<string, { at: number; plan: AnswerPlan; engine: string }>();

/** Plans with Tabbat's own model only. Null when the model is off, slow, or returns nothing usable. */
export async function modelPlan(q: string): Promise<{ plan: AnswerPlan; model: string } | null> {
  const out = await llmJson<AnswerPlan>({ system: PLANNER_SYSTEM, user: q, schemaName: "dashboard_plan", schema: PLAN_SCHEMA as unknown as Record<string, unknown>, maxTokens: 500 });
  if (!out) return null;
  const widgets = (out.data.widgets ?? []).map((w) => normalizePlan(w)).filter((w): w is WidgetPlan => w !== null).slice(0, 4);
  if (!widgets.length) return null;
  const fallback = rulePlan(q);
  const clean = (s: unknown, alt: string) => (typeof s === "string" && s.trim() && !/\d/.test(s) ? s.trim().slice(0, 160) : alt);
  return {
    plan: { title: clean(out.data.title, fallback.title), summary: clean(out.data.summary, fallback.summary), widgets: widgets.map((w) => (/\d/.test(w.title) ? { ...w, title: defaultTitle(w) } : w)) },
    model: out.model,
  };
}

export interface Answer {
  question: string;
  title: string;
  summary: string;
  engine: Engine;
  model?: string;
  ms: number;
  widgets: ResolvedWidget[];
  plans: WidgetPlan[];
  /** Set when the question is outside what Ask Tabbat answers. */
  scope?: ScopeReply;
}

export async function answer(question: string): Promise<Answer> {
  const q = question.replace(/\s+/g, " ").trim().slice(0, 300);
  const started = Date.now();
  const scope = scopeOf(question.replace(/\s+/g, " ").trim().slice(0, 2000));
  if (scope) return { question: q, title: scope.title, summary: scope.text, engine: "rules", ms: Date.now() - started, plans: [], widgets: [], scope };
  await T.refreshLlmStatus();
  await ensureDemoTraffic();
  const key = q.toLowerCase();
  let plan: AnswerPlan | null = null;
  let engine: "model" | "rules" = "rules";
  let model: string | undefined;
  const cached = planCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60_000) {
    plan = cached.plan;
    engine = cached.engine as "model" | "rules";
  } else {
    const mp = q && plannerUsesModel() ? await modelPlan(q) : null;
    if (mp) {
      plan = mp.plan;
      engine = "model";
      model = mp.model;
    }
    plan ??= rulePlan(q);
    planCache.set(key, { at: Date.now(), plan, engine });
    if (planCache.size > 500) planCache.delete(planCache.keys().next().value!);
  }
  return { question: q, title: plan.title, summary: withNote(plan.summary, timeNote(q, plan.widgets)), engine, model, ms: Date.now() - started, plans: plan.widgets, widgets: plan.widgets.map(resolveWidget) };
}

export const DEFAULT_PINS: WidgetPlan[] = [
  normalizePlan({ dataset: "checks", groupBy: [], title: "Messages checked" })!,
  normalizePlan({ dataset: "queue", groupBy: [], title: "Waiting for review" })!,
  normalizePlan({ dataset: "registry", groupBy: [], title: "Signed notices" })!,
  normalizePlan({ dataset: "checks", groupBy: ["outcome"], title: "Answers given" })!,
  normalizePlan({ dataset: "checks", groupBy: ["channel"], title: "How messages arrive" })!,
];

export const SUGGESTIONS = [
  "What did voters get told?",
  "How do messages reach us?",
  "Altered messages by channel",
  "Which languages are people using?",
  "What is spreading right now?",
  "How big is the review queue by state?",
  "Is the registry intact?",
  "How accurate is Tabbat?",
  "Is our own model connected?",
];

// ---------------------------------------------------------------------------
// Streaming generative answers (AI mode)
//
// Events, one JSON object per line:
//   {type:"status", text}                       what Tabbat is doing now
//   {type:"meta", title, summary, engine, model} as soon as the planner states them
//   {type:"text", id, text}                     narration, written from the computed data
//   {type:"widget", widget}                     a chart, table or number, computed by the server
//   {type:"done", ms}

export type Engine = "claude" | "model" | "rules";

export type StreamEvent =
  | { type: "status"; text: string }
  | { type: "meta"; title: string; summary: string; engine: Engine; model?: string }
  | { type: "text"; id: string; text: string }
  | { type: "widget"; widget: ResolvedWidget }
  /** The analyst's takeaway, written from the computed widgets; every figure in it was checked against them. */
  | { type: "insight"; text: string }
  | { type: "followups"; items: string[] }
  | { type: "scope"; reply: ScopeReply }
  | { type: "error"; text: string }
  | { type: "done"; ms: number };

const nf = (n: number) => new Intl.NumberFormat("en-NG").format(n);
const share = (n: number, d: number) => `${Math.round((n / d) * 100)}%`;

/** One plain sentence about a computed widget. Every figure in it comes from the widget's own data. */
export function narrate(w: ResolvedWidget): string | null {
  // A headline number speaks for itself; only explain when it is hidden.
  if (w.kind === "kpi") return w.value === null ? `${w.title}: hidden, to protect a group under ${MIN}.` : null;
  if (w.kind === "bar" && w.rows) {
    const visible = w.rows.filter((r): r is Row & { value: number } => typeof r.value === "number");
    const total = visible.reduce((a, r) => a + r.value, 0);
    if (!total) return w.suppressed ? `Counts here are hidden, to protect groups under ${MIN}.` : "There is no data for this yet.";
    const sorted = [...visible].sort((a, b) => b.value - a.value);
    const [top, second] = sorted;
    const unknown = /^(not stated|unknown|other)$/i.test(top.label);
    const noun = w.groupBy[0] === "region" ? "no state given" : "no detail recorded";
    const lead =
      top.value === total && !w.suppressed
        ? unknown ? `All ${nf(total)} have ${noun}.` : `All ${nf(total)} ${({ channel: "came through", lang: "are in", region: "are from", issuer: "are from" } as Partial<Record<Dim, string>>)[w.groupBy[0]] ?? "are"} ${top.label}.`
        : unknown
          ? `Most have ${noun}: ${nf(top.value)}${w.suppressed ? "" : ` of ${nf(total)}`}.`
          : w.suppressed
            ? `${top.label} is the largest group shown, with ${nf(top.value)}.`
            : `${top.label} is the largest group, with ${nf(top.value)} of ${nf(total)} (${share(top.value, total)}).`;
    const tied = sorted.filter((r) => r.value === top.value);
    if (tied.length > 1 && !unknown && top.value < total) {
      const names = tied.length === 2 ? `${tied[0].label} and ${tied[1].label}` : `${tied.slice(0, -1).map((r) => r.label).join(", ")} and ${tied.at(-1)!.label}`;
      return `${names} are level, with ${nf(top.value)} each${w.suppressed ? "" : ` of ${nf(total)}`}.`;
    }
    const next = second && second.value > 0 ? ` Next is ${second.label} with ${nf(second.value)}.` : "";
    const zero = visible.filter((r) => r.value === 0).map((r) => r.label);
    const none = zero.length && zero.length <= 3 ? ` None came through ${zero.join(", ")}.` : "";
    return lead + next + (w.groupBy[0] === "channel" ? none : "");
  }
  if (w.kind === "matrix" && w.matrix) {
    let best = { v: -1, r: "", c: "" };
    w.matrix.cells.forEach((row, i) => row.forEach((v, j) => { if ((v ?? -1) > best.v) best = { v: v ?? -1, r: w.matrix!.rows[i].label, c: w.matrix!.cols[j].label }; }));
    if (best.v <= 0) return "There is no data for this yet.";
    return `The largest ${w.suppressed ? "number shown" : "combination"} is ${best.r} and ${best.c}, with ${nf(best.v)}.${w.suppressed ? ` Some numbers are hidden to protect groups under ${MIN}.` : ""}`;
  }
  if (w.kind === "list") return w.items?.length ? `${w.items.length === 1 ? "One claim is" : `${w.items.length} claims are`} spreading fast right now. Tabbat tracks claims, never people.` : "Nothing is spreading fast right now.";
  if (w.kind === "status" && w.statuses) {
    const off = w.statuses.filter((s) => !s.ok).map((s) => s.label);
    if (w.dataset === "chain") return w.statuses[0]?.ok ? "The registry's hash chain is intact: no entry has been changed." : "The registry's hash chain is broken. Investigate before trusting any answer.";
    return off.length ? `Not connected yet: ${off.join(", ")}. Everything else is live.` : "Every channel is connected.";
  }
  if (w.kind === "stats" && w.stats?.length) return `Measured on synthetic test sets: ${w.stats.slice(0, 2).map((s) => `${s.label.toLowerCase()} ${s.value}`).join(", ")}.`;
  return null;
}

// ---------------------------------------------------------------------------
// Claude: planner and analyst (used when ANTHROPIC_API_KEY is set)
//
// Same guard rails as the local model: the planner only picks from the
// catalogue and the server computes every number. The analyst then reads
// the computed widgets and writes a short takeaway; any figure in it that
// does not appear in those widgets gets the takeaway thrown away.

const CLAUDE_MODEL = process.env.TABBAT_CLAUDE_MODEL ?? "claude-opus-5-5";
let claudeClient: Anthropic | null = null;

export function claudeReady(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/** Structured JSON from Claude, streamed; `onText` sees the growing JSON. Null on any failure. */
async function claudeJson<T>(system: string, user: string, schema: Record<string, unknown>, onText?: (soFar: string) => void, maxTokens = 4000): Promise<T | null> {
  if (!claudeReady()) return null;
  try {
    claudeClient ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const client = claudeClient;
    const params = {
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      // Low effort: these are short, well-specified jobs and people are waiting on screen.
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      // Re-run a declined request on a fallback model instead of failing the answer.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user" as const, content: user }],
    };
    // Cast: the server-side fallback fields may be newer than this SDK's type definitions.
    const stream = client.beta.messages.stream(params as unknown as Parameters<typeof client.beta.messages.stream>[0]);
    if (onText) stream.on("text", (_delta: string, snapshot: string) => onText(snapshot));
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") return null;
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as T;
  } catch (e) {
    console.warn(`[tabbat] Claude call failed: ${(e as Error).message}`);
    return null;
  }
}

/** Structured-output schemas take no array length limits; lengths are enforced in code instead. */
const CLAUDE_PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "widgets"],
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    widgets: { type: "array", items: { ...PLAN_SCHEMA.properties.widgets.items, properties: { ...PLAN_SCHEMA.properties.widgets.items.properties, groupBy: { type: "array", items: { type: "string", enum: [...DIMS] } } } } },
  },
};

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["insight", "followUps"],
  properties: { insight: { type: "string" }, followUps: { type: "array", items: { type: "string" } } },
};

const CLAUDE_PLANNER_EXTRA = `
How to plan well:
- Answer the question that was asked, not a generic overview. "Compare A and B" means group by that dimension; "which X has the most Y" means group by X with Y as a filter when Y is an outcome, channel or language.
- Lead with the widget that answers the question, then add at most two that give useful context. Do not repeat the same view twice.
- You are given the current headline totals so you can avoid empty datasets. Do not copy them into text.
- Title: a short, specific headline for this answer (not "Overview" unless the question really asks for one). Summary: one plain sentence saying what the widgets show. No digits in either.`;

const ANALYST_SYSTEM = `You are the analyst inside Tabbat, a nonpartisan service that checks whether Nigerian election messages really came from INEC or other issuers.
You receive a question and the widgets the server computed to answer it. Write the takeaway a busy fact-checking lead would want.

Rules:
- Two to four plain sentences that answer the question directly, then the most useful pattern or caveat. No headings, no lists, no markdown.
- Every number you write must appear in the data exactly as given (a count, a total, or a percentage listed under "share"). Never add numbers up, estimate, or round them differently. If you would need a number that is not there, describe it in words instead ("most", "about half" is not allowed, say "the largest group").
- A value of null is hidden to protect a small group: say "hidden" and never guess it.
- Tabbat tracks claims, never people. Never speculate about who sent anything, and never take a political side.
- If the data is empty or all hidden, say so plainly and suggest what would fill it.
- Then give three short follow-up questions (under nine words each) that this same dashboard could answer, each taking the conversation somewhere new.`;

/** Compact view of computed widgets for the analyst, with ready-made shares so it never has to divide. */
function analystData(widgets: ResolvedWidget[]) {
  return widgets.map((w) => {
    const total = w.rows?.reduce((a, r) => a + (r.value ?? 0), 0) ?? 0;
    return {
      title: w.title,
      note: w.subtitle,
      ...(w.kind === "kpi" ? { value: w.value } : {}),
      ...(w.rows ? { total, rows: w.rows.map((r) => ({ label: r.label, value: r.value, share: r.value && total ? share(r.value, total) : undefined })) } : {}),
      ...(w.matrix ? { table: { columns: w.matrix.cols.map((c) => c.label), rows: w.matrix.rows.map((r, i) => ({ label: r.label, values: w.matrix!.cells[i] })) } } : {}),
      ...(w.items ? { items: w.items } : {}),
      ...(w.stats ? { stats: w.stats } : {}),
      ...(w.statuses ? { statuses: w.statuses } : {}),
    };
  });
}

const numbersIn = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => x.replace(/,/g, "").replace(/\.0+$/, ""));

/** True when every figure in `text` appears somewhere in `data`. */
export function figuresGrounded(text: string, data: unknown): boolean {
  const allowed = new Set(numbersIn(JSON.stringify(data)));
  return numbersIn(text).every((n) => allowed.has(n));
}

async function claudeAnalysis(q: string, lang: Lang, widgets: ResolvedWidget[]): Promise<{ insight: string | null; followUps: string[] } | null> {
  const data = analystData(widgets);
  const out = await claudeJson<{ insight?: string; followUps?: string[] }>(
    ANALYST_SYSTEM,
    `Question: ${q}\nWrite in: ${LANG_NAMES[lang]}\n\nComputed data (JSON):\n${JSON.stringify(data)}`,
    ANALYSIS_SCHEMA,
    undefined,
    3000,
  );
  if (!out) return null;
  const insight = typeof out.insight === "string" ? out.insight.replace(/\s+/g, " ").trim().slice(0, 700) : "";
  const followUps = (out.followUps ?? []).filter((s): s is string => typeof s === "string" && s.trim().length > 3).map((s) => s.trim().slice(0, 90)).slice(0, 3);
  // A figure that is not in the computed data means the takeaway can't be trusted: drop it, keep the charts.
  return { insight: insight && figuresGrounded(insight, data) ? insight : null, followUps };
}

/** Headline totals given to the Claude planner so it can steer away from empty datasets. */
function inventory(): string {
  const tr = T.transparency();
  return JSON.stringify({ checks: checkCounts()(ANY, ANY, ANY), queueOpen: tr.queue.open, signedNotices: tr.registry.messages, factChecks: tr.factChecks, spreadingNow: T.trends().length });
}

// Follow-ups when no AI is available: the next natural questions for what was just shown.
const FOLLOW_UPS: Record<Dataset, string[]> = {
  checks: ["Altered messages by channel", "Which languages are people using?", "What is spreading right now?", "Compare WhatsApp and SMS"],
  queue: ["Which state has the most open claims?", "Open claims by risk", "What is spreading right now?"],
  registry: ["Is the registry intact?", "Signed notices by issuer", "How many outdated notices were checked?"],
  factchecks: ["Fact-checks by rating", "What did voters get told?", "What is spreading right now?"],
  trends: ["Which state has the most open claims?", "Open claims by risk", "What did voters get told?"],
  evaluation: ["Is the registry intact?", "Is our own model connected?", "What did voters get told?"],
  connections: ["How do messages reach us?", "How accurate is Tabbat?", "Is the registry intact?"],
  chain: ["Signed notices by status", "Altered messages by channel", "How accurate is Tabbat?"],
};

function ruleFollowUps(q: string, plans: WidgetPlan[]): string[] {
  const asked = q.toLowerCase().replace(/[?.!]/g, "").trim();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of plans) for (const s of FOLLOW_UPS[p.dataset]) {
    const k = s.toLowerCase().replace(/[?.!]/g, "");
    if (k === asked || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out.slice(0, 3);
}

export async function streamAnswer(question: string, emit: (e: StreamEvent) => void, lang?: string, opts: { regenerate?: boolean } = {}): Promise<void> {
  const q = question.replace(/\s+/g, " ").trim().slice(0, 300);
  const started = Date.now();
  const qLang: Lang = LANGS_ORDER.includes(lang as Lang) ? (lang as Lang) : "en";
  await T.refreshLlmStatus();
  // The gate sees the full text so a long pasted message reaches the Check page intact.
  const scope = scopeOf(question.replace(/\s+/g, " ").trim().slice(0, 2000), lang);
  if (scope) {
    emit({ type: "meta", title: scope.title, summary: scope.text, engine: "rules" });
    emit({ type: "scope", reply: scope });
    emit({ type: "done", ms: Date.now() - started });
    return;
  }
  if (!T.db().state.demoTrafficAt && Object.keys(T.db().state.metrics).length === 0) emit({ type: "status", text: "Preparing demo data" });
  await ensureDemoTraffic();
  const sent = new Set<string>();
  const shown: ResolvedWidget[] = [];
  const plansShown: WidgetPlan[] = [];
  let metaSent = false;
  const sendWidget = (p: WidgetPlan) => {
    const key = JSON.stringify([p.dataset, p.groupBy, p.outcome, p.channel, p.lang]);
    if (sent.has(key) || sent.size >= 4) return;
    sent.add(key);
    const w = resolveWidget(p);
    shown.push(w);
    plansShown.push(p);
    const text = narrate(w);
    if (text) emit({ type: "text", id: w.id, text });
    emit({ type: "widget", widget: w });
  };
  const streamPlan = (engine: Engine, model: string | undefined, fallback: AnswerPlan) => (partial: string) => {
    if (!metaSent) {
      const title = completedString(partial, "title");
      const summary = completedString(partial, "summary");
      if (title !== null && summary !== null) {
        metaSent = true;
        emit({ type: "meta", title: !title.trim() || /\d/.test(title) ? fallback.title : title.trim().slice(0, 90), summary: withNote(!summary.trim() || /\d/.test(summary) ? fallback.summary : summary.trim().slice(0, 200), note), engine, model });
        emit({ type: "status", text: "Computing from live records" });
      }
    }
    // Each widget is computed and shown the moment its JSON object is complete.
    for (const raw of completedArrayItems(partial, "widgets")) {
      try {
        const p = normalizePlan(JSON.parse(raw) as Partial<WidgetPlan>);
        if (p) sendWidget(/\d/.test(p.title) ? { ...p, title: defaultTitle(p) } : p);
      } catch {
        /* incomplete object */
      }
    }
  };
  const langNote = qLang !== "en" ? `\n(The question is in ${LANG_NAMES[qLang]}; plan the same widgets you would for its English meaning, but write the title and summary in ${LANG_NAMES[qLang]}.)` : "";

  let engine: Engine = "rules";
  const fallback = rulePlan(q);
  const note = timeNote(q, fallback.widgets);

  if (claudeReady()) {
    emit({ type: "status", text: "Planning with Claude" });
    const out = await claudeJson<AnswerPlan>(
      PLANNER_SYSTEM + CLAUDE_PLANNER_EXTRA,
      `Current headline totals: ${inventory()}\n\nQuestion: ${q}${langNote}${opts.regenerate ? "\n(The person asked again: take a different, still accurate angle on the question than the most obvious one.)" : ""}`,
      CLAUDE_PLAN_SCHEMA,
      streamPlan("claude", CLAUDE_MODEL, fallback),
    );
    // A plan that streamed before failing still counts; otherwise fall through.
    if (out) for (const p of out.widgets ?? []) { const n = normalizePlan(p); if (n) sendWidget(n); }
    if (sent.size > 0) engine = "claude";
  }

  // The built-in rules beat Tabbat's model on both question sets (evaluation report, section 6),
  // so the model plans only when TABBAT_PLANNER=model asks for it, e.g. to try a stronger model.
  if (engine === "rules" && plannerUsesModel() && T.llmStatusCached().ready && modelAvailable()) {
    emit({ type: "status", text: "Thinking with Tabbat's model" });
    const out = await llmJsonStream<AnswerPlan>(
      { system: PLANNER_SYSTEM, user: langNote ? `${q}${langNote}` : q, schemaName: "dashboard_plan", schema: PLAN_SCHEMA as unknown as Record<string, unknown>, maxTokens: 500 },
      streamPlan("model", T.llmStatusCached().model, fallback),
    );
    if (Boolean(out) && sent.size > 0) engine = "model";
  }
  if (engine === "rules") {
    if (!metaSent) emit({ type: "meta", title: fallback.title, summary: withNote(fallback.summary, note), engine: "rules" });
    for (const p of fallback.widgets) sendWidget(p);
  }

  let followUps: string[] = [];
  if (claudeReady() && shown.length) {
    emit({ type: "status", text: "Writing the takeaway" });
    const a = await claudeAnalysis(q, qLang, shown);
    if (a?.insight) emit({ type: "insight", text: a.insight });
    followUps = a?.followUps ?? [];
  }
  if (!followUps.length) followUps = ruleFollowUps(q, plansShown);
  if (followUps.length) emit({ type: "followups", items: followUps });
  emit({ type: "done", ms: Date.now() - started });
}

export function plannerUsesModel(): boolean {
  return (process.env.TABBAT_PLANNER ?? "").trim().toLowerCase() === "model";
}

/**
 * Primes the model's prompt cache with the planner instructions so the first
 * real question is fast. Retries while the model is still downloading/loading.
 */
export async function warmPlanner(maxMinutes = 30): Promise<void> {
  const until = Date.now() + maxMinutes * 60_000;
  while (Date.now() < until) {
    const h = await (await import("./llm")).llmHealth();
    if (h.ready) {
      const ok = await llmJson<AnswerPlan>({ system: PLANNER_SYSTEM, user: "overview", schemaName: "dashboard_plan", schema: PLAN_SCHEMA as unknown as Record<string, unknown>, maxTokens: 300, timeoutMs: 120_000 });
      if (ok) {
        console.log(`[tabbat] model warm: ${ok.model} answered in ${ok.ms} ms`);
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 15_000));
  }
}
