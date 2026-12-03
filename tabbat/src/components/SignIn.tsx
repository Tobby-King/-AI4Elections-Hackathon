"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";
import { api } from "./ui";

export interface Session {
  role: "issuer" | "reviewer";
  id: string;
  name: string;
}

interface SessionInfo {
  session: Session | null;
  accounts: { issuer: { id: string; name: string }[]; reviewer: { id: string; name: string }[] };
  demoPasscode: string | null;
}

export function useSession(role: Session["role"]) {
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const refresh = useCallback(async () => setInfo(await api<SessionInfo>("/api/session")), []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const s = info?.session && info.session.role === role ? info.session : null;
  const signOut = async () => {
    await api("/api/session", { method: "DELETE" });
    await refresh();
  };
  return { info, session: s, refresh, signOut, loading: info === null };
}

/** Renders children into <body> so fixed overlays (sheets, toasts) escape any transformed ancestor. */
export function BodyPortal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}

/** Two-letter monogram for an account name, e.g. "INEC Lagos" -> "IL". */
export function initials(name: string) {
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Page hero used by the staff screens: a dotted tile with a label, a huge title, a subtitle and actions. */
export function StaffHero({ eyebrow, title, accent, sub, children }: { eyebrow: string; title: string; accent: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="tile si-hero">
      <div className="si-hero-top">
        <div className="tile-label"><b aria-hidden>00</b>{eyebrow}</div>
        {children}
      </div>
      <div className="si-hero-main">
        <h1 className="si-display">{title} <span className="grad-text">{accent}</span></h1>
        {sub && <p className="callout secondary">{sub}</p>}
      </div>
    </header>
  );
}

/** Signed-in identity chip plus sign-out. */
export function StaffUser({ name, role, onSignOut }: { name: string; role: Session["role"]; onSignOut: () => void }) {
  return (
    <div className="si-user">
      <span className={`si-avatar si-avatar-${role}`} aria-hidden>{initials(name)}</span>
      <span className="si-user-text">
        <span className="si-user-name">{name}</span>
        <span className="si-user-role">{role === "issuer" ? "Issuer" : "Fact-checker"} · signed in</span>
      </span>
      <button className="btn btn-gray btn-sm btn-icon si-out" onClick={onSignOut} aria-label="Sign Out" title="Sign Out"><Icon name="logout" size={16} /></button>
    </div>
  );
}

/** Signed-out bento: hero tile, the sign-in tile, and three short numbered points. */
export function StaffGate({ eyebrow, title, accent, sub, points, children }: { eyebrow: string; title: string; accent: string; sub: ReactNode; points: { icon: IconName; title: string; text: string }[]; children: ReactNode }) {
  return (
    <div className="si-gate">
      <header className="tile si-gate-head">
        <div className="tile-label"><b aria-hidden>00</b>{eyebrow}</div>
        <h1 className="si-display">{title} <span className="grad-text">{accent}</span></h1>
        <p className="callout secondary">{sub}</p>
      </header>
      {children}
      <ul className="si-points stagger">
        {points.map((p, i) => (
          <li key={p.title} className={i === 0 ? "tile tile-lime" : "tile"}>
            <span className="si-point-top"><span className="tile-label" aria-hidden><b>0{i + 1}</b></span><Icon name={p.icon} size={22} stroke={1.8} /></span>
            <span className="si-point-text"><strong>{p.title}</strong><span className="footnote">{p.text}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Skeleton shown while the session loads. */
export function StaffSkeleton() {
  return (
    <div className="si-skel" aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ width: 120, height: 12 }} />
      <div className="skeleton" style={{ width: "min(420px, 80%)", height: 40, marginTop: 14 }} />
      <div className="skeleton" style={{ width: "min(560px, 95%)", height: 14, marginTop: 14 }} />
      <div className="si-skel-grid">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 132, borderRadius: 22 }} />)}
      </div>
    </div>
  );
}

export function SignIn({ role, info, onDone }: { role: Session["role"]; info: SessionInfo; onDone: () => void }) {
  const list = info.accounts[role];
  const [id, setId] = useState(list[0]?.id ?? "");
  const [pass, setPass] = useState(info.demoPasscode ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [shake, setShake] = useState(0);
  const [ok, setOk] = useState(false);
  const account = list.find((a) => a.id === id);

  async function go() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/session", { json: { role, id, passcode: pass } });
      setOk(true);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  const issuer = role === "issuer";
  return (
    <div className={`tile si-card${shake ? (shake % 2 ? " si-shake-a" : " si-shake-b") : ""}`} data-role={role}>
      <div className="si-mark">
        <span className="tile-label si-role"><Icon name="lock" size={13} stroke={2.2} />Staff access</span>
        <span className="si-orb" aria-hidden><Icon name={issuer ? "key" : "people"} size={24} stroke={2} /></span>
      </div>
      <div className="si-head">
        <h2 className="si-title">{issuer ? <>Sign in as an <span className="grad-text">issuer</span></> : <>Sign in as a <span className="grad-text">fact-checker</span></>}</h2>
        <p className="subhead secondary">
          {issuer ? "Issuers sign their broadcasts so any voter can prove where they came from." : "Fact-checkers review the riskiest unverified messages first and publish verdicts."}
        </p>
      </div>
      <form className="si-form" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <label className="field">
          <span>Account</span>
          <span className="si-control">
            <span className={`si-avatar si-avatar-${role} si-avatar-sm`} aria-hidden>{account ? initials(account.name) : "?"}</span>
            <select className="select si-select" value={id} onChange={(e) => setId(e.target.value)}>
              {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </span>
        </label>
        <label className="field">
          <span>Passcode</span>
          <span className="si-control">
            <Icon name="lock" size={17} className="si-lead" />
            <input className="input si-input" type={show ? "text" : "password"} autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
            <button type="button" className="si-eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide passcode" : "Show passcode"} aria-pressed={show}>
              <Icon name="eye" size={17} />
            </button>
          </span>
        </label>
        {info.demoPasscode && (
          <div className="si-demo">
            <Icon name="info" size={15} />
            <span className="footnote secondary">Demo passcode: <span className="kbd">{info.demoPasscode}</span> (synthetic accounts only)</span>
            {pass !== info.demoPasscode && <button type="button" className="si-fill" onClick={() => setPass(info.demoPasscode ?? "")}>Use it</button>}
          </div>
        )}
        {err && <p className="si-err footnote" role="alert"><Icon name="warning" size={15} />{err}</p>}
        <button className="btn btn-filled btn-lg btn-block si-submit" disabled={busy || !id}>
          {busy ? <span className="si-spin" aria-label="Signing in" /> : ok ? <><Icon name="check" size={18} stroke={2.6} />Signed in</> : <>Sign In<Icon name="chevron" size={16} stroke={2.4} className="si-arrow" /></>}
        </button>
      </form>
      <div className="si-foot caption tertiary"><Icon name="shield" size={13} />Every action you take is written to the public audit log</div>
    </div>
  );
}
