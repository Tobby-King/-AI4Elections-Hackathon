"use client";

import { Icon, type IconName } from "./Icon";
import { CountUp, fmtDate } from "./ui";
import type { DiffOp } from "@/lib/similarity";
import { LANG_NAMES, type Outcome, type PublicMessage, type VerifyResult } from "@/lib/types";

const META: Record<Outcome, { icon: IconName; pill: string; label: string; kicker: string; layer: 1 | 2 | 3 }> = {
  verified: { icon: "seal", pill: "pill-green", label: "Proven by signature", kicker: "Verified official", layer: 1 },
  altered: { icon: "warning", pill: "pill-red", label: "Proven by signature", kicker: "Altered copy", layer: 1 },
  outdated: { icon: "clock", pill: "pill-orange", label: "Proven by signature", kicker: "Genuine but outdated", layer: 1 },
  factcheck: { icon: "search", pill: "pill-indigo", label: "Published fact-check", kicker: "Matches a fact-check", layer: 2 },
  unverified: { icon: "tray", pill: "", label: "With human fact-checkers", kicker: "Sent to fact-checkers", layer: 3 },
};

const STATUS_PILL: Record<string, string> = {
  current: "pill-green",
  expired: "pill-orange",
  superseded: "pill-orange",
  revoked: "pill-red",
  "not-yet-valid": "pill-blue",
};

export function NoticeCard({ m, label }: { m: PublicMessage; label?: string }) {
  return (
    <div className="notice vd-notice">
      <div className="notice-head">
        <span className="icon-tile vd-notice-tile" style={{ background: "var(--grad-brand)", width: 26, height: 26, borderRadius: 8 }}>
          <Icon name="seal" size={15} stroke={2.2} />
        </span>
        <strong className="subhead">{m.issuer.name}</strong>
        <span className={`pill ${STATUS_PILL[m.status] ?? ""}`}>{m.status.replace(/-/g, " ")}</span>
        <span className="pill mono">{m.checkCode}</span>
      </div>
      {label && <div className="vd-label">{label}</div>}
      <div className="headline" style={{ marginBottom: 4 }}>{m.title}</div>
      <div className="notice-text">{m.text}</div>
      <div className="footnote secondary vd-notice-foot">
        <Icon name="lock" size={12} stroke={2.2} />
        <span>Signed {fmtDate(m.signedAt)} · valid {fmtDate(m.validFrom)} to {fmtDate(m.validUntil)} · registry entry #{m.seq}</span>
      </div>
    </div>
  );
}

export function DiffView({ diff }: { diff: DiffOp[] }) {
  return (
    <div className="diff vd-diff" aria-label="Comparison of the signed original and the message you received">
      <div className="diff-col vd-diff-orig">
        <h4><Icon name="seal" size={12} stroke={2.4} />Signed original</h4>
        {diff.filter((d) => d.op !== "added").map((d, i) =>
          d.op === "removed" ? <del key={i} className="chg" aria-label={`original: ${d.text}`}>{d.text}</del> : <span key={i}>{d.text}</span>,
        ).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}
      </div>
      <div className="diff-col vd-diff-recv">
        <h4><Icon name="warning" size={12} stroke={2.4} />What you received</h4>
        {diff.filter((d) => d.op !== "removed").map((d, i) =>
          d.op === "added" ? <ins key={i} className="chg" aria-label={`changed to: ${d.text}`}>{d.text}</ins> : <span key={i}>{d.text}</span>,
        ).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}
      </div>
    </div>
  );
}

const LAYER_NAMES = { 1: "Provenance", 2: "Claim matching", 3: "Human review" } as const;
const LAYER_COLORS = { 1: "var(--brand)", 2: "var(--indigo)", 3: "var(--gray)" } as const;

