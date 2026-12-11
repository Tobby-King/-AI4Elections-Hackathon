"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { PageHeader, api, scrollStyle } from "@/components/ui";
import type { SandboxRun, SandboxStep, VoterCheck } from "@/lib/onboarding";

interface Option { id: string; name: string; shortName: string; kind: string; role: string; sample: { title: string; text: string } }

const WHO: Record<SandboxStep["who"], { label: string; pill: string; icon: IconName }> = {
  issuer: { label: "Issuer", pill: "pill-orange", icon: "pen" },
  operator: { label: "Registry operator", pill: "pill-indigo", icon: "chain" },
  voter: { label: "Voter", pill: "pill-green", icon: "person" },
};
const STEP_ICON: Record<SandboxStep["id"], IconName> = { create: "plus", keygen: "key", register: "chain", sign: "seal", publish: "globe", verify: "search", rotate: "refresh", revoke: "warning" };
const PACE_MS = 900;

function reduced() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function Check({ c }: { c: VoterCheck }) {
  const pill = c.answer === "signed" ? (c.status === "current" ? "pill-green" : "pill-red") : c.answer === "altered" ? "pill-orange" : "pill-red";
  const said = c.answer === "signed" ? `Signed, ${c.status}` : c.answer === "altered" ? `Altered copy of ${c.checkCode}` : "Not signed";
  return (
    <li className="onb-check">
      <div className="onb-check-top">
        <span className="footnote secondary">{c.label}</span>
        <span className={`pill ${pill}`}>{said}</span>
      </div>
      <p className="onb-quote">{c.input}</p>
      {c.changed && (c.changed.removed.length > 0 || c.changed.added.length > 0) && (
        <p className="footnote onb-diff">
          Changed: {c.changed.removed.map((w, i) => <del key={`r${i}`}>{w}</del>)}
          <Icon name="chevron" size={12} />
          {c.changed.added.map((w, i) => <ins key={`a${i}`}>{w}</ins>)}
        </p>
      )}
    </li>
  );
}

