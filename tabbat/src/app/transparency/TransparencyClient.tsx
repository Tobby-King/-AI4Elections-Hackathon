"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { CountUp, api, fmtDate, spotlight, useReveal } from "@/components/ui";

type Counts = Record<string, number | null>;
interface Report {
  checks: { byOutcome: Counts; byChannel: Counts; byLang: Counts; total: number };
  registry: { entries: number; issuers: number; messages: number; head: string };
  queue: { open: number; resolved: number; dismissed: number };
  verdicts: number;
  factChecks: number;
  triageModel: { weights: Record<string, number>; bias: number; trainedOn: number };
  minGroup: number;
  evaluation: {
    generatedAt: string;
    normalisation: number;
    altered: { detection: number; falseVerified: number; falseAltered: number; n: number };
    matching: { threshold: number; precision: number; recall: number; perLang: { lang: string; precision: number; recall: number; n: number }[] };
    triage: { topShare: number; baseRate: number; reviewed: number; randomReviewed: number };
    language?: { accuracy: number; certainAccuracy: number; asked: number; n: number };
    planner?: { accuracy: number; engine: string; n: number };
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
const WEIGHT: Record<string, string> = { logistics: "Voting logistics", urgency: "Urgency", claimsIssuer: "Claims an issuer", hasDate: "Mentions a date", hasLink: "Contains a link", channelReach: "Channel reach", spread: "Spread" };

const pc = (v: number) => `${Math.round(v * 1000) / 10}%`;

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
  const maxW = r ? Math.max(...Object.values(r.triageModel.weights).map(Math.abs), 0.01) : 1;

  return (
    <div className="tr">
      <header className="tr-hero">
        <div className="tile tr-hero-main dot-grid">
          <div className="tile-label"><b>00</b> Transparency report</div>
          <h1 className="display">Open by <span className="grad-text">default</span>.</h1>
          <p className="callout secondary">What Tabbat has checked, how it decided, and how well it performs. Published in aggregate only: any group smaller than {r?.minGroup ?? 5} is withheld so no one can be singled out.</p>
          <div className="tr-meta">
            <span className="pill pill-green pill-live">Live figures</span>
            {ev && <span className="pill">Evaluation run {fmtDate(ev.generatedAt)}</span>}
            <span className="pill">Synthetic demo data</span>
          </div>
        <div className="tr-hero-actions">
          <Link href="/registry" className="btn btn-gray"><Icon name="chain" size={18} />Open Registry</Link>
          <button className="btn btn-filled" onClick={download} disabled={!r}><Icon name="doc" size={18} />Download Report</button>
        </div>
        </div>
        <div className="tile tile-lime tr-lead">
          <div className="tile-label">A Messages checked</div>
          <div className="tile-num">{r ? <CountUp value={r.checks.total} /> : "–"}</div>
          {r && <LeadBars data={r.checks.byOutcome} />}
        </div>
      </header>

      {err && (
        <div className="tile reg-error">
          <Icon name="warning" size={28} />
          <div className="headline">Couldn&apos;t load the report</div>
          <p className="footnote secondary" style={{ margin: 0 }}>Check your connection and reload the page.</p>
        </div>
      )}

      <div className="tr-kpis stagger">
        <Kpi n="B" icon="chain" label="Registry entries" value={r?.registry.entries} />
        <Kpi n="C" icon="seal" label="Fact-checks published" value={r?.factChecks} />
        <Kpi n="D" icon="people" label="Awaiting reviewers" value={r?.queue.open} />
      </div>

      <Section n={1} title="What people checked" sub="Every check is counted once, by its outcome, the channel it came through and its language.">
        <div className="tr-grid-3">
          <Breakdown title="By outcome" data={r?.checks.byOutcome} labels={(k) => OUTCOME[k]?.label ?? k} color={(k) => OUTCOME[k]?.c ?? "var(--brand)"} min={r?.minGroup} />
          <Breakdown title="By channel" data={r?.checks.byChannel} labels={(k) => CHANNEL[k] ?? k} color={() => "var(--brand-2)"} min={r?.minGroup} />
          <Breakdown title="By language" data={r?.checks.byLang} labels={(k) => LANG[k] ?? k} color={() => "var(--label-2)"} min={r?.minGroup} />
        </div>
      </Section>

      <Section n={2} title="Humans stay in charge" sub="The AI never declares a message false by itself. Anything it cannot prove goes to a person, who edits and approves the answer.">
        <div className="tr-grid-2">
          <div className="tile tr-card spotlight" onPointerMove={spotlight}>
            <h3 className="headline">Review queue</h3>
            <div className="tr-queue">
              {([["Open", r?.queue.open], ["Resolved", r?.queue.resolved], ["Dismissed", r?.queue.dismissed]] as const).map(([l, v]) => (
                <div key={l}>
                  <div className="tr-big">{v === undefined ? <span className="skeleton" style={{ display: "inline-block", width: 36, height: 28 }} /> : <CountUp value={v} />}</div>
                  <div className="tr-small-label">{l}</div>
                </div>
              ))}
            </div>
            <p className="footnote secondary" style={{ margin: "14px 0 0" }}>Claims are ranked by how harmful they could be, with voting-logistics claims first.</p>
          </div>
          <div className="tile tr-card spotlight" onPointerMove={spotlight}>
            <h3 className="headline">Reviewer verdicts</h3>
            <div className="tr-queue" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
              <div>
                <div className="tr-big">{r ? <CountUp value={r.verdicts} /> : <span className="skeleton" style={{ display: "inline-block", width: 36, height: 28 }} />}</div>
                <div className="tr-small-label">From the queue</div>
              </div>
              <div>
                <div className="tr-big">{r ? <CountUp value={r.factChecks} /> : <span className="skeleton" style={{ display: "inline-block", width: 36, height: 28 }} />}</div>
                <div className="tr-small-label">Fact-checks on file</div>
              </div>
            </div>
            <p className="footnote secondary" style={{ margin: "14px 0 0" }}>Approved verdicts are stored, so later copies of the same message are answered automatically.</p>
          </div>
        </div>
      </Section>

      {ev && (
        <Section n={3} title="How accurate it is" sub={`Measured on a held-out evaluation set on ${fmtDate(ev.generatedAt)}.`}>
          <div className="tr-gauges stagger">
            <Gauge value={ev.altered.detection} label="Altered messages caught" note={`${ev.altered.n} tampered samples · ${ev.altered.falseVerified} wrongly verified`} />
            <Gauge value={ev.matching.precision} label="Fact-check match precision" note={`Threshold ${ev.matching.threshold}`} />
            <Gauge value={ev.matching.recall} label="Fact-check match recall" note="Share of known claims found" />
            {ev.language ? <Gauge value={ev.language.accuracy} label="Language detection" note={`${ev.language.n} samples`} /> : <Gauge value={ev.normalisation} label="Text normalisation" note="Consistent fingerprints" />}
          </div>
          <div className="tr-grid-2">
            <div className="tile tr-card">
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
            </div>
            <div className="tile tr-card">
              <h3 className="headline">Triage priorities</h3>
              <p className="footnote secondary" style={{ margin: "-8px 0 16px" }}>How much each signal raises (or lowers) a claim&apos;s place in the review queue. Trained on {r?.triageModel.trainedOn} labelled claims.</p>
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
              <p className="footnote tertiary" style={{ margin: "16px 0 0" }}>
                {pc(ev.triage.topShare)} of the top 20% of the queue is harmful (base rate {pc(ev.triage.baseRate)}). Reviewers reach 80% of harmful claims after {ev.triage.reviewed} items instead of {ev.triage.randomReviewed}.
              </p>
            </div>
          </div>
        </Section>
      )}

      <Section n={ev ? 4 : 3} title="Registry integrity" sub="Every official broadcast is signed and appended to a public, tamper-evident chain.">
        <div className="tile tr-integrity spotlight" onPointerMove={spotlight}>
          <div className="tr-integrity-icon"><Icon name="shield" size={26} /></div>
          <div style={{ flex: "1 1 280px", minWidth: 0 }}>
            <div className="headline">{r ? `${r.registry.entries} entries · ${r.registry.issuers} issuers · ${r.registry.messages} signed messages` : <span className="skeleton" style={{ display: "inline-block", width: 260, height: 18 }} />}</div>
            <div className="tr-hash">{r ? <>head {r.registry.head}</> : <span className="skeleton" style={{ display: "inline-block", width: "80%", height: 14 }} />}</div>
          </div>
          <Link href="/registry" className="btn btn-tinted">Verify in your browser<Icon name="chevron" size={16} /></Link>
        </div>
      </Section>

      <Section n={ev ? 5 : 4} title="Our commitments">
        <div className="tr-principles stagger">
          <Principle icon="people" title="A person decides">Automated checks can confirm a signature or a published fact-check. Anything else is reviewed by a human.</Principle>
          <Principle icon="lock" title="Privacy first">Only aggregate counts are published. Groups smaller than {r?.minGroup ?? 5} are withheld.</Principle>
          <Principle icon="eye" title="Checkable by anyone">The registry, its hashes and signatures can be downloaded and verified independently.</Principle>
        </div>
      </Section>
    </div>
  );
}

function Section({ n, title, sub, children }: { n: number; title: string; sub?: string; children: React.ReactNode }) {
  const ref = useReveal<HTMLElement>();
  return (
    <section className="tr-section reveal" ref={ref}>
      <div className="tr-section-head">
        <div>
          <h2 className="tr-h2"><span className="tr-num">{String(n).padStart(2, "0")}</span>{title}</h2>
          {sub && <p className="subhead secondary">{sub}</p>}
        </div>
      </div>
      {children}
    </section>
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

/** The same outcome counts as section 1, as plain bars for the lime tile. Withheld groups are left out. */
function LeadBars({ data }: { data: Counts }) {
  const rows = Object.entries(data).filter((x): x is [string, number] => x[1] !== null).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, v]) => v));
  return (
    <div className="tr-lead-bars">
      {rows.map(([k, v]) => <div key={k}><span>{OUTCOME[k]?.label ?? k}</span><i style={{ width: `${(v / max) * 100}%` }} aria-hidden /><b>{v.toLocaleString("en-NG")}</b></div>)}
    </div>
  );
}