export function VerdictCard({ r }: { r: VerifyResult }) {
  const meta = META[r.outcome];
  const total = r.trace.reduce((a, s) => a + s.ms, 0);
  return (
    <article className={`verdict vd v-${r.outcome}`} aria-live="polite">
      <div className="vd-sheen" aria-hidden />
      <div className="verdict-head vd-head">
        <div className="vd-badge" aria-hidden>
          <span className="vd-ring" />
          <span className="vd-ring vd-ring-2" />
          <div className="verdict-icon vd-icon"><Icon name={meta.icon} size={26} stroke={2} /></div>
        </div>
        <div className="vd-head-main">
          <div className="vd-kicker">
            <span className="vd-kicker-dot" aria-hidden />
            {meta.kicker}
            <span className="vd-kicker-layer">Layer {meta.layer} · {LAYER_NAMES[meta.layer]}</span>
          </div>
          <h3 className="vd-title">{r.headline}</h3>
          <div className="vd-pills">
            <span className={`pill ${meta.pill}`}>{meta.label}</span>
            {r.checkCode && <span className="pill mono">{r.checkCode}</span>}
            {r.ticket && <span className="pill pill-blue mono">Ticket {r.ticket}</span>}
            {r.claimedIssuer && <span className="pill pill-orange">Claims to be from {r.claimedIssuer}</span>}
            <span className="pill" title={r.detected?.chosen ? "Language chosen by you" : "Language detected automatically"}>
              <Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[r.lang]}{r.detected && !r.detected.chosen ? (r.detected.certain ? " · detected" : " · best guess") : ""}
            </span>
          </div>
        </div>
      </div>
      <div className="verdict-body vd-body">
        <p className="vd-lead">{r.body}</p>

        {r.outcome === "altered" && r.diff && (
          <div className="vd-section">
            <DiffView diff={r.diff} />
            <p className="footnote secondary" style={{ margin: "10px 2px 0" }}>
              <span style={{ boxShadow: "inset 0 -2px 0 var(--green)", fontWeight: 600 }}>Underlined</span> words are what the issuer signed.{" "}
              <span style={{ boxShadow: "inset 0 -2px 0 var(--red)", textDecoration: "line-through", fontWeight: 600 }}>Struck</span> words were changed in the copy you received.
            </p>
          </div>
        )}
        {r.message && r.outcome !== "altered" && r.outcome !== "verified" && <NoticeCard m={r.message} label="The message you received" />}
        {r.message && r.outcome === "verified" && <NoticeCard m={r.message} />}
        {r.message && r.outcome === "altered" && <NoticeCard m={r.message} label="The real notice" />}
        {r.current && <NoticeCard m={r.current} label="Current notice" />}

        {r.factCheck && (
          <div className="notice vd-notice vd-fc">
            <div className="notice-head">
              <span className="icon-tile" style={{ background: "var(--indigo)", width: 26, height: 26, borderRadius: 8 }}><Icon name="search" size={15} stroke={2.2} /></span>
              <strong className="subhead">{r.factCheck.source.name}</strong>
              <span className="pill pill-red">{r.factCheck.rating.replace("-", " ")}</span>
            </div>
            <div className="vd-label">Claim</div>
            <div className="headline vd-claim">“{r.factCheck.claim}”</div>
            <div className="notice-text">{r.factCheck.summary}</div>
            <div className="vd-match">
              <span className="footnote secondary">Published {fmtDate(r.factCheck.publishedAt)}</span>
              <span className="vd-match-score">
                <span className="vd-match-bar" aria-hidden><i style={{ width: `${Math.min(1, r.factCheck.score) * 100}%` }} /></span>
                <span className="footnote tabular">match score {r.factCheck.score.toFixed(2)}</span>
              </span>
            </div>
          </div>
        )}

        {r.triage && (
          <div className="vd-triage">
            <div className="vd-triage-top">
              <span className="vd-label" style={{ margin: 0 }}>Queue priority</span>
              <span className="vd-triage-score tabular"><CountUp value={Math.round(r.triage.score * 100)} /><small> / 100</small></span>
            </div>
            <div className="vd-meter">
              <i style={{ width: `${r.triage.score * 100}%`, background: r.triage.score >= 0.7 ? "var(--red)" : r.triage.score >= 0.4 ? "var(--orange)" : "var(--green)" }} />
            </div>
            {r.triage.reasons.length > 0 && <p className="footnote secondary" style={{ margin: "10px 0 0" }}>Ranked by: {r.triage.reasons.join("; ")}.</p>}
          </div>
        )}
      </div>

      <details className="trace vd-trace">
        <summary>
          <Icon name="chevron" size={14} className="chev" />
          How Tabbat decided
          <span className="spacer" />
          <span className="vd-ms tabular">{total.toFixed(1)} ms</span>
        </summary>
        <div className="layers vd-layers">
          {r.trace.map((s, i) => (
            <div className="layer" key={i}>
              <span className="layer-dot" style={{ background: LAYER_COLORS[s.layer] }} title={LAYER_NAMES[s.layer]}>{s.layer}</span>
              <span>
                <strong>{LAYER_NAMES[s.layer]}</strong> · {s.step}
                <br />
                <span className="secondary">{s.result}</span>
              </span>
              <span className="tertiary tabular caption">{s.ms.toFixed(1)} ms</span>
            </div>
          ))}
          <p className="footnote secondary" style={{ margin: "6px 0 0" }}>{r.disclaimer}</p>
        </div>
      </details>
    </article>
  );
}
