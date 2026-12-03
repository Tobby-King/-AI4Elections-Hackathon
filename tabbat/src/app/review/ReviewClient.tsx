"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { BodyPortal, SignIn, StaffGate, StaffHero, StaffSkeleton, StaffUser, useSession } from "@/components/SignIn";
import { NoticeCard } from "@/components/Verdict";
import { CountUp, Segmented, api, spotlight, timeAgo, useToast } from "@/components/ui";
import { LANG_NAMES, type AuditEvent, type DebunkDraft, type Lang, type PublicMessage, type QueueItem, type Rating, type TriageFeatures } from "@/lib/types";

type Item = QueueItem & { hint?: { factCheckId: string; claim: string; score: number }; evidence: PublicMessage[] };
interface QueueResponse {
  items: Item[];
  trends: { itemId: string; ticket: string; text: string; region?: string; lastHour: number; copies: number }[];
  audit: AuditEvent[];
}

const SUMMARY_LANGS: Lang[] = ["en", "pcm", "ha", "yo", "ig"];

const FEATURE_LABELS: Record<keyof TriageFeatures, string> = {
  logistics: "Voting logistics",
  urgency: "Urgency",
  claimsIssuer: "Claims an issuer",
  hasDate: "Mentions a date",
  hasLink: "Contains a link",
  channelReach: "Channel reach",
  spread: "Spread",
};

const RATINGS: { value: Rating; label: string; hint: string; color: string }[] = [
  { value: "false", label: "False", hint: "Contradicted by signed notices", color: "var(--red)" },
  { value: "misleading", label: "Misleading", hint: "Real facts, wrong conclusion", color: "var(--orange)" },
  { value: "missing-context", label: "Missing context", hint: "True but incomplete", color: "var(--label-2)" },
  { value: "true", label: "True", hint: "Confirmed by evidence", color: "var(--green)" },
];

function riskColor(s: number) {
  return s >= 0.7 ? "var(--red)" : s >= 0.4 ? "var(--orange)" : "var(--green)";
}
function riskLabel(s: number) {
  return s >= 0.7 ? "High" : s >= 0.4 ? "Medium" : "Low";
}

function ScoreRing({ score, large = false }: { score: number; large?: boolean }) {
  return (
    <span className={`rv-score${large ? " rv-score-lg" : ""}`} style={{ "--rc": riskColor(score) } as CSSProperties} role="img" aria-label={`Risk ${Math.round(score * 100)} of 100`}>
      <span className="rv-score-num tabular">{Math.round(score * 100)}</span>
      <span className="rv-score-bar" aria-hidden><i style={{ width: `${Math.max(0, Math.min(1, score)) * 100}%` }} /></span>
    </span>
  );
}

