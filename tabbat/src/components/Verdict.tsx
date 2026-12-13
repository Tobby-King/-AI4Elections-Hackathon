"use client";

import { Icon, type IconName } from "./Icon";
import { CountUp, fmtDate } from "./ui";
import { BIG_WORDS, CONTEXT, LABELS, REVIEWED_LANGS, STRINGS, fill, nameText, reasonText, type BigWord, type Label } from "@/lib/i18n";
import { identifyLanguage } from "@/lib/langid";
import type { DiffOp } from "@/lib/similarity";
import { LANG_NAMES, type Lang, type Outcome, type PublicMessage, type VerifyResult } from "@/lib/types";

const META: Record<Outcome, { icon: IconName; label: Label }> = {
  verified: { icon: "seal", label: "proofVerified" },
  altered: { icon: "warning", label: "proofAltered" },
  outdated: { icon: "clock", label: "proofOutdated" },
  factcheck: { icon: "search", label: "proofFactcheck" },
  unverified: { icon: "tray", label: "proofUnverified" },
};

const STATUS_PILL: Record<string, string> = {
  current: "pill-green",
  expired: "pill-orange",
  superseded: "pill-orange",
  revoked: "pill-red",
  "not-yet-valid": "pill-blue",
};

/** The notice keeps its own language, so a screen reader reads it with the right voice. */
const langOf = (text: string) => identifyLanguage(text).lang;