function Kpi({ n, icon, label, value }: { n: string; icon: IconName; label: string; value: number | undefined }) {
  return (
    <div className="tile reg-stat spotlight" onPointerMove={spotlight}>
      <div className="reg-stat-top"><span className="tile-label"><b>{n}</b> {label}</span><Icon name={icon} size={18} /></div>
      <div className="reg-stat-value tabular">{value === undefined ? <span className="skeleton" style={{ display: "inline-block", width: 48, height: 30 }} /> : <CountUp value={value} />}</div>
    </div>
  );
}

function Breakdown({ title, data, labels, color, min }: { title: string; data: Counts | undefined; labels: (k: string) => string; color: (k: string) => string; min?: number }) {
  const rows = data ? Object.entries(data).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1)) : [];
  const shown = rows.reduce((s, [, v]) => s + (v ?? 0), 0) || 1;
  return (
    <div className="tile tr-card spotlight" onPointerMove={spotlight}>
      <h3 className="headline">{title}</h3>
      <Revealed>
        <div className="tr-bars">
          {!data && Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton" style={{ height: 30 }} />)}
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

function Gauge({ value, label, note }: { value: number; label: string; note?: string }) {
  const ref = useReveal<HTMLDivElement>();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const go = () => setShown(value);
    if (el.dataset.in === "true") { go(); return; }
    const mo = new MutationObserver(() => { if (el.dataset.in === "true") go(); });
    mo.observe(el, { attributes: true, attributeFilter: ["data-in"] });
    return () => mo.disconnect();
  }, [ref, value]);
  return (
    <div className="tile tr-gauge spotlight" onPointerMove={spotlight} ref={ref}>
      <div className="tr-gauge-v" role="img" aria-label={`${label}: ${pc(value)}`}>
        <b aria-hidden><CountUp value={shown * 100} decimals={shown < 1 && shown > 0 ? 1 : 0} /><small>%</small></b>
        <div className="tr-ticks" aria-hidden>{Array.from({ length: 20 }, (_, i) => <i key={i} className={shown * 20 >= i + 0.5 ? "on" : undefined} />)}</div>
      </div>
      <div className="headline">{label}</div>
      {note && <div className="footnote tertiary">{note}</div>}
    </div>
  );
}

function Principle({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <div className="tile tr-principle spotlight" onPointerMove={spotlight}>
      <div className="reg-stat-icon"><Icon name={icon} size={18} /></div>
      <div className="headline">{title}</div>
      <p className="footnote secondary">{children}</p>
    </div>
  );
}

function CellBar({ v }: { v: number }) {
  return (
    <div className="tr-cellbar">
      <div className="tr-track"><i style={{ ["--w" as string]: `${v * 100}%`, ["--c" as string]: v >= 0.9 ? "var(--green)" : v >= 0.7 ? "var(--label-2)" : "var(--orange)" }} /></div>
      <span>{Math.round(v * 100)}%</span>
    </div>
  );
}
