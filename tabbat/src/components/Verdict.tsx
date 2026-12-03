"use client";

import { useId } from "react";
import { Icon, type IconName } from "./Icon";
import { CountUp, fmtDate } from "./ui";
import type { DiffOp } from "@/lib/similarity";
import { LANG_NAMES, type Outcome, type PublicMessage, type VerifyResult } from "@/lib/types";

const META: Record<Outcome, { icon: IconName; label: string; kicker: string; layer: 1 | 2 | 3 }> = {
  verified: { icon: "seal", label: "Proven by signature", kicker: "Verified official", layer: 1 },
  altered: { icon: "warning", label: "Proven by signature", kicker: "Altered copy", layer: 1 },
  outdated: { icon: "clock", label: "Proven by signature", kicker: "Genuine but outdated", layer: 1 },
  factcheck: { icon: "search", label: "Published fact-check", kicker: "Matches a fact-check", layer: 2 },
  unverified: { icon: "tray", label: "With human fact-checkers", kicker: "Sent to fact-checkers", layer: 3 },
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
        <span className="icon-tile vd-notice-tile" style={{ background: "var(--lime)", color: "var(--on-lime)", width: 26, height: 26, borderRadius: 8 }}>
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

/** Changed stretches of the diff, each as "what was signed" and "what arrived". */
function changes(diff: DiffOp[]) {
  const out: { from: string; to: string }[] = [];
  let open = false;
  for (const d of diff) {
    if (d.op === "same") {
      open = false;
      continue;
    }
    if (!open) out.push({ from: "", to: "" });
    open = true;
    const c = out[out.length - 1];
    const k = d.op === "removed" ? "from" : "to";
    c[k] = c[k] ? `${c[k]} ${d.text}` : d.text;
  }
  return out;
}

export function DiffView({ diff }: { diff: DiffOp[] }) {
  const list = changes(diff);
  return (
    <div className="vd-diff" role="group" aria-label="Comparison of the signed original and the message you received">
      <div className="vd-diff-head">
        <span className="tile-label"><span className="vd-strong">{list.length} {list.length === 1 ? "change" : "changes"}</span> · Word diff</span>
        <span className="vd-legend">
          <span><i className="vd-sw-orig" aria-hidden />Signed original</span>
          <span><i className="vd-sw-recv" aria-hidden />What you received</span>
        </span>
      </div>
      <div className="vd-diff-body">
        {diff.map((d, i) => (
          <span key={i}>
            {i > 0 && " "}
            {d.op === "removed" ? <del className="vd-del" aria-label={`original: ${d.text}`}>{d.text}</del> : d.op === "added" ? <ins className="vd-ins" aria-label={`changed to: ${d.text}`}>{d.text}</ins> : d.text}
          </span>
        ))}
      </div>
      <ol className="vd-changes" aria-label="Changes">
        {list.map((c, i) => (
          <li key={i}>
            <span className="vd-change-n" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
            <span>
              <strong>{c.from && c.to ? "Wording changed" : c.to ? "Words added" : "Words removed"}</strong>
              <span className="vd-change-text">{c.from && <span>{c.from}</span>}{c.from && c.to && <span aria-label="became"> → </span>}{c.to && <span>{c.to}</span>}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const LAYER_NAMES = { 1: "Provenance", 2: "Claim matching", 3: "Human review" } as const;
const LAYER_COLORS = { 1: "var(--brand)", 2: "var(--label)", 3: "var(--label-3)" } as const;

/* The one giant word for each outcome, and the words round the seal. */
const WORD: Record<Outcome, string> = { verified: "Official", altered: "Altered", outdated: "Outdated", factcheck: "Fact-checked", unverified: "In review" };
const SEAL: Record<Outcome, string> = {
  verified: "SIGNED BY THE ISSUER · IN THE REGISTRY ·",
  altered: "ORIGINAL IS SIGNED · THIS COPY CHANGED ·",
  outdated: "SIGNED BY THE ISSUER · NOT CURRENT NOW ·",
  factcheck: "PUBLISHED FACT-CHECK · HUMAN REVIEWED ·",
  unverified: "NO PROOF FOUND YET · A PERSON WILL CHECK ·",
};
const OUTDATED_WORD: Partial<Record<NonNullable<VerifyResult["outdatedReason"]>, string>> = { revoked: "Withdrawn", "not-yet-valid": "Not yet valid" };

/** Key facts shown under the giant word. Only what the result really holds. */
function facts(r: VerifyResult): { k: string; v: string; code?: boolean; tick?: boolean }[] {
  if (r.message)
    return [
      { k: "Issuer", v: r.message.issuer.name, tick: true },
      { k: "Check code", v: r.message.checkCode, code: true },
      { k: "Signed", v: fmtDate(r.message.signedAt) },
    ];
  if (r.factCheck)
    return [
      { k: "Fact-checker", v: r.factCheck.source.name },
      { k: "Rating", v: r.factCheck.rating.replace("-", " ") },
      { k: "Published", v: fmtDate(r.factCheck.publishedAt) },
    ];
  const out: { k: string; v: string; code?: boolean }[] = [];
  if (r.claimedIssuer) out.push({ k: "Claims to be from", v: r.claimedIssuer });
  if (r.ticket) out.push({ k: "Ticket", v: r.ticket, code: true });
  if (r.triage) out.push({ k: "Queue priority", v: `${Math.round(r.triage.score * 100)} / 100` });
  return out;
}

export function VerdictCard({ r }: { r: VerifyResult }) {
  const meta = META[r.outcome];
  const total = r.trace.reduce((a, s) => a + s.ms, 0);
  const word = (r.outcome === "outdated" && r.outdatedReason && OUTDATED_WORD[r.outdatedReason]) || WORD[r.outcome];
  const strip = facts(r);
  const arc = useId();
  return (
    <article className={`tile vd v-${r.outcome}`} aria-live="polite">
      <div className="vd-head">
        <span className="tile-label"><span className="vd-strong">03</span> Verdict</span>
        <span className="vd-proof"><i aria-hidden />{meta.label}</span>
        <span className="vd-time">Checked in {total.toFixed(1)} ms</span>
      </div>
      <div className="vd-hero">
        <div className="vd-word" style={{ ["--len" as string]: word.length + 1 }}>{word}<span aria-hidden>.</span></div>
        <div className="vd-hero-row">
          <div className="vd-head-main">
            <div className="vd-kicker">{meta.kicker}<span className="vd-kicker-layer">Layer {meta.layer} · {LAYER_NAMES[meta.layer]}</span></div>
            <h3 className="vd-title">{r.headline}</h3>
            <p className="vd-lead">{r.body}</p>
          </div>
          <div className="vd-seal" aria-hidden>
            <svg viewBox="0 0 132 132">
              <path id={arc} d="M66,66 m-52,0 a52,52 0 1,1 104,0 a52,52 0 1,1 -104,0" fill="none" />
              <circle className="vd-seal-out" cx="66" cy="66" r="64" />
              <circle className="vd-seal-in" cx="66" cy="66" r="40" />
              <text><textPath href={`#${arc}`} textLength="322" lengthAdjust="spacing">{SEAL[r.outcome]}</textPath></text>
            </svg>
            <span><Icon name={meta.icon} size={34} stroke={2} /></span>
          </div>
        </div>
        <div className="vd-pills">
          {r.checkCode && <span className="pill mono">{r.checkCode}</span>}
          {r.ticket && <span className="pill pill-blue mono">Ticket {r.ticket}</span>}
          {r.claimedIssuer && <span className="pill pill-orange">Claims to be from {r.claimedIssuer}</span>}
          <span className="pill" title={r.detected?.chosen ? "Language chosen by you" : "Language detected automatically"}>
            <Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[r.lang]}{r.detected && !r.detected.chosen ? (r.detected.certain ? " · detected" : " · best guess") : ""}
          </span>
        </div>
      </div>
      {strip.length > 0 && (
        <dl className="vd-strip">
          {strip.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd className={f.code ? "vd-code" : undefined}>{f.tick && <span className="vd-tick" aria-hidden><Icon name="check" size={10} stroke={3.4} /></span>}{f.v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="vd-body">
        {r.outcome === "altered" && r.diff && (
          <div className="vd-section">
            <DiffView diff={r.diff} />
            <p className="footnote secondary" style={{ margin: "10px 2px 0" }}>
              <del className="vd-del">Outlined</del> words are what the issuer signed.{" "}
              <ins className="vd-ins">Filled</ins> words were changed in the copy you received.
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
              <span className="icon-tile" style={{ background: "var(--label)", width: 26, height: 26, borderRadius: 8 }}><Icon name="search" size={15} stroke={2.2} /></span>
              <strong className="subhead">{r.factCheck.source.name}</strong>
              <span className={`pill ${r.factCheck.rating === "true" ? "pill-green" : "pill-red"}`}>{r.factCheck.rating.replace("-", " ")}</span>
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
