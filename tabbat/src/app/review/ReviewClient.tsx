"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { BodyPortal, SignIn, StaffGate, StaffHero, StaffSkeleton, StaffUser, useSession } from "@/components/SignIn";
import { NoticeCard } from "@/components/Verdict";
import { CountUp, Segmented, api, spotlight, timeAgo, useToast, scrollStyle } from "@/components/ui";
import { ENDED, formOf, isSignedOut, openTicket, useSessionEnd, type Form } from "./keep";
import { auditLabel } from "@/lib/audit-labels";
import { LANG_NAMES, type AuditEvent, type DebunkDraft, type Lang, type PublicMessage, type QueueItem, type Rating, type TriageFeatures } from "@/lib/types";

type Item = Omit<QueueItem, "proposal"> & { hint?: { factCheckId: string; claim: string; score: number }; evidence: PublicMessage[]; proposal?: NonNullable<QueueItem["proposal"]> & { proposerName?: string; mine?: boolean } };
interface QueueResponse {
  /** Two-person rule: one person proposes a verdict, a different approver publishes it. */
  twoPersonRule?: boolean;
  items: Item[];
  trends: { itemId: string; ticket: string; text: string; region?: string; lastHour: number; copies: number }[];
  audit: (AuditEvent & { actorName?: string; proposerName?: string })[];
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
  keyword: "Alarm word",
  stayAway: "Tells people to stay away",
  threat: "Threat or arrest",
  scam: "Asks for data or money",
  fakeMethod: "Fake way to vote",
  rule: "States a voting rule",
  officialForm: "Looks official",
  denial: "Denial (lowers rank)",
  question: "Question (lowers rank)",
  asAnnounced: "As announced before (lowers rank)",
};

const RATINGS: { value: Rating; label: string; hint: string; color: string }[] = [
  { value: "false", label: "False", hint: "Contradicted by signed notices", color: "var(--red)" },
  { value: "misleading", label: "Misleading", hint: "Real facts, wrong conclusion", color: "var(--orange)" },
  { value: "missing-context", label: "Missing context", hint: "True but incomplete", color: "var(--label-2)" },
  { value: "true", label: "True", hint: "Confirmed by evidence", color: "var(--green)" },
];

