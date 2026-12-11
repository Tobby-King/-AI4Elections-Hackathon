"use client";

import { useCallback, useEffect, useState } from "react";
import { SignIn, StaffGate, StaffHero, StaffSkeleton, StaffUser, useSession } from "@/components/SignIn";
import { api, timeAgo } from "@/components/ui";

interface User {
  id: string;
  username: string;
  name: string;
  roles: string[];
  issuerId?: string;
  disabled?: boolean;
  /** Two-step sign-in is on. */
  twoStep?: boolean;
  createdAt: string;
}
interface Accounts {
  users: User[];
  roles: { id: string; label: string }[];
  issuers: { id: string; name: string }[];
}
interface Entry {
  at: string;
  actor: string;
  actorName: string;
  /** Two-person rule: who proposed what actorName approved. */
  proposerName?: string;
  action: string;
  ref?: string;
  detail?: string;
}

/** What each audit action means, in plain words. Unknown actions are shown as they are. */
const ACTIONS: Record<string, string> = {
  "verdict.publish": "published a fact-check",
  "queue.dismiss": "rejected a queue item",
  "draft.create": "made a draft",
  "monitor.draft.edit": "edited a draft",
  "monitor.draft.approve": "approved a draft",
  "monitor.draft.create": "made a draft",
  "message.sign": "signed a notice",
  "message.revoke": "withdrew a notice",
  "key.rotate": "replaced a signing key",
  "key.revoke": "revoked a signing key",
  "user.create": "added an account",
  "user.update": "changed an account",
  "user.password": "set a new password",
  "verdict.propose": "proposed a fact-check",
  "issuer.propose": "proposed a registry change",
  "issuer.reject": "rejected a proposed registry change",
  "user.2fa.on": "turned on two-step sign-in",
  "user.2fa.off": "turned off two-step sign-in",
  "user.2fa.recovery": "used a recovery code",
};

const EMPTY = { username: "", name: "", roles: ["reviewer"] as string[], issuerId: "", password: "" };

