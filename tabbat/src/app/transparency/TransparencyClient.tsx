"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { freshHeadline, pc } from "./results";
import { CountUp, api, fmtDate, spotlight, useReveal } from "@/components/ui";

type Counts = Record<string, number | null>;
interface Report {
  checks: { byOutcome: Counts; byChannel: Counts; byLang: Counts; total: number; totalHidden?: boolean };
  registry: { entries: number; issuers: number; messages: number; head: string };
  queue: { open: number; resolved: number; dismissed: number };
  verdicts: number;
  factChecks: number;
  triageModel: { weights: Record<string, number>; bias: number; trainedOn: number };
  minGroup: number;
  /** The staff safety settings this server runs with (no accounts, no staff tools). */
  staffSafety?: { twoPersonRule: boolean; twoStepRequired: boolean; staffSignIn: boolean };
  evaluation: {
    generatedAt: string;
    normalisation: number;
    altered: { detection: number; falseVerified: number; falseAltered: number; n: number };
    matching: { threshold: number; precision: number | null; recall: number | null; perLang: { lang: string; precision: number | null; recall: number | null; n: number }[] };
    triage: { topShare: number; baseRate: number; reviewed: number; randomReviewed: number };
    language?: { accuracy: number; certainAccuracy: number; asked: number; n: number };
    planner?: { accuracy: number; engine: string; n: number }; triageSealed?: { n: number; harmful: number; runs: number; tabbat: number; keyword: number; random: number; before: number; organisers?: { tabbat: number; keyword: number } }; fresh?: { organisers: { claims: number; answered: number; close: number; reads?: { tabbat: number; keyword: number } }; heldOut: { n: number; precision: number | null; recall: number | null; answered: number; positives: number; date?: string; runs?: number } };
  } | null;
}

const OUTCOME: Record<string, { label: string; c: string }> = {
  verified: { label: "Verified official", c: "var(--green)" },
  altered: { label: "Altered", c: "var(--red)" },
  outdated: { label: "Genuine but outdated", c: "var(--orange)" },
  factcheck: { label: "Matched a fact-check", c: "var(--label)" },
  unverified: { label: "Sent to fact-checkers", c: "var(--label-3)" },
};
const CHANNEL: Record<string, string> = { web: "Web", sms: "SMS", ussd: "USSD", x: "X (Twitter)", whatsapp: "WhatsApp", telegram: "Telegram" };
const LANG: Record<string, string> = { en: "English", ha: "Hausa", pcm: "Nigerian Pidgin", yo: "Yoruba", ig: "Igbo" };
const WEIGHT: Record<string, string> = { logistics: "Voting logistics", urgency: "Urgency", claimsIssuer: "Claims an issuer", hasDate: "Mentions a date", hasLink: "Contains a link", channelReach: "Channel reach", spread: "Spread", stayAway: "Tells people to stay away", threat: "Threat or arrest", scam: "Asks for data or money", fakeMethod: "Fake way to vote", rule: "States a voting rule", officialForm: "Looks official", denial: "Denial", question: "Question", asAnnounced: "As announced before" };

