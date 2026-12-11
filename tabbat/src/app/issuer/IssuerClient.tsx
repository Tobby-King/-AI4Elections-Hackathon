"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { BodyPortal, SignIn, StaffGate, StaffHero, StaffSkeleton, StaffUser, useSession } from "@/components/SignIn";
import { ENDED, isSignedOut, useSessionEnd } from "@/app/review/keep";
import { CountUp, Sheet, api, fmtDate, useCopy, useToast } from "@/components/ui";
import { LANG_NAMES, LANGS, type Issuer, type Lang, type PublicMessage } from "@/lib/types";

const STATUS_PILL: Record<string, string> = { current: "pill-green", expired: "pill-orange", superseded: "pill-orange", revoked: "pill-red", "not-yet-valid": "pill-blue" };

const SIGN_STEPS = [
  { label: "Fingerprint the words" },
  { label: "Sign with your key" },
  { label: "Add to public registry" },
];

function today(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function broadcastText(m: PublicMessage) {
  return `${m.text}\n\nCheck: ${m.checkCode} at tabbat.ng or SMS it to 32082`;
}

/** Hex preview of the text being signed, for the signing animation only. */
/** A registry change waiting for a second person (two-person rule). */
type Pending = { id: string; proposedBy: string; proposedByName?: string; mine?: boolean; at: string; action: { kind: "sign"; req: { title: string } } | { kind: "revoke"; messageId: string } | { kind: "rotate"; compromised: boolean } };

async function sha256Hex(s: string) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
  }
}