/** Short preview for lists; the full text is always in the detail. */
function clip(s: string, max = 64) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).replace(/[\s,.;:!?]+$/, "")}…`;
}

const QUEUE_SHOWN = 6;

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
  const [all, setAll] = useState(false);
  const spreadRef = useRef<HTMLDetailsElement>(null);
  const toast = useToast();
  const detailRef = useRef<HTMLElement>(null);
  // Typed text, by ticket. It survives refreshes, other tickets and a session that ends.
  const edits = useRef(new Map<string, Form>());
  const unsaved = () => [...edits.current.values()].some((f) => f.dirty);
  const shown = useRef<Item | null>(null);
  const selRef = useRef(sel);
  selRef.current = sel;
  const statusRef = useRef(status);
  statusRef.current = status;
  const { ended, leave } = useSessionEnd(session, loading, () => { edits.current.clear(); setSel(null); });

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const next = await api<QueueResponse>(`/api/queue?status=${status}`);
      if (statusRef.current === status) setData(next);
    } catch (e) {
      // The session ended: show sign-in, not the old queue.
      if (isSignedOut(e)) void refresh();
    }
  }, [session, status, refresh]);

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!session) {
      setData(null);
      shown.current = null;
    }
  }, [session]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (unsaved()) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const items = useMemo(() => data?.items ?? [], [data]);
  // The first ticket is chosen once. A riskier message arriving later must not take its place.
  useEffect(() => {
    if (status === "open" && !sel && items.length) setSel(items[0].id);
  }, [items, sel, status]);
  const selected = openTicket(items, sel, shown.current);
  const gone = Boolean(data && selected && !items.some((i) => i.id === selected.id));
  useEffect(() => {
    shown.current = selected ?? null;
  }, [selected]);

  function signOutAsked() {
    if (unsaved() && !window.confirm("Sign out? Text you have not published will be lost.")) return;
    leave();
    void signOut();
  }

  function pick(id: string) {
    setSel(id);
    // On narrow screens the detail panel sits below the queue; bring it into view.
    if (typeof window !== "undefined" && window.innerWidth < 1100) setTimeout(() => detailRef.current?.scrollIntoView({ behavior: scrollStyle(), block: "start" }), 30);
  }

  if (loading) return <StaffSkeleton />;
  if (!session)
    return (
      <StaffGate
        eyebrow="Fact-check desk"
        title="Where people"
        accent="decide"
        sub={ended ? <span role="alert">{ENDED(ended, unsaved())}</span> : "AI ranks and drafts. People decide."}
        points={[
          { icon: "flame", title: "Riskiest first", text: "" },
          { icon: "sparkles", title: "You approve", text: "" },
          { icon: "repost", title: "Answer once", text: "" },
        ]}
      >
        <SignIn role="reviewer" info={info!} onDone={refresh} />
      </StaffGate>
    );

  const high = items.filter((q) => q.score >= 0.7).length;
  const kpis: { icon: IconName; label: string; value: number; color: string }[] = [
    { icon: "tray", label: "Open", value: items.length, color: "var(--on-lime)" },
    { icon: "warning", label: "High risk", value: high, color: "var(--red)" },
    { icon: "people", label: "Copies", value: items.reduce((a, q) => a + q.copies, 0), color: "var(--label-2)" },
  ];

  return (
    <div className="rv">
      <div className={`rv-top${status === "open" ? "" : " rv-top-solo"}`}>
      <StaffHero eyebrow="Fact-check desk" title="Review" accent="queue">
        <div className="rv-hero-actions">
          <span className="pill pill-green pill-live">Live</span>
          <StaffUser name={session.name} role="reviewer" onSignOut={signOutAsked} />
        </div>
      </StaffHero>

      {status === "open" && (data
        ? kpis.map((k, i) => (
            <div key={k.label} className={`tile rv-kpi${i === 0 ? " tile-lime rv-kpi-main" : " spotlight"}`} onPointerMove={spotlight} style={{ "--kc": k.color } as CSSProperties}>
              <div className="rv-kpi-top"><span className="tile-label">{k.label}</span><span className="rv-kpi-icon"><Icon name={k.icon} size={20} stroke={1.8} /></span></div>
              <div className="tile-num"><CountUp value={k.value} /></div>
            </div>
          ))
        : [0, 1, 2].map((i) => <div key={i} className={`skeleton rv-kpi-skel${i === 0 ? " rv-kpi-main" : ""}`} />))}
      </div>

      {data && data.trends.length > 0 && (
        <div className="rv-spread">
        <details ref={spreadRef}>
          <summary>
            <span className="rv-alert-orb"><Icon name="flame" size={18} stroke={2} /></span>
            <span className="rv-spread-t" role="alert">{data.trends.length} spreading fast</span>
            <span className="rv-spread-r">{[...new Set(data.trends.map((t) => t.region).filter(Boolean))].join(" · ")}</span>
            <Icon name="chevron" size={16} stroke={2.2} className="rv-spread-chev" />
          </summary>
          <div className="rv-alerts">
          {data.trends.map((t) => (
            <div key={t.itemId} className="rv-alert">
              <div className="rv-alert-main">
                <div className="rv-alert-title">
                  {t.region && <strong>{t.region}</strong>}
                  <span className="rv-rate tabular">{t.lastHour} in the last hour</span>
                </div>
                <div className="footnote secondary rv-alert-text">“{t.text.slice(0, 140)}{t.text.length > 140 ? "…" : ""}”</div>
              </div>
              <button className="btn btn-sm btn-destructive" onClick={() => { if (spreadRef.current) spreadRef.current.open = false; if (status !== "open") { setData(null); setStatus("open"); } pick(t.itemId); }}>Review<Icon name="chevron" size={14} stroke={2.4} /></button>
            </div>
          ))}
          </div>
        </details>
        </div>
      )}

      <div className="rv-toolbar">
        <Segmented label="Queue" value={status} onChange={(s) => { setStatus(s); setSel(null); setAll(false); setData(null); }} options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Published" }, { value: "dismissed", label: "Dismissed" }]} />
        <span className="footnote secondary rv-count">
          {status === "open" && <Icon name="signal" size={14} stroke={2} />}
          {status === "open" ? "Riskiest first" : items.length}
        </span>
      </div>

      <div className="rv-work">
        <section aria-label="Queue" className="rv-queue">
          {!data && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 112, borderRadius: 22 }} />)}
          {data && items.length === 0 && (
            <div className="tile rv-empty">
              <span className="rv-empty-orb"><Icon name={status === "open" ? "check" : "tray"} size={28} stroke={2.2} /></span>
              <p className="title-3">{status === "open" ? "Queue is clear" : "Nothing yet"}</p>
            </div>
          )}
          <div className="rv-list stagger">
            {(all ? items : items.slice(0, QUEUE_SHOWN)).map((q) => {
              const on = selected?.id === q.id;
              return (
                <button key={q.id} className="rv-item" onClick={() => pick(q.id)} aria-current={on} style={{ "--rc": riskColor(q.score) } as CSSProperties}>
                  <ScoreRing score={q.score} />
                  <span className="rv-item-main">
                    <span className="rv-item-text subhead">{clip(q.text)}</span>
                    <span className="rv-meta">
                      <span className="rv-tid mono">{q.ticket}</span>
                      {q.copies > 1 && <span className="rv-copies" role="img" aria-label={`${q.copies} copies`}>×{q.copies}</span>}
                      <span className="caption tertiary">{timeAgo(q.lastSeenAt)}</span>
                    </span>
                  </span>
                  <Icon name="chevron" size={16} className="rv-chev" />
                </button>
              );
            })}
          </div>
          {items.length > QUEUE_SHOWN && <button className="btn btn-gray rv-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${items.length}`}</button>}
        </section>

        <section aria-label="Selected item" ref={detailRef} className="rv-detail-col">
          {selected ? <Detail key={selected.id} item={selected} rule={Boolean(data?.twoPersonRule)} onProposed={(msg) => { toast.show(msg); void load(); }} gone={gone} edits={edits.current} onSignedOut={refresh} onDone={(msg) => {
            toast.show(msg);
            edits.current.delete(selected.id);
            setData((d) => d && { ...d, items: d.items.filter((i) => i.id !== selected.id) });
            // Only leave this ticket if the person has not already opened another.
            if (selRef.current === selected.id) setSel(null);
            void load();
          }} /> : (
            <div className="tile rv-empty rv-empty-detail">
              <span className="rv-empty-orb rv-empty-orb-muted"><Icon name="doc" size={26} stroke={2} /></span>
              <p className="title-3">Select a message</p>
            </div>
          )}
        </section>
      </div>

      <details className="tile rv-fold rv-audit">
        <summary>Audit log<Icon name="chevron" size={16} stroke={2.2} className="rv-spread-chev" /></summary>
        {!data && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 18, margin: "14px 20px" }} />)}
        {data && data.audit.length === 0 && <p className="subhead secondary" style={{ margin: 0, padding: "18px 20px" }}>No activity yet.</p>}
        {(data?.audit ?? []).slice(0, 8).map((a, i) => (
          <div className="rv-log" key={i}>
            <span className="rv-log-dot" aria-hidden />
            <span className="mono footnote tertiary rv-log-time">{timeAgo(a.at)}</span>
            <span className="rv-log-main subhead"><strong>{a.actorName ?? a.actor}</strong> {auditLabel(a.action)}{a.proposerName ? <> (proposed by <strong>{a.proposerName}</strong>)</> : null}{a.ref ? <span className="mono rv-ref"> {a.ref}</span> : null}</span>
            {a.detail && <span className="footnote tertiary rv-log-detail">{a.detail}</span>}
          </div>
        ))}
      </details>
      <BodyPortal>{toast.node}</BodyPortal>
    </div>
  );
}

