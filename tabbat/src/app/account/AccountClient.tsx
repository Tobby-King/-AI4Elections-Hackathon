"use client";

import { useCallback, useEffect, useState } from "react";
import { StaffHero, StaffSkeleton } from "@/components/SignIn";
import { api } from "@/components/ui";

interface Status {
  enabled: boolean;
  recoveryLeft: number;
  required: boolean;
  settingUp: boolean;
}

/** Any signed-in staff member: turn two-step sign-in on or off for their own account. */
export function AccountClient() {
  const [who, setWho] = useState<{ name: string } | null | undefined>(undefined);
  const [st, setSt] = useState<Status | null>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const s = await api<{ session: { name: string } | null }>("/api/session").catch(() => ({ session: null }));
    setWho(s.session);
    if (s.session) setSt(await api<Status>("/api/account/two-step"));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(json: unknown, done?: string) {
    setMsg(null);
    try {
      const r = await api<{ secret?: string; uri?: string; recoveryCodes?: string[] }>("/api/account/two-step", { json });
      if (r.secret && r.uri) setSetup({ secret: r.secret, uri: r.uri });
      if (r.recoveryCodes) {
        setCodes(r.recoveryCodes);
        setSetup(null);
      }
      setCode("");
      if (done) setMsg({ ok: true, text: done });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  if (who === undefined) return <StaffSkeleton />;
  return (
    <div className="si-gate">
      <StaffHero eyebrow="Account" title="Two-step" accent="sign-in" sub="A password plus a 6-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Aegis, 1Password and others)." />
      <section className="tile" style={{ padding: 24, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
        {!who && <p className="callout">Sign in first, on the <a href="/review">Review</a>, <a href="/issuer">Issuer</a> or <a href="/staff">Staff</a> page, then come back here.</p>}
        {who && st && (
          <>
            <p className="headline" style={{ margin: 0 }}>{who.name}: two-step sign-in is {st.enabled ? "on" : "off"}.</p>
            {st.required && !st.enabled && <p className="callout" role="status">It is required for your roles here. Approver, issuer and admin tools stay closed until you turn it on.</p>}
            {st.enabled && <p className="subhead secondary" style={{ margin: 0 }}>{st.recoveryLeft} recovery codes left. Lost your phone? Use a recovery code, or ask another admin to reset it.{st.required ? " It is required for your roles here, so it cannot be turned off." : ""}</p>}
            {!st.enabled && !setup && <button className="btn btn-filled" onClick={() => act({ action: "start" })}>Turn on two-step sign-in</button>}
            {setup && (
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
                <p className="subhead" style={{ margin: 0 }}>1. In your authenticator app, add an account and type this key (or open the link on the phone):</p>
                <code className="mono" style={{ wordBreak: "break-all" }}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
                <a className="footnote" style={{ overflowWrap: "anywhere" }} href={setup.uri}>{setup.uri}</a>
                <p className="subhead" style={{ margin: 0 }}>2. Type the 6-digit code the app shows:</p>
              </div>
            )}
            {(setup || (st.enabled && !st.required)) && (
              <label className="field">
                <span>{setup ? "Code from the app" : "Code from the app, or a recovery code, to turn it off"}</span>
                <input className="input" autoComplete="one-time-code" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
            )}
            {setup && <button className="btn btn-filled" disabled={!code.trim()} onClick={() => act({ action: "confirm", code }, "Two-step sign-in is on.")}>Confirm</button>}
            {st.enabled && !st.required && <button className="btn btn-gray" disabled={!code.trim()} onClick={() => act({ action: "disable", code }, "Two-step sign-in is off.")}>Turn off</button>}
            {codes && (
              <div className="tile tile-lime" style={{ padding: 16 }}>
                <p className="headline" style={{ marginTop: 0 }}>Recovery codes: save them now. They are shown only once, and each works once.</p>
                <pre className="mono" style={{ margin: 0 }}>{codes.join("\n")}</pre>
              </div>
            )}
          </>
        )}
        {msg && <p className={msg.ok ? "callout" : "si-err footnote"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      </section>
    </div>
  );
}