function prefersReduced() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function IssuerClient() {
  const { info, session, refresh, signOut, loading } = useSession("issuer");
  const [data, setData] = useState<{ messages: PublicMessage[]; issuer?: Issuer } | null>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [from, setFrom] = useState(today());
  const [until, setUntil] = useState(today(30));
  const [supersedes, setSupersedes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [signed, setSigned] = useState<PublicMessage | null>(null);
  const [revoking, setRevoking] = useState<PublicMessage | null>(null);
  const [reason, setReason] = useState("");
  const [keySheet, setKeySheet] = useState(false);
  const [all, setAll] = useState(false);
  const [step, setStep] = useState(0);
  const [hash, setHash] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  // Two-person rule: changes one person proposed, waiting for another person from the same issuer.
  const [pending, setPending] = useState<Pending[]>([]);
  const { copied, copy } = useCopy();
  const toast = useToast();
  const showToast = toast.show;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const unsaved = Boolean(title.trim() || text.trim());
  // Another issuer must not sign the last one's words.
  const { ended, leave } = useSessionEnd(session, loading, () => { setTitle(""); setText(""); setSupersedes(""); setRevoking(null); setReason(""); setSigned(null); });
  function failed(e: unknown) {
    if (isSignedOut(e)) void refresh();
  }

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setData(await api("/api/issuer/messages"));
      setPending((await api<{ pending: Pending[] }>("/api/issuer/pending")).pending);
    } catch (e) {
      if (isSignedOut(e)) return void refresh();
      showToast((e as Error).message, "warning");
    }
  }, [session, showToast, refresh]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (session) return;
    setData(null);
    setKeySheet(false);
    setRevoking(null);
    setSigned(null);
  }, [session]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function sign() {
    setBusy(true);
    setErr(null);
    setStep(0);
    setHash("");
    const reduce = prefersReduced();
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => setStep(1), reduce ? 0 : 650), setTimeout(() => setStep(2), reduce ? 0 : 1300)];
    sha256Hex(text).then(setHash);
    try {
      const [m] = await Promise.all([
        api<PublicMessage | { pending: Pending }>("/api/issuer/sign", { json: { title, text, lang, validFrom: `${from}T00:00:00+01:00`, validUntil: `${until}T23:59:59+01:00`, supersedes: supersedes || undefined } }),
        new Promise((r) => setTimeout(r, reduce ? 0 : 1900)),
      ]);
      if ("pending" in m) {
        showToast("Proposed. Another person from your issuer must approve it before it is signed.");
      } else {
        setStep(3);
        await new Promise((r) => setTimeout(r, reduce ? 0 : 350));
        setSigned(m);
        setFresh(m.messageId);
      }
      setTitle("");
      setText("");
      setSupersedes("");
      await load();
    } catch (e) {
      setErr(isSignedOut(e) ? null : (e as Error).message);
      failed(e);
    } finally {
      timers.current.forEach(clearTimeout);
      setBusy(false);
    }
  }

  async function revoke() {
    if (!revoking) return;
    let r: { pending?: Pending };
    try {
      r = await api("/api/issuer/revoke", { json: { messageId: revoking.messageId, reason } });
    } catch (e) {
      failed(e);
      return toast.show((e as Error).message, "warning");
    }
    setRevoking(null);
    setReason("");
    toast.show(r?.pending ? `Withdrawal of ${revoking.checkCode} proposed. Another person must approve it.` : `${revoking.checkCode} revoked`);
    await load();
  }

  async function rotate(compromised: boolean) {
    let r: { keyId: string; pending?: Pending };
    try {
      r = await api<{ keyId: string; pending?: Pending }>("/api/issuer/rotate", { json: { compromised } });
    } catch (e) {
      failed(e);
      return toast.show((e as Error).message, "warning");
    }
    setKeySheet(false);
    toast.show(r.pending ? "Key change proposed. Another person from your issuer must approve it." : compromised ? `Key revoked. New key ${r.keyId}. Notices signed with the old key now show as withdrawn.` : `Key rotated to ${r.keyId}`);
    await load();
  }

  async function decide(p: Pending, decision: "approve" | "reject") {
    try {
      await api("/api/issuer/pending", { json: { id: p.id, decision } });
    } catch (e) {
      failed(e);
      return toast.show((e as Error).message, "warning");
    }
    toast.show(decision === "approve" ? "Approved and done" : "Rejected");
    await load();
  }

  if (loading) return <StaffSkeleton />;
  if (!session)
    return (
      <StaffGate
        eyebrow="Issuer console"
        title="Make every notice"
        accent="provable"
        sub={ended ? <span role="alert">{ENDED(ended, unsaved)}</span> : "Sign a notice. Voters can check it."}
        points={[
          { icon: "seal", title: "Changes are caught", text: "" },
          { icon: "chain", title: "Public registry", text: "" },
          { icon: "refresh", title: "Revoke or replace", text: "" },
        ]}
      >
        <SignIn role="issuer" info={info!} onDone={refresh} />
      </StaffGate>
    );

  const messages = data?.messages ?? [];
  const current = messages.filter((m) => m.status === "current");
  const activeKey = data?.issuer?.keys.find((k) => k.status === "active");
  const oldKeys = (data?.issuer?.keys ?? []).filter((k) => k.status !== "active");
  const smsParts = Math.ceil((text.length + 50) / 153);
  const canSign = text.trim().length >= 20 && !!title.trim();

  return (
    <div className="is">
      <div className="is-top">
      <StaffHero eyebrow="Issuer console" title="Sign a" accent="notice">
        <StaffUser name={session.name} role="issuer" onSignOut={() => { if (unsaved && !window.confirm("Sign out? The notice you have not signed will be lost.")) return; leave(); void signOut(); }} />
      </StaffHero>
          <div className="tile tile-lime is-keycard">
            <div className="is-key-top">
              <span className="tile-label">Signing key</span>
              <span className="pill pill-live">Active</span>
            </div>
            {activeKey ? <div className="is-key-id mono">{activeKey.keyId}</div> : <div className="skeleton" style={{ height: 26, width: "60%", marginTop: 6 }} />}
            <div className="is-key-foot">
              <span className="footnote secondary">Since {activeKey ? fmtDate(activeKey.addedAt) : "…"}</span>
              <button className="btn btn-gray btn-sm" onClick={() => setKeySheet(true)}><Icon name="gear" size={15} />Manage</button>
            </div>
          </div>
        {([["Current", current.length, "seal", "var(--brand)"], ["Signed", messages.length, "pen", "var(--label-2)"], ["Revoked", messages.filter((m) => m.status === "revoked").length, "trash", "var(--red)"]] as const).map(([l, v, icon, c]) => (
          <div key={l} className="tile is-stat" style={{ "--kc": c } as CSSProperties}>
            <div className="is-stat-top"><span className="tile-label">{l}</span><Icon name={icon} size={20} stroke={1.8} /></div>
            <div className="tile-num">{data ? <CountUp value={v} /> : "–"}</div>
          </div>
        ))}
      </div>

      <div className="is-studio">
        <section className="is-main">
          <div className={`tile is-compose${busy ? " is-busy" : ""}`}>
            <form className="is-form" onSubmit={(e) => { e.preventDefault(); sign(); }} aria-busy={busy}>
              <div className="is-compose-head">
                <span className="is-orb"><Icon name="pen" size={18} stroke={2} /></span>
                <h2 className="is-h">New notice</h2>
              </div>
              <label className="field"><span>Title</span><input className="input" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Polling unit relocation, Ikeja Ward 4" /></label>
              <label className="field">
                <span>Message, sent exactly</span>
                <textarea className="textarea" required maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 150 }} placeholder="INEC Lagos: …" />
              </label>
              <div className="is-meter">
                <span className="footnote secondary tabular">{text.length} characters · ~{smsParts} SMS</span>
                <span className="is-sms" aria-hidden>{Array.from({ length: Math.min(Math.max(smsParts, 1), 10) }, (_, i) => <i key={i} data-on={text.length > 0} />)}</span>
              </div>
              <div className="is-grid-2">
                <label className="field"><span>Valid from</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="field"><span>Valid until</span><input className="input" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
              </div>
              <div className="is-grid-2">
                <label className="field"><span>Language</span>
                  <select className="select" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}</select>
                </label>
                <label className="field"><span>Replaces</span>
                  <select className="select" value={supersedes} onChange={(e) => setSupersedes(e.target.value)}>
                    <option value="">None</option>
                    {current.map((m) => <option key={m.messageId} value={m.messageId}>{m.checkCode} · {m.title}</option>)}
                  </select>
                </label>
              </div>

              {(title.trim() || text.trim()) && <div className="is-preview" role="group" aria-label="Broadcast preview">
                <div className="is-preview-head"><span className="tile-label">Preview</span></div>
                <div className="is-bubble">
                  {title.trim() && <strong className="is-bubble-title">{title}</strong>}
                  <span className={text.trim() ? "" : "tertiary"}>{text.trim() || "Your message"}</span>
                  <span className="is-bubble-code">Check: <span className="is-code-slot">••••••</span> at tabbat.ng or SMS it to 32082</span>
                </div>
              </div>}

              {err && <p className="is-err footnote" role="alert"><Icon name="warning" size={15} />{err}</p>}
              <button className="btn btn-filled btn-lg is-sign" disabled={busy || !canSign}>
                {busy ? <span className="is-spin" aria-hidden /> : <Icon name="seal" size={20} />} Sign &amp; publish
              </button>
              <p className="footnote secondary is-fine"><Icon name="lock" size={13} />Cannot be edited after signing, only revoked or replaced.</p>
            </form>

            {busy && (
              <div className="is-signing" role="status" aria-live="polite">
                <div className="is-seal-anim" aria-hidden>
                  <span className="is-seal-ring" />
                  <span className="is-seal-ring is-seal-ring-2" />
                  <span className="is-seal-core"><Icon name={step >= 3 ? "check" : "seal"} size={34} stroke={2.2} /></span>
                </div>
                <div className="tile-label">Signing</div>
                <div className="is-hash mono" aria-hidden>{hash ? hash.match(/.{1,8}/g)?.join(" ") : "········ ········ ········ ········"}</div>
                <ol className="is-steps">
                  {SIGN_STEPS.map((s, i) => (
                    <li key={s.label} data-state={step > i ? "done" : step === i ? "active" : "todo"}>
                      <span className="is-step-dot">{step > i ? <Icon name="check" size={13} stroke={3} /> : i + 1}</span>
                      <span><span className="is-step-label">{s.label}</span></span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>

        <aside className="is-side">
          {pending.length > 0 && (
            <div className="tile is-msgs-tile">
              <div className="is-msgs-title"><span className="tile-label">Waiting for a second person</span></div>
              <div className="is-msgs">
                {pending.map((p) => (
                  <div key={p.id} className="is-msg">
                    <div className="is-msg-main">
                      <div className="subhead is-msg-title">{p.action.kind === "sign" ? `Sign: ${p.action.req.title}` : p.action.kind === "revoke" ? "Withdraw a notice" : p.action.compromised ? "Replace a compromised key" : "Replace the key"}</div>
                      <div className="caption tertiary">Proposed by {p.proposedByName ?? p.proposedBy}{p.mine ? " (you): another person must approve" : ""}</div>
                    </div>
                    <div className="is-msg-actions">
                      {!p.mine && <button className="btn btn-green" onClick={() => decide(p, "approve")}>Approve</button>}
                      <button className="btn btn-gray" onClick={() => decide(p, "reject")}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="tile is-msgs-tile">
            <div className="is-msgs-title"><span className="tile-label">Your notices</span></div>
            <div className="is-msgs stagger">
              {!data && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 92, borderRadius: 18 }} />)}
              {data && messages.length === 0 && (
                <div className="is-empty">
                  <span className="is-orb is-orb-muted"><Icon name="doc" size={20} /></span>
                  <p className="headline">No notices yet</p>
                </div>
              )}
              {(all ? messages : messages.slice(0, 4)).map((m) => (
                <div key={m.messageId} className={`is-msg${fresh === m.messageId ? " is-new" : ""}`} data-status={m.status}>
                  <div className="is-msg-main">
                    <div className="is-msg-top">
                      <span className="is-msg-code mono">{m.checkCode}</span>
                      <span className={`pill ${STATUS_PILL[m.status]}`}>{m.status.replace(/-/g, " ")}</span>
                    </div>
                    <div className="subhead is-msg-title">{m.title}</div>
                    <div className="caption tertiary">#{m.seq} · until {fmtDate(m.validUntil)}</div>
                  </div>
                  <div className="is-msg-actions">
                    <button className="is-icon-btn" aria-label={`Copy broadcast text for ${m.checkCode}`} onClick={() => { copy(broadcastText(m)); toast.show("Broadcast text copied"); }}><Icon name="copy" size={17} /></button>
                    {m.status !== "revoked" && <button className="is-icon-btn is-danger" aria-label={`Revoke ${m.checkCode}`} onClick={() => setRevoking(m)}><Icon name="trash" size={17} /></button>}
                  </div>
                </div>
              ))}
              {messages.length > 4 && <button className="btn btn-gray is-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${messages.length}`}</button>}
            </div>
          </div>
          {oldKeys.length > 0 && (
            <div className="is-oldkeys">
              {oldKeys.map((k) => (
                <div key={k.keyId} className="is-oldkey">
                  <Icon name="key" size={14} />
                  <span className="mono caption">{k.keyId}</span>
                  <span className={`pill ${k.status === "revoked" ? "pill-red" : ""}`}>{k.status}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      <BodyPortal>
      <Sheet open={!!signed} onClose={() => setSigned(null)} title="Signed" action={<button className="btn btn-plain" style={{ fontWeight: 600 }} onClick={() => setSigned(null)}>Done</button>}>
        {signed && (
          <div className="is-reveal">
            <div className="is-reveal-seal" aria-hidden>
              <span className="is-seal-ring" />
              <span className="is-seal-ring is-seal-ring-2" />
              <span className="is-reveal-core"><Icon name="check" size={36} stroke={2.6} /></span>
            </div>
            <div className="tile-label">Signed and published</div>
            <div className="is-code" role="img" aria-label={`Check code ${signed.checkCode}`}>
              {signed.checkCode.split("").map((ch, i) => <span key={i} style={{ animationDelay: `${0.25 + i * 0.08}s` }} aria-hidden>{ch}</span>)}
            </div>
            <p className="subhead secondary" style={{ margin: 0 }}>#{signed.seq} · valid until {fmtDate(signed.validUntil)}</p>
            <div className="tile-label is-reveal-label">Send this text</div>
            <div className="is-broadcast">{broadcastText(signed)}</div>
            <button className="btn btn-filled btn-block" onClick={() => copy(broadcastText(signed))}><Icon name={copied ? "check" : "copy"} size={18} />{copied ? "Copied" : "Copy text"}</button>
            <p className="footnote secondary" style={{ margin: 0 }}>Voters check by forwarding it, texting the code, or dialling *347*82#.</p>
          </div>
        )}
      </Sheet>

      <Sheet open={!!revoking} onClose={() => setRevoking(null)} title="Revoke message">
        {revoking && (
          <div className="stack">
            <div className="is-warn">
              <span className="is-warn-icon"><Icon name="warning" size={20} stroke={2} /></span>
              <p className="callout" style={{ margin: 0 }}>Voters will see <strong className="mono">{revoking.checkCode}</strong> was withdrawn. Logged publicly. Cannot be undone.</p>
            </div>
            <label className="field"><span>Reason (public)</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Published with the wrong date" /></label>
            <button className="btn btn-destructive btn-lg" onClick={revoke}><Icon name="trash" size={18} />Revoke {revoking.checkCode}</button>
          </div>
        )}
      </Sheet>

      <Sheet open={keySheet} onClose={() => setKeySheet(false)} title="Signing key">
        <div className="stack">
          <div className="is-keyopts">
            <button className="is-keyopt" onClick={() => rotate(false)}>
              <span className="icon-tile" style={{ background: "var(--tint)" }}><Icon name="repost" size={18} /></span>
              <span className="is-keyopt-main"><span className="headline">Rotate key</span><span className="footnote secondary">Signed notices stay valid.</span></span>
              <Icon name="chevron" size={16} className="is-keyopt-chev" />
            </button>
            <button className="is-keyopt is-keyopt-danger" onClick={() => rotate(true)}>
              <span className="icon-tile" style={{ background: "var(--red)" }}><Icon name="warning" size={18} /></span>
              <span className="is-keyopt-main"><span className="headline" style={{ color: "var(--red-text)" }}>Key compromised</span><span className="footnote secondary">Everything it signed shows as withdrawn. Re-sign what is current.</span></span>
              <Icon name="chevron" size={16} className="is-keyopt-chev" />
            </button>
          </div>
          <p className="section-foot">Both actions are public.</p>
          {activeKey?.publicKey && (
            <details className="rv-fold is-keydetails">
              <summary>Key details<Icon name="chevron" size={16} stroke={2.2} className="rv-spread-chev" /></summary>
              <p className="mono caption">Ed25519 · {activeKey.publicKey}</p>
              <p className="footnote secondary">Both actions are signed by the registry operator and written to the public chain. In production they need out-of-band confirmation.</p>
              <p className="footnote secondary">Demo keys are held on the server. Production keys move to an HSM or hardware security key.</p>
            </details>
          )}
        </div>
      </Sheet>
      {toast.node}
      </BodyPortal>
    </div>
  );
}
