"use client";

import { Icon, type IconName } from "./Icon";
import { CountUp, fmtDate } from "./ui";
import { BIG_WORDS, REVIEWED_LANGS, STRINGS, fill, type BigWord } from "@/lib/i18n";
import type { DiffOp } from "@/lib/similarity";
import { LANG_NAMES, type Outcome, type PublicMessage, type VerifyResult } from "@/lib/types";

const META: Record<Outcome, { icon: IconName; label: string }> = {
  verified: { icon: "seal", label: "Proven by signature" },
  altered: { icon: "warning", label: "Only the original is signed" },
  outdated: { icon: "clock", label: "Signed, not current" },
  factcheck: { icon: "search", label: "Published fact-check" },
  unverified: { icon: "tray", label: "Not yet reviewed" },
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

/** Changed stretches of the diff, each with a few unchanged words either side. */
function changes(diff: DiffOp[]) {
  const words = diff.flatMap((d) => d.text.split(/\s+/).filter(Boolean).map((w) => ({ op: d.op, w })));
  const out: { before: string; from: string; to: string; after: string }[] = [];
  for (let i = 0; i < words.length; ) {
    if (words[i].op === "same") { i++; continue; }
    let j = i;
    while (j < words.length && words[j].op !== "same") j++;
    let a = i;
    while (a > 0 && i - a < 2 && words[a - 1].op === "same") a--;
    let b = j;
    while (b < words.length && b - j < 2 && words[b].op === "same") b++;
    const text = (x: typeof words) => x.map((y) => y.w).join(" ");
    out.push({
      before: text(words.slice(a, i)),
      from: text(words.slice(i, j).filter((x) => x.op === "removed")),
      to: text(words.slice(i, j).filter((x) => x.op === "added")),
      after: text(words.slice(j, b)),
    });
    i = j;
  }
  return out;
}

const MAX_CHANGES = 4;

export function DiffView({ diff }: { diff: DiffOp[] }) {
  const list = changes(diff);
  return (
    <div className="vd-diff" role="group" aria-label="Comparison of the signed original and the message you received">
      <div className="vd-diff-head">
        <span className="tile-label"><span className="vd-strong">{list.length} {list.length === 1 ? "change" : "changes"}</span></span>
        <span className="vd-legend">
          <span><i className="vd-sw-orig" aria-hidden />Signed</span>
          <span><i className="vd-sw-recv" aria-hidden />Received</span>
        </span>
      </div>
      <ol className="vd-changes" aria-label="Changes">
        {list.slice(0, MAX_CHANGES).map((c, i) => (
          <li key={i}>
            {c.before && <span>{c.before} </span>}
            {c.from && <><del className="vd-del"><span className="sr-only">signed: </span>{c.from}</del> </>}
            {c.to && <><ins className="vd-ins"><span className="sr-only">received: </span>{c.to}</ins> </>}
            {c.after}
          </li>
        ))}
      </ol>
      <Fold title={list.length > MAX_CHANGES ? `All ${list.length} changes` : "Full comparison"}>
        <div className="vd-diff-body">
          {diff.map((d, i) => (
            <span key={i}>
              {i > 0 && " "}
              {d.op === "removed" ? <del className="vd-del" aria-label={`original: ${d.text}`}>{d.text}</del> : d.op === "added" ? <ins className="vd-ins" aria-label={`changed to: ${d.text}`}>{d.text}</ins> : d.text}
            </span>
          ))}
        </div>
      </Fold>
    </div>
  );
}

function Fold({ title, side, open, children }: { title: React.ReactNode; side?: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="vd-fold" open={open}>
      <summary><Icon name="chevron" size={14} className="vd-chev" /><span className="vd-fold-title">{title}</span>{side}</summary>
      {children}
    </details>
  );
}

function NoticeFold({ m, title, open }: { m: PublicMessage; title: string; open?: boolean }) {
  return (
    <Fold title={title} open={open} side={<><span className={`pill ${STATUS_PILL[m.status] ?? ""}`}>{m.status.replace(/-/g, " ")}</span><span className="pill mono">{m.checkCode}</span></>}>
      <NoticeCard m={m} />
    </Fold>
  );
}

const LAYER_NAMES = { 1: "Provenance", 2: "Claim matching", 3: "Human review" } as const;
const LAYER_COLORS = { 1: "var(--brand)", 2: "var(--label)", 3: "var(--label-3)" } as const;


/** Key facts shown under the giant word. Only what the result really holds. */
function facts(r: VerifyResult): { k: string; v: string; code?: boolean; tick?: boolean }[] {
  if (r.message)
    return [
      { k: r.outcome === "altered" ? "Original issuer" : "Issuer", v: r.message.issuer.name, tick: r.outcome !== "altered" },
      { k: "Check code", v: r.message.checkCode, code: true },
      { k: "Signed", v: fmtDate(r.message.signedAt) },
    ];
  if (r.factCheck)
    return [
      { k: "Fact-checker", v: r.factCheck.source.name },
      { k: "Rating", v: STRINGS[r.lang].ratings[r.factCheck.rating] },
      { k: "Published", v: fmtDate(r.factCheck.publishedAt) },
    ];
  const out: { k: string; v: string; code?: boolean }[] = [];
  if (r.claimedIssuer) out.push({ k: "Claims to be", v: r.claimedIssuer });
  if (r.ticket) out.push({ k: "Ticket", v: r.ticket, code: true });
  if (r.triage) out.push({ k: "Priority", v: `${Math.round(r.triage.score * 100)} / 100` });
  return out;
}

/** A code on its own proves the notice exists, not that the rest of the text is unchanged. */
const isCodeOnly = (r: VerifyResult) => Boolean(r.message && r.body.includes(r.message.text));

/** The short meaning, in the voter's language: what it is and what to do. The full text sits in the trace. */
function lead(r: VerifyResult) {
  if (r.factCheck) return pick(r.factCheck.summary, "start");
  if (r.message && isCodeOnly(r)) return r.body.slice(0, r.body.indexOf(r.message.text)).replace(/[\s:“"]+$/, "") + ".";
  if (r.outcome === "altered") return pick(r.body, "ends");
  if (r.outcome === "unverified" && r.ticket) {
    const note = r.claimedIssuer ? fill(STRINGS[r.lang].unverified.claims, { claimed: r.claimedIssuer }) : "";
    return pick(note && r.body.endsWith(note) ? r.body.slice(0, -note.length) : r.body, "most");
  }
  return r.body;
}

/** First two sentences, the first and the last, or the first two and the last. */
function pick(text: string, how: "start" | "ends" | "most") {
  const s = text.trim().split(/(?<=[.!?])\s+(?=\p{Lu})/u);
  return (s.length < 3 ? s : how === "start" ? s.slice(0, 2) : how === "ends" ? [s[0], s[s.length - 1]] : [s[0], s[1], s[s.length - 1]]).join(" ");
}

export function VerdictCard({ r }: { r: VerifyResult }) {
  const meta = META[r.outcome];
  const total = r.trace.reduce((a, s) => a + s.ms, 0);
  // An unknown code gets no ticket, so it is not waiting for anyone.
  const unknownCode = r.outcome === "unverified" && !r.ticket;
  const key: BigWord = unknownCode ? "no-match" : r.outcome === "outdated" && (r.outdatedReason === "revoked" || r.outdatedReason === "not-yet-valid") ? r.outdatedReason : r.outcome;
  const word = BIG_WORDS[r.lang][key];
  // Marks above and below letters take no width, so they must not shrink the type.
  const len = word.normalize("NFD").replace(/\p{M}/gu, "").length + 1;
  const draft = !REVIEWED_LANGS.includes(r.lang);
  const strip = facts(r);
  const inStrip = (v: string) => strip.some((f) => f.v === v);
  const codeOnly = isCodeOnly(r);
  const guess = r.detected && !r.detected.chosen && !r.detected.certain;
  const pills = Boolean((r.checkCode && !inStrip(r.checkCode)) || (r.ticket && !inStrip(r.ticket)) || (r.claimedIssuer && !inStrip(r.claimedIssuer)) || guess);
  return (
    <article className={`tile vd v-${r.outcome}`} aria-live="polite">
      <div className="vd-hero">
        <div className="vd-word" lang={r.lang} style={{ ["--len" as string]: len }}>{word}<span aria-hidden>.</span></div>
        <div className="vd-hero-row">
          <div className="vd-head-main">
            <span className="vd-proof"><Icon name={meta.icon} size={13} stroke={2.2} />{unknownCode ? "Code not found" : meta.label}</span>
            {/* Other languages also show their full headline while translations await review. */}
            <h2 lang={r.lang} className={r.lang === "en" ? "sr-only" : "vd-title"}>{r.headline}</h2>
            <p className="vd-lead" lang={r.lang}>{lead(r)}</p>
          </div>
          <div className="vd-seal" aria-hidden><Icon name={meta.icon} size={34} stroke={2} /></div>
        </div>
        {draft && <p className="footnote secondary vd-draft">Draft translation, not yet reviewed</p>}
        {pills && (
          <div className="vd-pills">
            {r.checkCode && !inStrip(r.checkCode) && <span className="pill mono">{r.checkCode}</span>}
            {r.ticket && !inStrip(r.ticket) && <span className="pill pill-blue mono">Ticket {r.ticket}</span>}
            {r.claimedIssuer && !inStrip(r.claimedIssuer) && <span className="pill pill-orange">Claims to be {r.claimedIssuer}</span>}
            {guess && <span className="pill"><Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[r.lang]} · best guess</span>}
          </div>
        )}
      </div>
      {strip.length > 0 && (
        <dl className="vd-strip" data-n={strip.length}>
          {strip.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd className={f.code ? "vd-code" : undefined}>{f.tick && <span className="vd-tick" aria-hidden><Icon name="check" size={10} stroke={3.4} /></span>}{f.v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="vd-body">
        {r.outcome === "altered" && r.diff && <DiffView diff={r.diff} />}
        {r.message && <NoticeFold m={r.message} open={codeOnly} title={r.outcome === "outdated" ? "Old notice" : "Signed notice"} />}
        {r.current && <NoticeFold m={r.current} title="Current notice" />}

        {r.factCheck && (
          <Fold title={<>“{r.factCheck.claim}”</>}>
            <div className="notice vd-notice vd-fc">
              <div className="notice-text">{r.factCheck.summary}</div>
              <div className="vd-match">
                <span className="vd-match-score">
                  <span className="vd-match-bar" aria-hidden><i style={{ width: `${Math.min(1, r.factCheck.score) * 100}%` }} /></span>
                  <span className="footnote tabular">match score {r.factCheck.score.toFixed(2)}</span>
                </span>
              </div>
            </div>
          </Fold>
        )}

        {r.triage && (
          <Fold title="Why this priority">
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
          </Fold>
        )}
      </div>

      <details className="trace vd-trace">
        <summary>
          <Icon name="chevron" size={14} className="chev" />
          Why
        </summary>
        <div className="layers vd-layers">
          <p className="vd-full" lang={r.lang}>{r.body}</p>
          <p className="footnote secondary" style={{ margin: 0 }}>{LANG_NAMES[r.lang]}{r.detected ? (r.detected.chosen ? " · chosen by you" : r.detected.certain ? " · detected" : " · best guess") : ""} · checked in {total.toFixed(1)} ms</p>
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