export function ReviewClient() {
  const { info, session, refresh, signOut, loading } = useSession("reviewer");
  const [status, setStatus] = useState<"open" | "resolved" | "dismissed">("open");
  const [data, setData] = useState<QueueResponse | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const toast = useToast();
  const detailRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setData(await api<QueueResponse>(`/api/queue?status=${status}`));
    } catch {
      /* signed out */
    }
  }, [session, status]);

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);

  const items = data?.items ?? [];
  const selected = useMemo(() => items.find((i) => i.id === sel) ?? (status === "open" ? items[0] : undefined), [items, sel, status]);

  function pick(id: string) {
    setSel(id);
    // On narrow screens the detail panel sits below the queue; bring it into view.
    if (typeof window !== "undefined" && window.innerWidth < 1100) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  if (loading) return <StaffSkeleton />;
  if (!session)
    return (
      <StaffGate
        eyebrow="Fact-check desk"
        title="Where people"
        accent="decide"
        sub="AI ranks, people decide. The riskiest unverified messages come first, and one verdict answers every future copy."
        points={[
          { icon: "flame", title: "Risk-ranked queue", text: "Voting-logistics claims always rise to the top." },
          { icon: "sparkles", title: "AI drafts, you approve", text: "Nothing is public until a person signs off." },
          { icon: "repost", title: "Answer once", text: "Every future copy, on every channel, is answered." },
        ]}
      >
        <SignIn role="reviewer" info={info!} onDone={refresh} />
      </StaffGate>
    );

  const high = items.filter((q) => q.score >= 0.7).length;
  const kpis: { icon: IconName; label: string; value: number; foot: string; color: string }[] = [
    { icon: "tray", label: "Open", value: items.length, foot: "Waiting for a person", color: "var(--on-lime)" },
    { icon: "warning", label: "High risk", value: high, foot: "Score 70 or more", color: "var(--red)" },
    { icon: "flame", label: "Spreading", value: data?.trends.length ?? 0, foot: "3+ reports in the last hour", color: "var(--orange)" },
    { icon: "people", label: "Copies grouped", value: items.reduce((a, q) => a + q.copies, 0), foot: "Reports across all open claims", color: "var(--label-2)" },
  ];

  return (
    <div className="rv">
      <div className={`rv-top${status === "open" ? "" : " rv-top-solo"}`}>
      <StaffHero eyebrow="Fact-check desk" title="Triage" accent="workspace" sub="AI ranks, people decide. One approved verdict answers every future copy on every channel.">
        <div className="rv-hero-actions">
          <span className="pill pill-green pill-live">Live</span>
          <StaffUser name={session.name} role="reviewer" onSignOut={signOut} />
        </div>
      </StaffHero>

      {status === "open" && (data
        ? kpis.map((k, i) => (
            <div key={k.label} className={`tile rv-kpi${i === 0 ? " tile-lime rv-kpi-main" : " spotlight"}`} onPointerMove={spotlight} style={{ "--kc": k.color } as CSSProperties}>
              <div className="rv-kpi-top"><span className="tile-label"><b aria-hidden>0{i + 1}</b>{k.label}</span><span className="rv-kpi-icon"><Icon name={k.icon} size={20} stroke={1.8} /></span></div>
              <div className="rv-kpi-body">
                <div className="tile-num"><CountUp value={k.value} /></div>
                <div className="rv-kpi-foot">{k.foot}</div>
              </div>
            </div>
          ))
        : [0, 1, 2, 3].map((i) => <div key={i} className={`skeleton rv-kpi-skel${i === 0 ? " rv-kpi-main" : ""}`} />))}
      </div>

      {data && data.trends.length > 0 && (
        <div className="rv-alerts stagger">
          {data.trends.map((t) => (
            <div key={t.itemId} className="rv-alert" role="alert">
              <span className="rv-alert-orb"><Icon name="flame" size={20} stroke={2} /></span>
              <div className="rv-alert-main">
                <div className="rv-alert-title">
                  <strong>Claim spreading fast{t.region ? ` in ${t.region}` : ""}</strong>
                  <span className="rv-rate tabular">{t.lastHour} reports in the last hour</span>
                </div>
                <div className="footnote secondary rv-alert-text">“{t.text.slice(0, 140)}{t.text.length > 140 ? "…" : ""}”</div>
              </div>
              <button className="btn btn-sm btn-destructive" onClick={() => { setStatus("open"); pick(t.itemId); }}>Review<Icon name="chevron" size={14} stroke={2.4} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="rv-toolbar">
        <Segmented label="Queue" value={status} onChange={(s) => { setStatus(s); setSel(null); setData(null); }} options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Published" }, { value: "dismissed", label: "Dismissed" }]} />
        <span className="footnote secondary rv-count">
          {status === "open" && <Icon name="signal" size={14} stroke={2} />}
          {items.length} {status === "open" ? "waiting, highest risk first" : "items"}
        </span>
      </div>

      <div className="rv-work">
        <section aria-label="Queue" className="rv-queue">
          <div className="tile-label rv-col-label" aria-hidden><b>05</b>Queue</div>
          {!data && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 112, borderRadius: 22 }} />)}
          {data && items.length === 0 && (
            <div className="tile rv-empty">
              <span className="rv-empty-orb"><Icon name={status === "open" ? "check" : "tray"} size={28} stroke={2.2} /></span>
              <p className="title-3">{status === "open" ? "Queue is clear" : "Nothing here yet"}</p>
              <p className="subhead secondary">{status === "open" ? "Unverified messages from any channel land here, ranked by likely harm." : "Items you publish or dismiss will appear here."}</p>
            </div>
          )}
          <div className="rv-list stagger">
            {items.map((q) => {
              const on = selected?.id === q.id;
              return (
                <button key={q.id} className="rv-item" onClick={() => pick(q.id)} aria-current={on} style={{ "--rc": riskColor(q.score) } as CSSProperties}>
                  <ScoreRing score={q.score} />
                  <span className="rv-item-main">
                    <span className="rv-item-text subhead">{q.text}</span>
                    <span className="rv-meta">
                      <span className="pill mono">{q.ticket}</span>
                      {q.copies > 1 && <span className="pill pill-orange">{q.copies} copies</span>}
                      {q.region && <span className="pill">{q.region}</span>}
                      <span className="pill">{LANG_NAMES[q.lang]}</span>
                      {q.channels.map((c) => <span key={c} className="pill">{c}</span>)}
                      <span className="caption tertiary"><Icon name="clock" size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> {timeAgo(q.lastSeenAt)}</span>
                    </span>
                  </span>
                  <Icon name="chevron" size={16} className="rv-chev" />
                </button>
              );
            })}
          </div>
        </section>

        <section aria-label="Selected item" ref={detailRef} className="rv-detail-col">
          <div className="tile-label rv-col-label" aria-hidden><b>06</b>Review</div>
          {selected ? <Detail key={selected.id} item={selected} onDone={(msg) => { toast.show(msg); setSel(null); load(); }} /> : (
            <div className="tile rv-empty rv-empty-detail">
              <span className="rv-empty-orb rv-empty-orb-muted"><Icon name="doc" size={26} stroke={2} /></span>
              <p className="title-3">Select a message</p>
              <p className="subhead secondary">Pick an item from the queue to review it.</p>
            </div>
          )}
        </section>
      </div>

      <div className="tile-label rv-section"><b aria-hidden>07</b>Audit log</div>
      <div className="tile rv-audit">
        {!data && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 18, margin: "14px 20px" }} />)}
        {data && data.audit.length === 0 && <p className="subhead secondary" style={{ margin: 0, padding: "18px 20px" }}>No activity yet.</p>}
        {(data?.audit ?? []).slice(0, 8).map((a, i) => (
          <div className="rv-log" key={i}>
            <span className="rv-log-dot" aria-hidden />
            <span className="mono footnote tertiary rv-log-time">{timeAgo(a.at)}</span>
            <span className="rv-log-main subhead"><strong>{a.actor}</strong> {a.action}{a.ref ? <span className="mono rv-ref"> {a.ref}</span> : null}</span>
            {a.detail && <span className="footnote tertiary rv-log-detail">{a.detail}</span>}
          </div>
        ))}
      </div>
      <p className="section-foot">Every verdict, draft and post is logged with the reviewer ID.</p>
      <BodyPortal>{toast.node}</BodyPortal>
    </div>
  );
}