export function OnboardClient() {
  const [options, setOptions] = useState<Option[]>([]);
  const [pick, setPick] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [run, setRun] = useState<SandboxRun | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stepsRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    api<{ issuers: Option[] }>("/api/onboard").then((r) => {
      setOptions(r.issuers);
      const first = r.issuers[0];
      if (first) { setPick(first.id); setTitle(first.sample.title); setText(first.sample.text); }
    }).catch((e: Error) => setError(e.message));
    return () => clearTimeout(timer.current);
  }, []);

  function choose(o: Option) {
    setPick(o.id);
    setTitle(o.sample.title);
    setText(o.sample.text);
    setRun(null);
    setShown(0);
  }

  async function start() {
    clearTimeout(timer.current);
    setBusy(true);
    setError("");
    setRun(null);
    setShown(0);
    try {
      const r = await api<SandboxRun>("/api/onboard", { json: { issuer: pick, title, text } });
      setRun(r);
      if (reduced()) setShown(r.steps.length);
      else {
        const next = (n: number) => {
          setShown(n);
          if (n < r.steps.length) timer.current = setTimeout(() => next(n + 1), PACE_MS);
        };
        next(1);
      }
      setTimeout(() => stepsRef.current?.scrollIntoView({ behavior: scrollStyle(), block: "start" }), 60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!run) return;
    const blob = new Blob([JSON.stringify({ note: "Sandbox registry from Tabbat's onboarding demo. Invented issuer. Not saved anywhere.", entries: run.entries }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tabbat-sandbox-${run.issuer.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const finished = run && shown >= run.steps.length;

  return (
    <div className="onb">
      <PageHeader
        eyebrow="Sandbox · nothing is saved"
        title="Become an issuer"
        subtitle="Signing does not have to wait for INEC. Any organisation voters already listen to, such as a situation room, a state electoral commission, a newsroom or an observer network, can sign its own notices today. Run the whole life of one below: it takes about ten seconds."
      />

      <section aria-labelledby="onb-pick">
        <h2 id="onb-pick" className="section-title">1. Pick an invented issuer</h2>
        <div className="onb-options" role="radiogroup" aria-label="Sample issuer">
          {options.map((o) => (
            <button key={o.id} role="radio" aria-checked={pick === o.id} className={`card onb-option${pick === o.id ? " on" : ""}`} onClick={() => choose(o)}>
              <span className="onb-option-name">{o.shortName}</span>
              <span className="footnote secondary">{o.kind}</span>
            </button>
          ))}
          {!options.length && !error && Array.from({ length: 4 }, (_, i) => <div key={i} className="card onb-option skeleton" style={{ height: 76 }} />)}
        </div>
        <p className="footnote tertiary">All four are made up. Parties, candidates and campaigns cannot be issuers: Tabbat is nonpartisan.</p>
      </section>

      <section aria-labelledby="onb-notice">
        <h2 id="onb-notice" className="section-title">2. Write the notice it will sign</h2>
        <div className="card card-pad onb-form">
          <label className="footnote secondary" htmlFor="onb-title">Title</label>
          <input id="onb-title" className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          <label className="footnote secondary" htmlFor="onb-text">Notice</label>
          <textarea id="onb-text" className="textarea" rows={4} value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} />
          <div className="onb-actions">
            <button className="btn btn-filled btn-lg" onClick={start} disabled={busy || !pick}>
              {busy ? <span className="spinner" /> : <Icon name="play" size={18} />}
              {run ? "Run again" : "Run all 8 steps"}
            </button>
            {run && !finished && <button className="btn btn-gray" onClick={() => { clearTimeout(timer.current); setShown(run.steps.length); }}>Show all now</button>}
          </div>
          {error && <p className="callout onb-error" role="alert">{error}</p>}
        </div>
      </section>

      {run && (
        <section aria-labelledby="onb-steps">
          <h2 id="onb-steps" className="section-title">3. What happened</h2>
          <ol className="onb-steps" ref={stepsRef} aria-live="polite">
            {run.steps.slice(0, shown).map((s, i) => (
              <li key={s.id} className="card card-pad onb-step">
                <div className="onb-step-head">
                  <span className="onb-step-no" aria-hidden><Icon name={STEP_ICON[s.id]} size={18} /></span>
                  <h3 className="onb-step-title">{i + 1}. {s.title}</h3>
                  <span className={`pill ${WHO[s.who].pill}`}>{WHO[s.who].label}</span>
                  <span className="spacer" />
                  <span className={`pill ${s.chainOk ? "pill-green" : "pill-red"}`} title="Every hash link and signature in the sandbox registry checked after this step">{s.chainOk ? "Chain intact" : "Chain broken"}</span>
                </div>
                <p className="subhead">{s.said}</p>
                {s.id === "verify" ? (
                  <ul className="onb-checks">{run.checks.map((c) => <Check key={c.label} c={c} />)}</ul>
                ) : (
                  <dl className="onb-facts">
                    {s.facts.map((f) => (
                      <div key={f.label}><dt className="footnote secondary">{f.label}</dt><dd className={/^(k_|TB-|#)|…/.test(f.value) ? "mono" : undefined}>{f.value}</dd></div>
                    ))}
                  </dl>
                )}
                {s.entries.length > 0 && <p className="footnote tertiary">Registry entries added: {s.entries.map((n) => `#${n}`).join(", ")}</p>}
              </li>
            ))}
          </ol>

          {finished && (
            <div className={`card card-pad onb-done ${run.chain.ok && !run.forgery.ok ? "ok" : "bad"}`} role="status">
              <Icon name={run.chain.ok && !run.forgery.ok ? "seal" : "warning"} size={26} />
              <div>
                <p className="headline" style={{ margin: 0 }}>
                  {run.chain.ok ? `All ${run.chain.checked} entries verified.` : "The sandbox chain failed its check."}{" "}
                  {run.forgery.ok ? "A fake signed with the stolen key was accepted. This is a bug." : "The fake signed with the stolen key was refused."}
                </p>
                <p className="footnote secondary" style={{ margin: "6px 0 0" }}>
                  Done in {run.ms} ms on the server. This registry was thrown away when the run ended; the public <Link href="/registry">Registry</Link> did not change.
                </p>
              </div>
              <button className="btn btn-gray btn-sm" onClick={download}><Icon name="doc" size={16} />Download entries</button>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="onb-real" className="onb-real">
        <h2 id="onb-real" className="section-title">For a real organisation</h2>
        <div className="card card-pad">
          <ul className="subhead onb-list">
            <li>The registry operator confirms who you are by phone or in person, then adds you with one command (<span className="mono">npm run issuer -- add</span>). Your staff get issuer accounts and sign on the Issuers page.</li>
            <li>Every notice you sign gets a check code. Put it at the end of your broadcasts so voters can check them by web, SMS or USSD.</li>
            <li>Keys are rotated on a schedule. A lost or stolen key is revoked the same day, and everything it signed shows as revoked.</li>
            <li><strong>Honest limit:</strong> on a Tabbat server today, the issuer&apos;s private key is kept on that server (encrypted at rest), not by the issuer. This sandbox shows the target design, where the issuer keeps its own key.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