export function NoticeCard({ m, label, lang = "en" }: { m: PublicMessage; label?: string; lang?: Lang }) {
  const L = LABELS[lang];
  return (
    <div className="notice vd-notice">
      <div className="notice-head">
        <span className="icon-tile vd-notice-tile" style={{ background: "var(--lime)", color: "var(--on-lime)", width: 26, height: 26, borderRadius: 8 }}>
          <Icon name="seal" size={15} stroke={2.2} />
        </span>
        <strong className="subhead">{nameText(m.issuer.name, lang)}</strong>
        <span className={`pill ${STATUS_PILL[m.status] ?? ""}`}>{L[m.status]}</span>
        <span className="pill mono">{m.checkCode}</span>
      </div>
      {label && <div className="vd-label">{label}</div>}
      <div className="headline" lang={langOf(m.title)} style={{ marginBottom: 4 }}>{m.title}</div>
      <div className="notice-text" lang={langOf(m.text)}>{m.text}</div>
      <div className="footnote secondary vd-notice-foot">
        <Icon name="lock" size={12} stroke={2.2} />
        <span>{fill(L.noticeFoot, { date: fmtDate(m.signedAt, lang), a: fmtDate(m.validFrom, lang), b: fmtDate(m.validUntil, lang), n: String(m.seq) })}</span>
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

export function DiffView({ diff, lang = "en" }: { diff: DiffOp[]; lang?: Lang }) {
  const L = LABELS[lang];
  const list = changes(diff);
  const n = String(list.length);
  const wordsLang = langOf(diff.map((d) => d.text).join(" "));
  return (
    <div className="vd-diff" role="group" aria-label={L.comparison}>
      <div className="vd-diff-head">
        <span className="tile-label"><span className="vd-strong">{fill(list.length === 1 ? L.change : L.changes, { n })}</span></span>
        <span className="vd-legend">
          <span><i className="vd-sw-orig" aria-hidden />{L.signed}</span>
          <span><i className="vd-sw-recv" aria-hidden />{L.received}</span>
        </span>
      </div>
      <ol className="vd-changes" aria-label={L.changesList}>
        {list.slice(0, MAX_CHANGES).map((c, i) => (
          <li key={i} lang={wordsLang}>
            {c.before && <span>{c.before} </span>}
            {c.from && <><del className="vd-del"><span className="sr-only" lang={lang}>{fill(L.signedWord, { x: "" })}</span>{c.from}</del> </>}
            {c.to && <><ins className="vd-ins"><span className="sr-only" lang={lang}>{fill(L.receivedWord, { x: "" })}</span>{c.to}</ins> </>}
            {c.after}
          </li>
        ))}
      </ol>
      <Fold title={list.length > MAX_CHANGES ? fill(L.allChanges, { n }) : L.fullComparison}>
        <div className="vd-diff-body" lang={wordsLang}>
          {diff.map((d, i) => (
            <span key={i}>
              {i > 0 && " "}
              {d.op === "removed" ? <del className="vd-del" aria-label={fill(L.originalWord, { x: d.text })}>{d.text}</del> : d.op === "added" ? <ins className="vd-ins" aria-label={fill(L.changedToWord, { x: d.text })}>{d.text}</ins> : d.text}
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

function NoticeFold({ m, title, open, lang }: { m: PublicMessage; title: string; open?: boolean; lang: Lang }) {
  const L = LABELS[lang];
  return (
    <Fold title={title} open={open} side={<><span className={`pill ${STATUS_PILL[m.status] ?? ""}`}>{L[m.status]}</span><span className="pill mono">{m.checkCode}</span></>}>
      <NoticeCard m={m} lang={lang} />
    </Fold>
  );
}

const LAYER_NAMES = { 1: "layer1", 2: "layer2", 3: "layer3" } as const;
const LAYER_COLORS = { 1: "var(--brand)", 2: "var(--label)", 3: "var(--label-3)" } as const;


/** Only plain https links to an outlet are shown. */
const safeLink = (u?: string) => (u && /^https:\/\/[^\s"<>]+$/.test(u) ? u : undefined);

/** Key facts shown under the giant word. Only what the result really holds. */
function facts(r: VerifyResult): { k: string; v: string; code?: boolean; tick?: boolean; href?: string }[] {
  const L = LABELS[r.lang];
  if (r.message)
    return [
      { k: r.outcome === "altered" ? L.originalIssuer : L.issuer, v: nameText(r.message.issuer.name, r.lang), tick: r.outcome !== "altered" },
      { k: L.checkCode, v: r.message.checkCode, code: true },
      { k: L.signed, v: fmtDate(r.message.signedAt, r.lang) },
    ];
  if (r.factCheck)
    return [
      { k: L.factChecker, v: nameText(r.factCheck.source.name, r.lang), href: safeLink(r.factCheck.source.url) },
      // The outlet's own label stays beside Tabbat's rating, so nothing is lost in the mapping.
      { k: L.rating, v: STRINGS[r.lang].ratings[r.factCheck.rating] + (r.factCheck.source.label ? ` (“${r.factCheck.source.label}”)` : "") },
      { k: L.published, v: fmtDate(r.factCheck.publishedAt, r.lang) },
    ];
  const out: { k: string; v: string; code?: boolean }[] = [];
  if (r.claimedIssuer) out.push({ k: L.claimsToBeKey, v: r.claimedIssuer });
  if (r.ticket) out.push({ k: L.ticketKey, v: r.ticket, code: true });
  if (r.triage) out.push({ k: L.priority, v: `${Math.round(r.triage.score * 100)} / 100` });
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

/** The big answer word for a result. */
function bigWord(r: VerifyResult): BigWord {
  // An unknown code gets no ticket, so it is not waiting for anyone.
  if (r.outcome === "unverified" && !r.ticket) return "no-match";
  return r.outcome === "outdated" && (r.outdatedReason === "revoked" || r.outdatedReason === "not-yet-valid") ? r.outdatedReason : r.outcome;
}

/** A short line for screen readers when an answer appears: the big word and the headline. */
export function answerAnnouncement(r: VerifyResult): string {
  return `${BIG_WORDS[r.lang][bigWord(r)]}. ${r.headline}`;
}

export function VerdictCard({ r }: { r: VerifyResult }) {
  const meta = META[r.outcome];
  const L = LABELS[r.lang];
  const total = r.trace.reduce((a, s) => a + s.ms, 0);
  const unknownCode = bigWord(r) === "no-match";
  const word = BIG_WORDS[r.lang][bigWord(r)];
  // Marks above and below letters take no width, so they must not shrink the type.
  const len = word.normalize("NFD").replace(/\p{M}/gu, "").length + 1;
  // The fixed wording of this language, or this fact-check's summary in it, is still an unchecked AI draft.
  const draft = !REVIEWED_LANGS.includes(r.lang) || Boolean(r.factCheck?.draftTranslation);
  const strip = facts(r);
  const inStrip = (v: string) => strip.some((f) => f.v === v);
  const codeOnly = isCodeOnly(r);
  const guess = r.detected && !r.detected.chosen && !r.detected.certain;
  const pills = Boolean((r.checkCode && !inStrip(r.checkCode)) || (r.ticket && !inStrip(r.ticket)) || (r.claimedIssuer && !inStrip(r.claimedIssuer)) || guess);
  return (
    <article className={`tile vd v-${r.outcome}`} lang={r.lang}>
      <div className="vd-hero">
        <div className="vd-word" lang={r.lang} style={{ ["--len" as string]: len }}>{word}<span aria-hidden>.</span></div>
        <div className="vd-hero-row">
          <div className="vd-head-main">
            <span className="vd-proof"><Icon name={meta.icon} size={13} stroke={2.2} />{L[unknownCode ? "codeNotFound" : meta.label]}</span>
            {/* Other languages also show their full headline while translations await review. */}
            <h2 lang={r.lang} className={r.lang === "en" ? "sr-only" : "vd-title"}>{r.headline}</h2>
            <p className="vd-lead" lang={r.lang}>{lead(r)}</p>
          </div>
          <div className="vd-seal" aria-hidden><Icon name={meta.icon} size={34} stroke={2} /></div>
        </div>
        {draft && <p className="footnote secondary vd-draft">{L.draft}</p>}
        {pills && (
          <div className="vd-pills">
            {r.checkCode && !inStrip(r.checkCode) && <span className="pill mono">{r.checkCode}</span>}
            {r.ticket && !inStrip(r.ticket) && <span className="pill pill-blue mono">{fill(L.ticket, { x: r.ticket })}</span>}
            {r.claimedIssuer && !inStrip(r.claimedIssuer) && <span className="pill pill-orange">{fill(L.claimsToBe, { x: r.claimedIssuer })}</span>}
            {guess && <span className="pill"><Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[r.lang]} · {L.bestGuess}</span>}
          </div>
        )}
      </div>
      {strip.length > 0 && (
        <dl className="vd-strip" data-n={strip.length}>
          {strip.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd className={f.code ? "vd-code" : undefined}>{f.tick && <span className="vd-tick" aria-hidden><Icon name="check" size={10} stroke={3.4} /></span>}{f.href ? <a href={f.href} target="_blank" rel="noopener noreferrer">{f.v}</a> : f.v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="vd-body">
        {r.outcome === "altered" && r.diff && <DiffView diff={r.diff} lang={r.lang} />}
        {r.message && <NoticeFold m={r.message} open={codeOnly} lang={r.lang} title={r.outcome === "outdated" ? L.oldNotice : L.signedNotice} />}
        {r.current && <NoticeFold m={r.current} lang={r.lang} title={L.currentNotice} />}

        {r.factCheck && (
          <Fold title={<span lang={langOf(r.factCheck.claim)}>“{r.factCheck.claim}”</span>}>
            <div className="notice vd-notice vd-fc">
              <div className="notice-text">{r.factCheck.summary}</div>
              {safeLink(r.factCheck.source.url) && (
                <p className="footnote" style={{ margin: "8px 0 0" }}>
                  <a href={safeLink(r.factCheck.source.url)} target="_blank" rel="noopener noreferrer">{fill(L.readSource, { x: nameText(r.factCheck.source.name, r.lang) })} ↗</a>
                </p>
              )}
            </div>
          </Fold>
        )}

        {r.outcome === "unverified" && r.context && r.context.notices.some((n) => n.status === "current") && (
          <section className="vd-context" aria-labelledby="vd-context-h">
            <h3 id="vd-context-h" className="subhead" lang={r.lang}>{CONTEXT[r.lang].heading}</h3>
            <p className="footnote" lang={r.lang} style={{ margin: "4px 0 10px" }}>
              {CONTEXT[r.lang].note}
              {r.lang !== "en" && <span className="secondary"> ({L.draft})</span>}
            </p>
            {r.context.notices.filter((n) => n.status === "current").map((n) => (
              <div key={n.messageId} style={{ marginBottom: 8 }}>
                <NoticeCard m={n} lang={r.lang} />
              </div>
            ))}
          </section>
        )}

        {r.triage && (
          <Fold title={L.whyPriority}>
            <div className="vd-triage">
              <div className="vd-triage-top">
                <span className="vd-label" style={{ margin: 0 }}>{L.queuePriority}</span>
                <span className="vd-triage-score tabular"><CountUp value={Math.round(r.triage.score * 100)} /><small> / 100</small></span>
              </div>
              <div className="vd-meter">
                <i style={{ width: `${r.triage.score * 100}%`, background: r.triage.score >= 0.7 ? "var(--red)" : r.triage.score >= 0.4 ? "var(--orange)" : "var(--green)" }} />
              </div>
              {r.triage.reasons.length > 0 && <p className="footnote secondary" style={{ margin: "10px 0 0" }}>{fill(L.rankedBy, { x: r.triage.reasons.map((x) => reasonText(x, r.lang)).join("; ") })}</p>}
            </div>
          </Fold>
        )}
      </div>

      <details className="trace vd-trace">
        <summary>
          <Icon name="chevron" size={14} className="chev" />
          {L.why}
        </summary>
        <div className="layers vd-layers">
          <p className="vd-full" lang={r.lang}>{r.body}</p>
          <p className="footnote secondary" style={{ margin: 0 }}>{LANG_NAMES[r.lang]}{r.detected ? (r.detected.chosen ? ` · ${L.chosenByYou}` : r.detected.certain ? ` · ${L.detected}` : ` · ${L.bestGuess}`) : ""} · {fill(L.checkedIn, { n: total.toFixed(1) })}</p>
          {r.trace.map((s, i) => (
            <div className="layer" key={i}>
              <span className="layer-dot" style={{ background: LAYER_COLORS[s.layer] }} title={L[LAYER_NAMES[s.layer]]}>{s.layer}</span>
              <span>
                <strong>{L[LAYER_NAMES[s.layer]]}</strong> · {s.step}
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