function Detail({ item, onDone }: { item: Item; onDone: (msg: string) => void }) {
  const [draft, setDraft] = useState<DebunkDraft | null>(item.draft ?? null);
  const [drafting, setDrafting] = useState(false);
  const [claim, setClaim] = useState(item.draft?.claim ?? "");
  const [rating, setRating] = useState<Rating>(item.draft?.rating ?? "false");
  const [summary, setSummary] = useState<Partial<Record<Lang, string>>>({ en: item.draft?.summaryEn ?? "" });
  const [reply, setReply] = useState(item.draft?.reply.en ?? "");
  const [tab, setTab] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const [fresh, setFresh] = useState(0);
  const open = item.status === "open";

  function apply(d: DebunkDraft) {
    setDraft(d);
    setClaim(d.claim);
    setRating(d.rating);
    setSummary({ en: d.summaryEn, pcm: d.reply.pcm, ha: d.reply.ha, yo: d.reply.yo, ig: d.reply.ig });
    setReply(d.reply.en ?? "");
  }
  useEffect(() => {
    if (item.draft) apply(item.draft);
  }, [item.draft]);

  async function makeDraft() {
    setDrafting(true);
    setErr(null);
    try {
      apply(await api<DebunkDraft>(`/api/queue/${item.id}/draft`, { method: "POST" }));
      setFresh((n) => n + 1);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setDrafting(false);
    }
  }

  async function approve() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/queue/${item.id}/approve`, { json: { claim, rating, summary: { ...summary, en: summary.en ?? "" }, reply } });
      setPublished(true);
      const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => onDone(`Published. ${item.ticket} is answered, and every future copy will be too.`), reduce ? 600 : 1900);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function dismiss() {
    setBusy(true);
    try {
      await api(`/api/queue/${item.id}/dismiss`, { json: { note: "Not an election-information claim" } });
      onDone(`${item.ticket} dismissed`);
    } finally {
      setBusy(false);
    }
  }

  const features = Object.entries(item.features ?? {}) as [keyof TriageFeatures, number][];
  const ready = !!claim.trim() && !!summary.en?.trim();

  return (
    <article className="rv-detail" style={{ "--rc": riskColor(item.score) } as CSSProperties}>
      <div className="tile rv-detail-head">
        <ScoreRing score={item.score} large />
        <div className="rv-detail-id">
          <div className="tile-label">{riskLabel(item.score)} risk · {item.copies} {item.copies === 1 ? "report" : "reports"}</div>
          <div className="rv-ticket mono">{item.ticket}</div>
          <div className="rv-meta">
            {item.claimedIssuer && <span className="pill pill-orange">Claims {item.claimedIssuer}</span>}
            {item.xPostIds.length > 0 && <span className="pill pill-blue">On X · {item.xPostIds.length} thread{item.xPostIds.length > 1 ? "s" : ""}</span>}
            {item.region && <span className="pill">{item.region}</span>}
            <span className="pill">{LANG_NAMES[item.lang]}</span>
            <span className="caption tertiary">First seen {timeAgo(item.createdAt)}</span>
          </div>
        </div>
      </div>

      <div className="rv-detail-body">
        <div className="tile rv-quote-tile">
        <div className="tile-label">The message</div>
        <blockquote className="rv-quote">{item.text}</blockquote>
        <p className="caption tertiary rv-privacy"><Icon name="lock" size={12} />Sender details removed before storage. Deleted automatically after the retention period.</p>
        </div>

        {(item.reasons.length > 0 || features.length > 0) && (
          <div className="tile rv-why">
            <div className="tile-label">Why it is ranked here</div>
            {item.reasons.length > 0 && (
              <ul className="rv-reasons">{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            )}
            {features.length > 0 && (
              <div className="rv-signals">
                {features.map(([k, v]) => (
                  <div key={k} className="rv-signal">
                    <span className="caption secondary">{FEATURE_LABELS[k] ?? k}</span>
                    <span className="rv-signal-bar"><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%` }} /></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {item.hint && (
          <div className="rv-note">
            <Icon name="search" size={18} style={{ color: "var(--tint)", flex: "none" }} />
            <span className="subhead">Possibly related fact-check (below the public threshold, score {item.hint.score}): “{item.hint.claim}”</span>
          </div>
        )}
        {item.evidence.length > 0 && (
          <div className="tile rv-evidence">
            <div className="tile-label">Related signed notices</div>
            {item.evidence.map((m) => <NoticeCard key={m.messageId} m={m} />)}
          </div>
        )}
      </div>

      {open && (
        <div className="tile rv-editor">
          <div className="rv-editor-head">
            <div>
              <div className="tile-label">Verdict</div>
              <h3 className="rv-h">Write what voters will see</h3>
            </div>
            <button className={`rv-ai${drafting ? " is-busy" : ""}`} onClick={makeDraft} disabled={drafting}>
              <Icon name="sparkles" size={16} stroke={2} className="rv-ai-icon" />
              {drafting ? "Drafting…" : draft ? "Redraft" : "Draft with AI"}
            </button>
          </div>

          {drafting && (
            <div className="rv-drafting" aria-live="polite">
              <div className="hstack" style={{ gap: 8 }}><span className="typing" aria-hidden><i /><i /><i /></span><span className="footnote secondary">Reading signed evidence and drafting a neutral verdict…</span></div>
              <div className="skeleton" style={{ height: 12, width: "92%" }} />
              <div className="skeleton" style={{ height: 12, width: "78%" }} />
              <div className="skeleton" style={{ height: 12, width: "64%" }} />
            </div>
          )}
          {draft && !drafting && (
            <p className="rv-draft-note footnote" key={fresh}>
              <span className="rv-ai-badge"><Icon name="sparkles" size={12} stroke={2} />AI</span>
              Drafted by {draft.generator === "tabbat-model" ? "Tabbat's own model" : draft.generator === "claude" ? "Claude" : "the offline template"} from signed evidence. Edit before approving; nothing is public until you approve.
            </p>
          )}

          <div className={`rv-fields${fresh ? " rv-fresh" : ""}`} key={`f${fresh}`}>
            <label className="field"><span>Claim, in neutral words</span><input className="input" value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="e.g. INEC has moved polling units in Surulere" /></label>
            <div className="field"><span>Rating</span>
              <div className="rv-ratings" role="group" aria-label="Rating">
                {RATINGS.map((r) => (
                  <button key={r.value} type="button" className="rv-rating" aria-pressed={rating === r.value} onClick={() => setRating(r.value)} style={{ "--vc": r.color } as CSSProperties}>
                    <span className="rv-rating-dot" aria-hidden />
                    <span className="rv-rating-label">{r.label}</span>
                    <span className="rv-rating-hint">{r.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field"><span>What voters will read</span>
              <Segmented label="Summary language" value={tab} onChange={setTab} options={SUMMARY_LANGS.map((l) => ({ value: l, label: `${LANG_NAMES[l]}${summary[l]?.trim() ? " ✓" : ""}` }))} />
              <textarea className="textarea" value={summary[tab] ?? ""} onChange={(e) => setSummary((s) => ({ ...s, [tab]: e.target.value }))} placeholder={tab === "en" ? "Required" : `Optional; falls back to English. Native-speaker review recommended.`} />
            </div>
            <label className="field">
              <span className="rv-field-row">Reply posted on X (in every thread that asked)<span className={`rv-chars tabular${reply.length > 260 ? " is-near" : ""}`}>{reply.length}/280</span></span>
              <textarea className="textarea" style={{ minHeight: 76 }} maxLength={280} value={reply} onChange={(e) => setReply(e.target.value)} />
            </label>
          </div>
          {err && <p className="rv-err footnote" role="alert"><Icon name="warning" size={15} />{err}</p>}
          <div className="rv-actions">
            <button className="btn btn-gray" onClick={dismiss} disabled={busy}><Icon name="xmark" size={16} />Dismiss</button>
            <span className="spacer" />
            <button className="btn btn-green btn-lg rv-approve" onClick={approve} disabled={busy || !ready}>
              {busy && !published ? <span className="rv-spin" aria-hidden /> : <Icon name="check" size={18} stroke={2.4} />} Approve &amp; Publish
            </button>
          </div>
          {!ready && <p className="caption tertiary" style={{ margin: 0, textAlign: "right" }}>Add a claim and an English summary to publish.</p>}
        </div>
      )}
      {!open && item.resolution && (
        <div className={`tile rv-resolved rv-resolved-${item.status}`}>
          <span className="rv-resolved-icon"><Icon name={item.status === "resolved" ? "seal" : "xmark"} size={18} stroke={2} /></span>
          <p className="subhead secondary" style={{ margin: 0 }}>{item.status === "resolved" ? "Published" : "Dismissed"} by {item.resolution.reviewerId} · {timeAgo(item.resolution.at)}{item.resolution.note ? ` · ${item.resolution.note}` : ""}</p>
        </div>
      )}

      {published && (
        <div className="rv-success" role="status" aria-live="polite">
          <div className="rv-burst" aria-hidden>
            <span className="rv-burst-ring" />
            <span className="rv-burst-ring rv-burst-ring-2" />
            {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ "--a": `${i * 30}deg` } as CSSProperties} />)}
            <span className="rv-burst-core"><Icon name="check" size={38} stroke={2.8} /></span>
          </div>
          <div className="tile-label">Verdict published</div>
          <p className="rv-success-title">{item.ticket} is <span className="grad-text">answered</span></p>
          <p className="subhead secondary" style={{ margin: 0, maxWidth: "36ch" }}>Every future copy, on every channel, now gets this verdict automatically.</p>
        </div>
      )}
    </article>
  );
}