function Detail({ item, rule, gone, edits, onSignedOut, onDone, onProposed }: { item: Item; rule: boolean; gone: boolean; edits: Map<string, Form>; onSignedOut: () => void; onDone: (msg: string) => void; onProposed: (msg: string) => void }) {
  // Filled once when the ticket opens. After that only the person, or a click on Redraft, changes it.
  const [form, setForm] = useState<Form>(() => edits.get(item.id) ?? formOf(item.draft));
  const { draft, claim, rating, summary, reply } = form;
  const [drafting, setDrafting] = useState(false);
  const [tab, setTab] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const [fresh, setFresh] = useState(0);
  const open = item.status === "open";

  function keep(next: Form) {
    edits.set(item.id, next);
    setForm(next);
  }
  const change = (patch: Partial<Form>) => keep({ ...form, ...patch, dirty: true });
  function failed(e: unknown) {
    setErr(isSignedOut(e) ? "Your session ended. Sign in again; your text is kept." : (e as Error).message);
    if (isSignedOut(e)) onSignedOut();
  }

  async function makeDraft() {
    setDrafting(true);
    setErr(null);
    try {
      keep(formOf(await api<DebunkDraft>(`/api/queue/${item.id}/draft`, { method: "POST" })));
      setFresh((n) => n + 1);
    } catch (e) {
      failed(e);
    } finally {
      setDrafting(false);
    }
  }

  async function approve(confirm = false) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ pending?: boolean }>(`/api/queue/${item.id}/approve`, { json: confirm ? { confirm: true } : { claim, rating, summary: { ...summary, en: summary.en ?? "" }, reply } });
      if (r?.pending) {
        setBusy(false);
        onProposed(`${item.ticket} proposed. A different approver must approve it.`);
        return;
      }
      setPublished(true);
      const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => onDone(`${item.ticket} published`), reduce ? 600 : 1900);
    } catch (e) {
      failed(e);
      setBusy(false);
    }
  }

  async function dismiss() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/queue/${item.id}/dismiss`, { json: { note: "Not an election-information claim" } });
      onDone(`${item.ticket} dismissed`);
    } catch (e) {
      failed(e);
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
          </div>
        </div>
      </div>

      <div className="rv-detail-body">
        <div className="tile rv-quote-tile">
        <blockquote className="rv-quote">{item.text}</blockquote>
        </div>

          <details className="tile rv-fold">
            <summary>Why this score<Icon name="chevron" size={16} stroke={2.2} className="rv-spread-chev" /></summary>
            <div className="rv-why">
            <div className="rv-meta">
              <span className="pill">{LANG_NAMES[item.lang]}</span>
              {item.channels.map((c) => <span key={c} className="pill">{c}</span>)}
              <span className="caption tertiary">First seen {timeAgo(item.createdAt)}</span>
            </div>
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
            <p className="caption tertiary rv-privacy"><Icon name="lock" size={12} />Many phone numbers, emails and handles are removed. Names may remain. Deleted 30 days after last seen.</p>
            </div>
          </details>
        {item.hint && (
          <div className="rv-note">
            <Icon name="search" size={18} style={{ color: "var(--tint)", flex: "none" }} />
            <span className="subhead">Possible match, below public threshold ({item.hint.score}): “{item.hint.claim}”</span>
          </div>
        )}
        {item.evidence.length > 0 && (
          <details className="tile rv-fold">
            <summary><Icon name="seal" size={16} stroke={2} />Signed notices<span className="rv-codes mono">{item.evidence.map((m) => m.checkCode).join(" · ")}</span><Icon name="chevron" size={16} stroke={2.2} className="rv-spread-chev" /></summary>
            <div className="rv-evidence">{item.evidence.map((m) => <NoticeCard key={m.messageId} m={m} />)}</div>
          </details>
        )}
      </div>

      {open && (
        <div className="tile rv-editor">
          <div className="rv-editor-head">
            <h2 className="rv-h">Verdict</h2>
            <button className={`rv-ai${drafting ? " is-busy" : ""}`} onClick={makeDraft} disabled={drafting}>
              <Icon name="sparkles" size={16} stroke={2} className="rv-ai-icon" />
              {drafting ? "Drafting…" : draft ? "Redraft" : "AI draft"}
            </button>
          </div>

          {drafting && (
            <div className="rv-drafting" aria-live="polite">
              <div className="hstack" style={{ gap: 8 }}><span className="typing" aria-hidden><i /><i /><i /></span><span className="footnote secondary">Reading signed notices…</span></div>
              <div className="skeleton" style={{ height: 12, width: "92%" }} />
              <div className="skeleton" style={{ height: 12, width: "78%" }} />
              <div className="skeleton" style={{ height: 12, width: "64%" }} />
            </div>
          )}
          <div className={`rv-fields${fresh ? " rv-fresh" : ""}`} key={`f${fresh}`}>
            <label className="field"><span>Claim (neutral)</span><input className="input" readOnly={drafting || busy} value={claim} onChange={(e) => change({ claim: e.target.value })} placeholder="e.g. INEC has moved polling units in Surulere" /></label>
            <div className="field"><span>Rating</span>
              <div className="rv-ratings" role="group" aria-label="Rating">
                {RATINGS.map((r) => (
                  <button key={r.value} type="button" className="rv-rating" disabled={drafting || busy} aria-pressed={rating === r.value} title={r.hint} onClick={() => change({ rating: r.value })} style={{ "--vc": r.color } as CSSProperties}>
                    <span className="rv-rating-dot" aria-hidden />
                    <span className="rv-rating-label">{r.label}</span>
                    {rating === r.value && <span className="rv-rating-hint">{r.hint}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="field"><span>Voters will read</span>
              <Segmented label="Summary language" value={tab} onChange={setTab} options={SUMMARY_LANGS.map((l) => ({ value: l, label: `${LANG_NAMES[l]}${summary[l]?.trim() ? " ✓" : ""}` }))} />
              <textarea className="textarea" readOnly={drafting || busy} aria-label={`Voters will read, ${LANG_NAMES[tab]}`} value={summary[tab] ?? ""} onChange={(e) => change({ summary: { ...summary, [tab]: e.target.value } })} placeholder={tab === "en" ? "Required" : "Optional. English is used if empty. Ask a native speaker to check."} />
            </div>
            <label className="field">
              <span className="rv-field-row">Reply in X threads<span className={`rv-chars tabular${reply.length > 260 ? " is-near" : ""}`}>{reply.length}/280</span></span>
              <textarea className="textarea" readOnly={drafting || busy} style={{ minHeight: 76 }} maxLength={280} value={reply} onChange={(e) => change({ reply: e.target.value })} />
            </label>
          </div>
          {draft && !drafting && (
            <p className="rv-draft-note footnote" key={fresh}>
              <span className="rv-ai-badge"><Icon name="sparkles" size={12} stroke={2} />{draft.generator === "tabbat-model" ? "AI draft · Tabbat model" : draft.generator === "claude" ? "AI draft · Claude" : "Template draft"}</span>
              Not public until you approve.
            </p>
          )}
          {gone && !published && <p className="rv-err footnote" role="status"><Icon name="warning" size={15} />This ticket is no longer open. Someone else may have handled it. Your text stays here until you open another ticket.</p>}
          {rule && item.proposal && (
            <div className="tile rv-resolved" role="status">
              <span className="rv-resolved-icon"><Icon name="seal" size={18} stroke={2} /></span>
              <p className="subhead secondary" style={{ margin: 0, flex: 1 }}>
                Proposed by <strong>{item.proposal.proposerName ?? item.proposal.by}</strong> · {timeAgo(item.proposal.at)} · {item.proposal.rating}: “{item.proposal.claim}”.{" "}
                {item.proposal.mine ? "Waiting for a different approver." : "A different person must approve it before it is published."}
              </p>
              {!item.proposal.mine && <button className="btn btn-green" onClick={() => approve(true)} disabled={busy}>Approve proposal</button>}
            </div>
          )}
          {err && <p className="rv-err footnote" role="alert"><Icon name="warning" size={15} />{err}</p>}
          <div className="rv-actions">
            <button className="btn btn-gray" onClick={dismiss} disabled={busy}><Icon name="xmark" size={16} />Dismiss</button>
            <span className="spacer" />
            <button className="btn btn-green btn-lg rv-approve" onClick={() => approve()} disabled={busy || !ready}>
              {busy && !published ? <span className="rv-spin" aria-hidden /> : <Icon name="check" size={18} stroke={2.4} />} {rule ? "Propose for approval" : <>Approve &amp; publish</>}
            </button>
          </div>
          {!ready && <p className="caption tertiary" style={{ margin: 0, textAlign: "right" }}>Needs claim and English summary.</p>}
        </div>
      )}
      {!open && item.resolution && (
        <div className={`tile rv-resolved rv-resolved-${item.status}`}>
          <span className="rv-resolved-icon"><Icon name={item.status === "resolved" ? "seal" : "xmark"} size={18} stroke={2} /></span>
          <p className="subhead secondary" style={{ margin: 0 }}>{item.status === "resolved" ? "Published" : "Dismissed"} by {(item.resolution as { reviewerName?: string }).reviewerName ?? item.resolution.reviewerId} · {timeAgo(item.resolution.at)}{item.resolution.note ? ` · ${item.resolution.note}` : ""}</p>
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
          <p className="subhead secondary" style={{ margin: 0, maxWidth: "36ch" }}>Every future copy gets this verdict.</p>
        </div>
      )}
    </article>
  );
}