/** Admin page: staff accounts, their roles, and the audit log of who did what. */
export function StaffClient() {
  const { info, session, refresh, signOut, loading } = useSession("admin");
  const [data, setData] = useState<Accounts | null>(null);
  const [log, setLog] = useState<Entry[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, l] = await Promise.all([api<Accounts>("/api/staff/users"), api<Entry[]>("/api/audit")]);
      setData(a);
      setLog(l);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }, []);
  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: done });
      await load();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const change = (u: User, patch: Record<string, unknown>, done: string) => act(() => api(`/api/staff/users/${u.id}`, { method: "PATCH", json: patch }), done);
  const toggle = (list: string[], r: string) => (list.includes(r) ? list.filter((x) => x !== r) : [...list, r]);

  if (loading) return <StaffSkeleton />;
  if (!session && info?.noAccounts) return <FirstAdmin onDone={refresh} />;
  if (!session)
    return (
      <StaffGate
        eyebrow="Staff accounts"
        title="One account"
        accent="per person"
        sub="Admins add people, give roles, and read who did what."
        points={[
          { icon: "people", title: "Own password each", text: "" },
          { icon: "shield", title: "Roles decide what you can do", text: "" },
          { icon: "doc", title: "Every decision is logged", text: "" },
        ]}
      >
        <SignIn role="admin" info={info!} onDone={refresh} />
      </StaffGate>
    );

  const roleLabel = (id: string) => data?.roles.find((r) => r.id === id)?.label ?? id;
  const issuerName = (id?: string) => data?.issuers.find((i) => i.id === id)?.name ?? id;

  return (
    <div className="rv">
      <StaffHero eyebrow="Staff accounts" title="Staff" accent="accounts" sub="Prototype with invented data. Not an INEC service.">
        <StaffUser name={session.name} role="admin" onSignOut={() => void signOut()} />
      </StaffHero>

      {msg && <p className={`callout${msg.ok ? "" : " si-err"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}

      <section className="tile" aria-labelledby="st-add">
        <h2 id="st-add" className="title3">Add a person</h2>
        <p className="footnote secondary">Give each person their own account. Tell them their password in person, not by email. Passwords need 12 or more characters.</p>
        <form
          className="si-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await act(() => api("/api/staff/users", { json: { ...form, issuerId: form.roles.includes("issuer") ? form.issuerId : undefined } }), `Added ${form.username}.`);
            if (ok) setForm(EMPTY);
          }}
        >
          <label className="field"><span>Username</span><input className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
          <label className="field"><span>Full name</span><input className="input" autoComplete="off" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <fieldset className="field">
            <legend>Roles</legend>
            {(data?.roles ?? []).map((r) => (
              <label key={r.id} style={{ marginRight: 14 }}>
                <input type="checkbox" checked={form.roles.includes(r.id)} onChange={() => setForm({ ...form, roles: toggle(form.roles, r.id) })} /> {r.label}
              </label>
            ))}
          </fieldset>
          {form.roles.includes("issuer") && (
            <label className="field"><span>Signs for</span>
              <select className="select" value={form.issuerId} onChange={(e) => setForm({ ...form, issuerId: e.target.value })}>
                <option value="">Choose an issuer</option>
                {(data?.issuers ?? []).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </label>
          )}
          <label className="field"><span>First password</span><input className="input" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <button className="btn btn-filled" disabled={busy || !form.username.trim() || !form.name.trim() || !form.roles.length || form.password.length < 12}>Add account</button>
        </form>
      </section>

      <section className="tile" aria-labelledby="st-people">
        <h2 id="st-people" className="title3">People</h2>
        <p className="footnote secondary">Fact-checkers draft and reject. Approvers publish. Issuers sign notices. Admins manage accounts. A change works at once.</p>
        {!data ? <div className="skeleton" style={{ height: 80 }} /> : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {data.users.map((u) => (
              <li key={u.id} style={{ padding: "12px 0", borderTop: "1px solid var(--separator)" }}>
                <div><strong>{u.name}</strong> <span className="mono footnote">{u.username}</span> {u.disabled && <span className="pill pill-red">Off</span>} {u.twoStep && <span className="pill">Two-step on</span>}</div>
                <div className="footnote secondary">{u.roles.map(roleLabel).join(", ")}{u.issuerId ? ` · signs for ${issuerName(u.issuerId)}` : ""} · added {timeAgo(u.createdAt)}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                  {(data.roles ?? []).map((r) => (
                    <label key={r.id} className="footnote">
                      <input type="checkbox" disabled={busy || u.id === session.id || (r.id === "issuer" && !u.issuerId)} checked={u.roles.includes(r.id)} onChange={() => void change(u, { roles: toggle(u.roles, r.id) }, `Roles changed for ${u.username}.`)} /> {r.label}
                    </label>
                  ))}
                  {u.twoStep && <button className="btn btn-gray btn-sm" disabled={busy || u.id === session.id} onClick={() => { if (window.confirm(`Reset two-step sign-in for ${u.username}? Only do this after checking who is asking, for example in person.`)) void change(u, { resetTwoStep: true }, `Two-step sign-in reset for ${u.username}.`); }}>Reset two-step</button>}
                  <button className="btn btn-gray btn-sm" disabled={busy || u.id === session.id} onClick={() => void change(u, { disabled: !u.disabled }, `${u.username} is now ${u.disabled ? "on" : "off"}.`)}>{u.disabled ? "Turn on" : "Turn off"}</button>
                  <button
                    className="btn btn-gray btn-sm"
                    disabled={busy}
                    onClick={() => {
                      const pw = window.prompt(`New password for ${u.username} (12 or more characters). Their open sessions will end.`);
                      if (pw) void change(u, { password: pw }, `New password set for ${u.username}.`);
                    }}
                  >New password</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tile" aria-labelledby="st-log">
        <h2 id="st-log" className="title3">Audit log</h2>
        <p className="footnote secondary">Who approved, edited, rejected or signed what, and when. Newest first. The last 200 entries.</p>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {log.map((a, i) => (
            <li key={`${a.at}-${i}`} className="subhead" style={{ padding: "8px 0", borderTop: "1px solid var(--separator)" }}>
              <strong>{a.actorName}</strong> {ACTIONS[a.action] ?? a.action}{a.proposerName ? <> (proposed by <strong>{a.proposerName}</strong>)</> : null}
              {a.ref ? <span className="mono"> {a.ref}</span> : null}
              {a.detail ? <span className="secondary"> · {a.detail}</span> : null}
              <span className="footnote tertiary"> · <time dateTime={a.at}>{new Date(a.at).toLocaleString()}</time></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Shown while there are no accounts: makes the first admin with the one-time code from the server log. */
function FirstAdmin({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ code: "", username: "", name: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <StaffGate eyebrow="Staff accounts" title="Make the first" accent="admin" sub="There are no staff accounts yet." points={[]}>
      <div className="tile si-card">
        <p className="footnote secondary">
          The server printed a one-time setup code in its log when this page opened. Copy it here. It works once.
          You can also run <span className="kbd">npm run staff -- add</span> on the server.
        </p>
        <form
          className="si-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr(null);
            try {
              await api("/api/staff/setup", { json: f });
              await api("/api/session", { json: { username: f.username, password: f.password } });
              onDone();
            } catch (x) {
              setErr((x as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field"><span>Setup code</span><input className="input mono" autoComplete="off" spellCheck={false} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.trim() })} /></label>
          <label className="field"><span>Username</span><input className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
          <label className="field"><span>Full name</span><input className="input" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field"><span>Password (12 or more characters)</span><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
          {err && <p className="si-err footnote" role="alert">{err}</p>}
          <button className="btn btn-filled btn-block" disabled={busy || !f.code || !f.username.trim() || !f.name.trim() || f.password.length < 12}>Make admin and sign in</button>
        </form>
      </div>
    </StaffGate>
  );
}