export function TransparencyClient() {
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    api<Report>("/api/transparency").then(setR).catch(() => setErr(true));
  }, []);

  function download() {
    if (!r) return;
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tabbat-transparency.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const ev = r?.evaluation ?? null;
  const fresh = freshHeadline(ev?.fresh?.heldOut);
  const matchN = ev ? ev.matching.perLang.reduce((n, l) => n + l.n, 0) : 0;
  const maxW = r ? Math.max(...Object.values(r.triageModel.weights).map(Math.abs), 0.01) : 1;

  return (
    <div className="tr">
      <header className="tile tr-hero dot-grid">
        <div>
          <h1 className="display">Our <span className="grad-text">results</span></h1>
          <p className="callout secondary">Synthetic demo data. Voter counts under {r?.minGroup ?? 5} are hidden.</p>
        </div>
        <div className="tr-hero-actions">
          <Link href="/registry" className="btn btn-gray"><Icon name="chain" size={18} />Registry</Link>
          <button className="btn btn-filled" onClick={download} disabled={!r}><Icon name="doc" size={18} />Download</button>
        </div>
      </header>

      {err && (
        <div className="tile reg-error">
          <Icon name="warning" size={28} />
          <div className="headline">Report not loaded</div>
          <p className="footnote secondary" style={{ margin: 0 }}>Check your connection and reload.</p>
        </div>
      )}

      {!err && <div className="tr-top">
        {fresh ? (
          <>
            <div className="tile tile-lime tr-lead">
              <div className="tile-num">{fresh.found} of {fresh.known}</div>
              <div>
                <div className="headline">Known claims found</div>
                <div className="footnote">{pc(fresh.found / fresh.known)} recall · sealed test{ev?.fresh?.heldOut.runs === 1 ? ", run once" : ""}{ev?.fresh?.heldOut.date ? `, ${ev.fresh.heldOut.date}` : ""} · synthetic</div>
              </div>
            </div>
            <Gauge value={fresh.answered ? fresh.right / fresh.answered : null} text={`${fresh.right} of ${fresh.answered}`} label="Answers right" note={fresh.answered ? `Same test · ${pc(fresh.right / fresh.answered)} right, ${pc(fresh.found / fresh.known)} recall, ${fresh.n} messages` : `Same test · ${fresh.n} messages`} />
            {ev?.fresh && <Gauge value={ev.fresh.organisers.answered ? ev.fresh.organisers.close / ev.fresh.organisers.answered : null} empty={`0 of ${ev.fresh.organisers.claims} answered`} label="Fact-check matches close: organisers' claims" note={!ev.fresh.organisers.answered ? "Synthetic claims · none matched" : `${ev.fresh.organisers.close} of ${ev.fresh.organisers.answered} answers, none exact · ${ev.fresh.organisers.claims} synthetic claims · our judgement`} />}
            {ev && <Gauge value={ev.altered.detection} label="Altered messages caught" note={`Recall · ${ev.altered.n} synthetic samples · ${ev.altered.falseVerified} wrongly verified`} />}
          </>
        ) : (
          <>
            <div className="tile tile-lime tr-lead">
              <div className="tile-num">{r ? r.checks.totalHidden ? "Hidden" : <CountUp value={r.checks.total} /> : "–"}</div>
              <div className="headline">Messages checked</div>
            </div>
            <Kpi icon="chain" label="Registry entries" value={r?.registry.entries} />
            <Kpi icon="seal" label="Fact-checks" value={r?.factChecks} />
            <Kpi icon="people" label="Waiting" value={r?.queue.open} />
          </>
        )}
      </div>}

      {!err && <Fold icon="search" title="What people checked" stat={r ? r.checks.totalHidden ? "Hidden" : `${r.checks.total.toLocaleString("en-NG")} messages` : undefined}>
        <div className="tr-grid-3">
          <Breakdown title="Outcome" data={r?.checks.byOutcome} labels={(k) => OUTCOME[k]?.label ?? k} color={(k) => OUTCOME[k]?.c ?? "var(--brand)"} min={r?.minGroup} hidden={r?.checks.totalHidden} />
          <Breakdown title="Channel" data={r?.checks.byChannel} labels={(k) => CHANNEL[k] ?? k} color={() => "var(--brand-2)"} min={r?.minGroup} hidden={r?.checks.totalHidden} />
          <Breakdown title="Language" data={r?.checks.byLang} labels={(k) => LANG[k] ?? k} color={() => "var(--label-2)"} min={r?.minGroup} hidden={r?.checks.totalHidden} />
        </div>
      </Fold>}

      {!err && <Fold icon="people" title="Human review" stat={r ? `${r.queue.open} open` : undefined}>
        <div className="tr-queue">
          {([["Open", r?.queue.open], ["Resolved", r?.queue.resolved], ["Dismissed", r?.queue.dismissed], ["Verdicts", r?.verdicts], ["Fact-checks", r?.factChecks]] as const).map(([l, v]) => (
            <div key={l}>
              <div className="tr-big">{v === undefined ? "–" : <CountUp value={v} />}</div>
              <div className="tr-small-label">{l}</div>
            </div>
          ))}
        </div>
        <p className="subhead secondary tr-note">The AI never declares a message false by itself. Anything it cannot prove goes to a person, who edits and approves the answer. Claims that could do most harm come first. Approved verdicts are stored, so later copies are answered automatically.</p>
      </Fold>}

      {ev && (
        <Fold icon="chart" title="Accuracy" stat="Synthetic">
          <div className="tr-gauges">
            {fresh && <Gauge value={ev.matching.precision} label="Fact-check matches right: tuning set" note={`Synthetic · ${pc(ev.matching.recall)} recall · ${matchN} samples that set the limit, so too hopeful`} />}
            {ev.language && <Gauge value={ev.language.accuracy} label="Language detection" note={`Synthetic · ${ev.language.n - ev.language.asked} of ${ev.language.n} samples answered`} />}
            <Gauge value={ev.normalisation} label="Text clean-up" note="Synthetic · same fingerprint" />
          </div>
          <div className="tr-grid-2">
            <div className="tr-card">
              <h3 className="headline">Matching by language</h3>
              <Revealed>
                <table className="tr-table">
                  <thead><tr><th>Language</th><th>Precision</th><th>Recall</th><th>n</th></tr></thead>
                  <tbody>
                    {ev.matching.perLang.map((l) => (
                      <tr key={l.lang}>
                        <td><strong>{LANG[l.lang] ?? l.lang}</strong></td>
                        <td><CellBar v={l.precision} /></td>
                        <td><CellBar v={l.recall} /></td>
                        <td className="tertiary">{l.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Revealed>
              <p className="footnote secondary tr-note">Precision: matches that were right. Recall: known claims found. Threshold {ev.matching.threshold}, chosen on this same set. Fresh tests are much lower.</p>
            </div>
            <div className="tr-card">
              <h3 className="headline">What raises priority</h3>
              <Revealed>
                <div className="tr-weights">
                  {r && Object.entries(r.triageModel.weights).sort((a, b) => b[1] - a[1]).map(([k, w]) => (
                    <div className="tr-w" key={k}>
                      <span>{WEIGHT[k] ?? k}</span>
                      <div className="tr-w-axis"><i className={w >= 0 ? "pos" : "neg"} style={{ ["--w" as string]: `${(Math.abs(w) / maxW) * 50}%` }} /></div>
                      <b>{w >= 0 ? "+" : ""}{w.toFixed(2)}</b>
                    </div>
                  ))}
                </div>
              </Revealed>
              <p className="footnote secondary tr-note">
                {ev.triageSealed ? (
                  <>Fitted on {r?.triageModel.trainedOn} development messages. On a sealed set of {ev.triageSealed.n} invented messages in five languages ({ev.triageSealed.harmful} harmful), reviewers reach 80% of the harmful ones after {ev.triageSealed.tabbat} reads, against {ev.triageSealed.keyword} with a plain keyword list and {ev.triageSealed.random} in random order.{ev.triageSealed.organisers && <> On the organisers&rsquo; 300 claims it {ev.triageSealed.organisers.tabbat === ev.triageSealed.organisers.keyword ? "ties" : ev.triageSealed.organisers.tabbat < ev.triageSealed.organisers.keyword ? "beats" : "loses to"} the keyword list ({ev.triageSealed.organisers.tabbat} reads against {ev.triageSealed.organisers.keyword}).</>} Synthetic data; reading time is simulated.</>
                ) : (
                  <>Fitted on {r?.triageModel.trainedOn} development messages; no sealed result yet.</>
                )}
              </p>
            </div>
          </div>
          <p className="footnote secondary tr-note">Measured on synthetic test sets, {fmtDate(ev.generatedAt)}.</p>
        </Fold>
      )}

      {!err && <Fold icon="shield" title="Registry" stat={r ? `${r.registry.entries} entries` : undefined}>
        <div className="tr-integrity">
          <div style={{ flex: "1 1 280px", minWidth: 0 }}>
            {r && <div className="headline">{r.registry.issuers} issuers · {r.registry.messages} signed messages</div>}
            {r && <div className="tr-hash">{r.registry.head}</div>}
          </div>
          <Link href="/registry" className="btn btn-tinted">Verify<Icon name="chevron" size={16} /></Link>
        </div>
      </Fold>}

      <StaffSafety s={r?.staffSafety} />

      <Fold icon="lock" title="Our rules">
        <div className="tr-principles">
          <Principle icon="people" title="People decide">Automated checks can confirm a signature or a published fact-check. A person reviews everything else.</Principle>
          <Principle icon="lock" title="Privacy first">Only totals are published. Voter counts under {r?.minGroup ?? 5} are hidden.</Principle>
          <Principle icon="eye" title="Anyone can check">Download the registry and verify its hashes and signatures yourself.</Principle>
        </div>
      </Fold>
    </div>
  );
}

/** Pictures in public/staff-safety/, taken on a local copy with both rules on (see docs/screenshots/README.md). */
const SAFETY_SHOTS: { src: string; alt: string; caption: string }[] = [
  { src: "/staff-safety/proposal-waiting.jpg", alt: "Review queue: a verdict proposed by Tunde, marked 'Waiting for a different approver'", caption: "1. A fact-checker proposes a verdict. It is not published: it waits for a different approver." },
  { src: "/staff-safety/own-approval-refused.jpg", alt: "Review queue: the proposer presses the button again and gets 'two-person rule: you proposed this verdict, so a different person must approve it'", caption: "2. The proposer tries to approve it too. The server refuses (403), not only the page." },
  { src: "/staff-safety/audit-log.jpg", alt: "Audit log: Tunde published a fact-check, proposed by Amina", caption: "3. A second person approves. The audit log names both: who proposed and who approved." },
  { src: "/staff-safety/sign-in-code.jpg", alt: "Staff sign-in asking for a code from an authenticator app after the password", caption: "4. Two-step sign-in: after the password, a 6-digit code from an authenticator app." },
];

/** Read-only: explains the two-person rule and two-step sign-in, with pictures. Opens no staff tool. */
function StaffSafety({ s }: { s?: { twoPersonRule: boolean; twoStepRequired: boolean; staffSignIn: boolean } }) {
  return (
    <Fold icon="people" title="How staff safety works" stat="Two people · two steps">
      <div className="tr-principles">
        <Principle icon="people" title="Two-person rule">One person proposes a fact-check verdict, an AI draft, or a change to the signed list (sign a notice, withdraw one, replace a key). A different person approves it. The check is in the server code, and the log keeps both names. One person with two accounts could still defeat it.</Principle>
        <Principle icon="lock" title="Two-step sign-in">Staff sign in with a password and a 6-digit code from an authenticator app (TOTP), or a one-time recovery code. A used code cannot be reused. Five wrong codes stop that account for 15 minutes. It can be required for approvers, issuers and admins.</Principle>
        <Principle icon="eye" title="On this demo">Staff sign-in is closed on the public demo, so you cannot try these here. The pictures come from a copy run on a laptop with both rules on, using invented sample accounts. Secret keys and recovery codes are blurred.</Principle>
      </div>
      {s && (
        <ul className="tr-safety-state footnote" aria-label="Settings on this server">
          <li>Two-person rule: <strong>{s.twoPersonRule ? "on" : "off"}</strong></li>
          <li>Two-step sign-in: <strong>{s.twoStepRequired ? "required" : "available, not required"}</strong></li>
          <li>Staff sign-in: <strong>{s.staffSignIn ? "open" : "closed (public demo)"}</strong></li>
        </ul>
      )}
      <div className="tr-shots">
        {SAFETY_SHOTS.map((p) => (
          <figure className="tr-shot" key={p.src}>
            <a href={p.src} target="_blank" rel="noreferrer"><img src={p.src} alt={p.alt} loading="lazy" width={1200} height={750} style={{ aspectRatio: "1200 / 750" }} /></a>
            <figcaption className="footnote secondary">{p.caption}</figcaption>
          </figure>
        ))}
      </div>
    </Fold>
  );
}

function Fold({ icon, title, stat, children }: { icon: IconName; title: string; stat?: string; children: React.ReactNode }) {
  return (
    <details className="tile tr-fold">
      <summary>
        <Icon name={icon} size={20} className="tr-fold-icon" />
        <h2>{title}</h2>
        {stat && <span className="tr-fold-stat">{stat}</span>}
        <Icon name="chevron" size={16} className="reg-chev" />
      </summary>
      <div className="tr-fold-body">{children}</div>
    </details>
  );
}

/** Adds .tr-in once visible so bars grow into place. */
function Revealed({ children }: { children: React.ReactNode }) {
  const ref = useReveal<HTMLDivElement>();
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mo = new MutationObserver(() => { if (el.dataset.in === "true") setIn(true); });
    mo.observe(el, { attributes: true, attributeFilter: ["data-in"] });
    if (el.dataset.in === "true") setIn(true);
    return () => mo.disconnect();
  }, [ref]);
  return <div ref={ref} className={inView ? "tr-in" : undefined}>{children}</div>;
}

function Kpi({ icon, label, value }: { icon: IconName; label: string; value: number | undefined }) {
  return (
    <div className="tile reg-stat spotlight" onPointerMove={spotlight}>
      <div className="reg-stat-top"><span className="tile-label">{label}</span><Icon name={icon} size={18} /></div>
      <div className="reg-stat-value tabular">{value === undefined ? <span className="skeleton" style={{ display: "inline-block", width: 48, height: 30 }} /> : <CountUp value={value} />}</div>
    </div>
  );
}

function Breakdown({ title, data, labels, color, min, hidden }: { title: string; data: Counts | undefined; labels: (k: string) => string; color: (k: string) => string; min?: number; hidden?: boolean }) {
  const rows = data ? Object.entries(data).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1)) : [];
  const shown = rows.reduce((s, [, v]) => s + (v ?? 0), 0) || 1;
  return (
    <div className="tr-card">
      <h3 className="headline">{title}</h3>
      <Revealed>
        <div className="tr-bars">
          {!data && Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton" style={{ height: 30 }} />)}
          {data && rows.length === 0 && <p className="footnote secondary" style={{ margin: 0 }}>{hidden ? "Hidden to protect small groups" : "No messages yet"}</p>}
          {rows.map(([k, v]) => (
            <div className="tr-bar-row" key={k}>
              <div className="tr-bar-top">
                <b>{labels(k)}</b>
                {v === null ? <span className="tr-suppressed">Fewer than {min ?? 5}</span> : <span>{v.toLocaleString("en-NG")} · {Math.round((v / shown) * 100)}%</span>}
              </div>
              <div className={`tr-track${v === null ? " suppressed" : ""}`}>
                {v !== null && <i style={{ ["--w" as string]: `${Math.max(2, (v / shown) * 100)}%`, ["--c" as string]: color(k) }} />}
              </div>
            </div>
          ))}
        </div>
      </Revealed>
    </div>
  );
}

function Gauge({ value, text, empty = "No answers", label, note }: { value: number | null; text?: string; empty?: string; label: string; note?: string }) {
  const ref = useReveal<HTMLDivElement>();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const go = () => setShown(value ?? 0);
    if (el.dataset.in === "true") { go(); return; }
    const mo = new MutationObserver(() => { if (el.dataset.in === "true") go(); });
    mo.observe(el, { attributes: true, attributeFilter: ["data-in"] });
    return () => mo.disconnect();
  }, [ref, value]);
  return (
    <div className="tile tr-gauge spotlight" onPointerMove={spotlight} ref={ref}>
      <div className="tr-gauge-v" role="img" aria-label={`${label}: ${value === null ? empty : text ?? pc(value)}`}>
        <b aria-hidden className={value === null ? "tr-none" : undefined}>{value === null ? empty : text ?? <><CountUp value={shown * 100} decimals={shown < 1 && shown > 0 ? 1 : 0} /><small>%</small></>}</b>
        <div className="tr-ticks" aria-hidden>{Array.from({ length: 20 }, (_, i) => <i key={i} className={shown * 20 >= i + 0.5 ? "on" : undefined} />)}</div>
      </div>
      <div className="headline">{label}</div>
      {note && <div className="footnote tertiary">{note}</div>}
    </div>
  );
}

function Principle({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <div className="tr-principle">
      <div className="reg-stat-icon"><Icon name={icon} size={18} /></div>
      <div className="headline">{title}</div>
      <p className="footnote secondary">{children}</p>
    </div>
  );
}

function CellBar({ v }: { v: number | null }) {
  if (v === null) return <span className="tertiary">none</span>;
  return (
    <div className="tr-cellbar">
      <div className="tr-track"><i style={{ ["--w" as string]: `${v * 100}%`, ["--c" as string]: v >= 0.9 ? "var(--green)" : v >= 0.7 ? "var(--label-2)" : "var(--orange)" }} /></div>
      <span>{Math.round(v * 100)}%</span>
    </div>
  );
}
