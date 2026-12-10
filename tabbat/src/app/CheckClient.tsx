"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { VerdictCard, answerAnnouncement } from "@/components/Verdict";
import { api } from "@/components/ui";
import { LABELS, STRINGS, fill, nameText, type Label } from "@/lib/i18n";
import { isBlank, parseTicket } from "@/lib/message";
import { identifyLanguage } from "@/lib/langid";
import { LANG_NAMES, LANGS, type Lang, type Outcome, type Rating, type VerifyResult } from "@/lib/types";
import { isReviewed, reviewNote } from "@/lib/language-review";
import { toSpeech } from "@/lib/speech-text";
import { speakText, useVoices, voiceForLang } from "./dashboard/voice";

export interface Sample {
  label: string;
  dot: string;
  text: string;
}

type Turn = { id: number; text: string; lang: Lang; result?: VerifyResult; error?: string };

/* The three layers every check runs through, in order. */
const LAYERS: { key: string; label: Label; name: string; icon: IconName; promise: string }[] = [
  { key: "provenance", label: "layer1", name: "Provenance", icon: "seal", promise: "Was it signed by an official issuer? Matched against the tamper-evident registry." },
  { key: "factcheck", label: "layerFactcheck", name: "Fact-check", icon: "search", promise: "Already debunked? Matched even when reworded or translated." },
  { key: "review", label: "layer3", name: "Human review", icon: "people", promise: "Neither? A trained fact-checker decides. The AI never says false." },
];

/** Which layer settled each outcome. */
const RESOLVED_AT: Record<Outcome, 1 | 2 | 3> = { verified: 1, altered: 1, outdated: 1, factcheck: 2, unverified: 3 };
const STEP_MS = 420;

const ANSWERS: { icon: IconName; t: string; s: string }[] = [
  { icon: "seal", t: "Official", s: "Exact match to a signed, current notice." },
  { icon: "warning", t: "Altered or old", s: "A real notice that was edited, expired, replaced or withdrawn. Tabbat shows what changed." },
  { icon: "search", t: "Fact-checked", s: "A known rumour, even when reworded or in another language." },
  { icon: "tray", t: "In review", s: "Tabbat cannot prove it either way, so a person will review it. You get a ticket." },
];

function reducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** Layered scan shown while a message is being checked. */
function ScanCard({ startedAt, lang, final, outcome }: { startedAt: number; lang: Lang; final?: 1 | 2 | 3; outcome?: Outcome }) {
  const L = LABELS[lang];
  const [tick, setTick] = useState(() => Math.floor((Date.now() - startedAt) / STEP_MS));
  useEffect(() => {
    const h = setInterval(() => setTick(Math.floor((Date.now() - startedAt) / STEP_MS)), 80);
    return () => clearInterval(h);
  }, [startedAt]);
  // Without an answer yet, keep cycling through the layers.
  const active = final ? Math.min(tick, final - 1) : tick % 3;
  return (
    <div className={`chk-scan${final ? ` chk-v-${outcome}` : ""}`} role="status" aria-label={lang === "en" ? "Checking the message" : L.checking} lang={lang}>
      <div className="chk-scan-beam" aria-hidden />
      <div className="chk-scan-head">
        <span className="chk-scan-orb" aria-hidden><TabbatMark size={18} color="var(--on-lime)" accent="var(--on-lime)" /></span>
        <span className="chk-scan-title">{final ? L.answerFound : L.checking}</span>
      </div>
      <ol className="chk-scan-steps">
        {LAYERS.map((l, i) => {
          const state = final && i + 1 === final && tick >= final - 1 ? "hit" : i < active ? "done" : i === active ? "active" : "idle";
          return (
            <li key={l.key} className="chk-scan-step" data-state={state}>
              <span className="chk-scan-dot" aria-hidden>
                {state === "done" ? <Icon name="check" size={13} stroke={3} /> : state === "hit" ? <Icon name={l.icon} size={13} stroke={2.4} /> : i + 1}
              </span>
              <span className="chk-scan-name">{L[l.label]}</span>
              <span className="chk-scan-bar" aria-hidden><i /></span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** What gets read aloud: the answer word, the headline, then the full explanation. */
function spoken(r: VerifyResult): string {
  return toSpeech(`${answerAnnouncement(r)}. ${r.body}`, r.lang);
}

type Reader = { state: (id: number) => "idle" | "loading" | "speaking"; toggle: (id: number, r: VerifyResult) => void; voiceFor: (r: VerifyResult) => string };

function TurnView({ t, onShown, reader }: { t: Turn; onShown: () => void; reader: Reader }) {
  const settled = Boolean(t.result || t.error);
  const final = t.result ? RESOLVED_AT[t.result.outcome] : undefined;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!settled || shown) return;
    // Let the scan narrate the layers that actually ran, then reveal the answer.
    const wait = t.error || reducedMotion() ? 0 : Math.max(0, t.id + STEP_MS * (final ?? 1) + 380 - Date.now());
    const h = setTimeout(() => setShown(true), wait);
    return () => clearTimeout(h);
  }, [settled, shown, final, t.id, t.error]);
  useEffect(() => {
    if (shown) onShown();
  }, [shown, onShown]);

  return (
    <div className="chk-turn">
      {/* Present from the start of the turn, so screen readers announce the answer when it appears. */}
      <p className="sr-only" role="status" lang={t.result?.lang ?? t.lang}>{shown && t.result ? answerAnnouncement(t.result) : ""}</p>
      <details className="tile chk-me">
        <summary>
          <span className="tile-label" lang={t.result?.lang ?? t.lang}>{LABELS[t.result?.lang ?? t.lang].message} <Icon name="chevron" size={13} className="chk-chev" /></span>
          <span className="chk-bubble">{t.text}</span>
        </summary>
      </details>
      {shown && t.result ? (
        <>
          <VerdictCard r={t.result} />
          {reader.voiceFor(t.result) && (() => {
            const st = reader.state(t.id);
            const L = LABELS[t.result.lang];
            return (
              <button type="button" className={`chk-read${st !== "idle" ? " is-on" : ""}`} onClick={() => reader.toggle(t.id, t.result!)} aria-pressed={st === "speaking"} lang={t.result.lang}>
                {st === "loading" ? <span className="chk-spin" aria-hidden /> : <Icon name={st === "speaking" ? "stop" : "speaker"} size={16} stroke={2.2} />}
                {st === "idle" ? L.readAloud : L.stopReading}
              </button>
            );
          })()}
        </>
      ) : shown && t.error ? (
        <div className="chk-error" role="alert">
          <span className="chk-error-icon"><Icon name="warning" size={18} stroke={2.2} /></span>
          <span>{t.error}</span>
        </div>
      ) : (
        <ScanCard startedAt={t.id} lang={t.result?.lang ?? t.lang} final={final} outcome={t.result?.outcome} />
      )}
    </div>
  );
}

export function CheckClient({ samples }: { samples: Sample[] }) {
  // Tabbat detects the language itself. A person only picks one when it is unsure.
  const [override, setOverride] = useState<Lang | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  // Set at once, so a second click cannot send again before the page redraws.
  const sending = useRef(false);
  const [ticket, setTicket] = useState("");
  const [ticketResult, setTicketResult] = useState<{ text: string; tone: string; lang?: Lang } | null>(null);
  const [allSamples, setAllSamples] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // Read aloud: Tabbat's own voices when they answer, otherwise a voice on this device.
  const vc = useVoices();
  const [reading, setReading] = useState<{ id: number; loading: boolean } | null>(null);
  const stopRead = useRef<() => void>(() => undefined);
  const levelRef = useRef(0);
  useEffect(() => () => stopRead.current(), []);
  const reader: Reader = {
    state: (id) => (reading?.id === id ? (reading.loading ? "loading" : "speaking") : "idle"),
    voiceFor: (r) => voiceForLang(r.lang, vc.voice),
    toggle: (id, r) => {
      const same = reading?.id === id;
      stopRead.current();
      stopRead.current = () => undefined;
      setReading(null);
      const voice = voiceForLang(r.lang, vc.voice);
      if (same || !voice) return;
      setReading({ id, loading: true });
      stopRead.current = speakText(spoken(r), voice, {
        levelRef,
        speed: vc.speed,
        onStart: () => setReading((x) => (x?.id === id ? { id, loading: false } : x)),
        onEnd: () => setReading((x) => (x?.id === id ? null : x)),
      });
    },
  };
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) { setMenuOpen(false); if (e instanceof KeyboardEvent) menuRef.current?.querySelector("button")?.focus(); }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);
  // Arriving from Ask Tabbat with a message (/check?text=...): check it straight away.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const u = new URL(window.location.href);
    const incoming = u.searchParams.get("text")?.trim();
    if (!incoming) return;
    u.searchParams.delete("text");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    void send(incoming);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const scrollToEnd = useCallback(() => {
    endRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }, []);
  useEffect(() => {
    if (turns.length) scrollToEnd();
  }, [turns.length, scrollToEnd]);
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 260)}px`;
  }, [text]);

  async function send(msg: string) {
    const t = msg.trim();
    if (isBlank(t) || sending.current) return;
    const asked = parseTicket(t);
    if (asked) {
      setText("");
      setTicket(asked);
      document.getElementById("ticket")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
      return void checkTicket(asked);
    }
    sending.current = true;
    const id = Date.now();
    setTurns((x) => [...x, { id, text: t, lang: override ?? identifyLanguage(t).lang }]);
    setText("");
    setBusy(true);
    try {
      const result = await api<VerifyResult>("/api/verify", { json: { text: t, lang: override ?? undefined } });
      setTurns((x) => x.map((turn) => (turn.id === id ? { ...turn, result } : turn)));
      if (result.ticket) setTicket(result.ticket);
    } catch (e) {
      setTurns((x) => x.map((turn) => (turn.id === id ? { ...turn, error: (e as Error).message } : turn)));
      // Give the message back so it can be sent again, unless something new was typed.
      setText((now) => (now.trim() ? now : t));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const lastTurn = [...turns].reverse().find((t) => t.result);
  const lastResult = lastTurn?.result;
  const live = useMemo(() => (text.trim().split(/\s+/).length >= 3 ? identifyLanguage(text) : null), [text]);
  const unsure = !override && (text.trim() ? Boolean(live && !live.certain) : Boolean(lastResult && !lastResult.detected.certain && !lastResult.detected.chosen));
  const ranked = (text.trim() && live ? live.ranked.map((r) => r.lang) : lastResult ? [lastResult.detected.lang] : []) as Lang[];
  const options = [...new Set([...ranked, ...LANGS])];

  async function choose(l: Lang) {
    setOverride(l);
    setMenuOpen(false);
    // If the last answer was a guess, show it again in the chosen language (same ticket, not counted twice).
    if (!text.trim() && lastTurn && lastResult && !lastResult.detected.certain && !lastResult.detected.chosen) {
      try {
        const result = await api<VerifyResult>("/api/verify", { json: { text: lastTurn.text, lang: l, rerender: true, ticket: lastResult.ticket } });
        setTurns((x) => x.map((turn) => (turn.id === lastTurn.id ? { ...turn, result } : turn)));
      } catch {
        /* keep the earlier answer */
      }
    }
  }

  async function checkTicket(code = ticket) {
    if (!code.trim()) return;
    setTicketBusy(true);
    try {
      const tl = override ?? lastResult?.lang ?? "en";
      const r = await api<{ found: boolean; status?: string; answer?: { claim: string; summary: string; rating: Rating; source: { name: string } } }>(`/api/ticket/${encodeURIComponent(code.trim())}?lang=${tl}`);
      const L = LABELS[tl];
      setTicketResult({
        lang: tl,
        ...(!r.found
          ? { text: L.ticketNone, tone: "gray" }
          : r.answer
            ? { text: `${fill(L.claimChecked, { claim: r.answer.claim })} ` + fill(L.ticketAnswer, { rating: STRINGS[tl].ratings[r.answer.rating], summary: r.answer.summary, source: nameText(r.answer.source.name, tl) }), tone: "indigo" }
            : r.status === "dismissed"
              ? { text: L.ticketDismissed, tone: "green" }
              : { text: L.ticketOpen, tone: "orange" }),
      });
    } catch (e) {
      setTicketResult({ text: (e as Error).message, tone: "gray" });
    } finally {
      setTicketBusy(false);
    }
  }

  // Magnetic send button: it leans gently toward the pointer.
  function magnet(e: React.PointerEvent<HTMLButtonElement>) {
    const b = e.currentTarget;
    const r = b.getBoundingClientRect();
    b.style.setProperty("--tx", `${((e.clientX - r.left) / r.width - 0.5) * 8}px`);
    b.style.setProperty("--ty", `${((e.clientY - r.top) / r.height - 0.5) * 8}px`);
  }
  function unmagnet(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.style.setProperty("--tx", "0px");
    e.currentTarget.style.setProperty("--ty", "0px");
  }

  const detected = !override && live?.certain && text.trim() ? LANG_NAMES[live.lang] : null;

  // One sample per kind of answer; the rest wait behind "More".
  const few = samples.filter((s, i) => samples.findIndex((x) => x.dot === s.dot) === i).slice(0, 5);
  const shownSamples = allSamples ? [...few, ...samples.filter((s) => !few.includes(s))] : few;
  const started = turns.length > 0;

  return (
    <div className="chk">
      <div className="chk-grid bento" data-started={started || undefined}>
        <section className="tile chk-composer" aria-labelledby="chk-title">
          <h1 id="chk-title" className="display chk-title">
            Did INEC <span className="grad-text">really</span> send this?
          </h1>
          <form className="chk-form" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <div className="chk-box">
              <label htmlFor="msg" className="sr-only">Message to check</label>
              <textarea
                id="msg"
                ref={taRef}
                rows={3}
                value={text}
                placeholder="Paste message or code"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(text);
                  }
                }}
              />
              <div className="chk-box-bar">
                <span className="chk-hint" aria-hidden>
                  {detected && <span className="chk-hint-lang"><Icon name="globe" size={13} stroke={2.2} />{detected}</span>}
                </span>
                <div className="chk-lang" ref={menuRef}>
                  {override ? (
                    <button type="button" className="chk-lang-chip" onClick={() => setOverride(null)} aria-label={`Answering in ${LANG_NAMES[override]}. Remove to detect automatically.`} title="Tap to go back to automatic detection">
                      {LANG_NAMES[override]} <Icon name="xmark" size={12} stroke={2.6} />
                    </button>
                  ) : unsure ? (
                    <button type="button" className="chk-lang-warn" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-label="Tabbat is not sure which language this is. Choose a language." title="Not sure which language this is. Tap to choose.">
                      <Icon name="warning" size={16} stroke={2.2} />
                    </button>
                  ) : null}
                  {menuOpen && (
                    <div className="chk-lang-menu" role="group" aria-label="Answer language">
                      <div className="chk-lang-head">Answer in:</div>
                      {options.map((l, i) => (
                        <button key={l} type="button" className="chk-lang-item" onClick={() => choose(l)}>
                          <span>{LANG_NAMES[l]}{reviewNote(l) && <span className="lang-review-note">{reviewNote(l)}</span>}</span>
                          {i === 0 && ranked.length > 0 && <span className="caption tertiary">Best guess</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <button className="chk-send" type="submit" disabled={isBlank(text) || busy} aria-label="Check message" onPointerMove={magnet} onPointerLeave={unmagnet}>
              {busy ? <><span className="chk-spin" aria-hidden />Checking</> : <>Check <Icon name="arrowUp" size={18} stroke={2.6} className="chk-send-arrow" /></>}
            </button>
          </form>
          <div className="chk-chips" role="group" aria-label="Sample messages">
            <span className="tile-label">Samples</span>
            {shownSamples.map((s) => (
              <button key={s.label} type="button" className="chk-chip" onClick={() => send(s.text)} disabled={busy} style={{ ["--sc" as string]: s.dot }}>
                <span className="chk-chip-dot" aria-hidden />
                {s.label}
              </button>
            ))}
            {samples.length > few.length && (
              <button type="button" className="chk-chip chk-chip-more" aria-expanded={allSamples} onClick={() => setAllSamples((x) => !x)}>{allSamples ? "Less" : "More"}</button>
            )}
          </div>
        </section>

        <section className="chk-main" aria-label="Conversation">
          <div ref={endRef} className="chk-end" />
          <div className="chk-thread">
            {!started && (
              <div className="tile tile-lime chk-promise">
                <Icon name="people" size={40} stroke={1.9} />
                <p className="chk-promise-word">Only people can say false</p>
                <ul className="chk-langs" aria-label="Supported languages">
                  {LANGS.map((l) => <li key={l}>{LANG_NAMES[l]}</li>)}
                </ul>
                <p className="caption chk-langs-note">
                  {LANGS.every(isReviewed) ? "Every language has been reviewed by a native speaker." : `${LANGS.filter((l) => !isReviewed(l)).map((l) => LANG_NAMES[l]).join(", ")}: AI draft, not yet reviewed by a native speaker.`}
                  {LANGS.some((l) => l !== "en" && isReviewed(l)) && ` Reviewed by a native speaker: ${LANGS.filter((l) => l !== "en" && isReviewed(l)).map((l) => LANG_NAMES[l]).join(", ")}.`}
                </p>
              </div>
            )}
            {/* Newest first, so the latest answer always sits next to the composer. */}
            {[...turns].reverse().map((t) => <TurnView key={t.id} t={t} onShown={scrollToEnd} reader={reader} />)}
          </div>
        </section>
      </div>

      <aside className="chk-side bento" aria-label="About the answers">
        <ul className="tile chk-answers" aria-label="The four answers">
          {ANSWERS.map((x, i) => (
            <li key={x.t}><span className="chk-answer-icon" data-n={i + 1} aria-hidden><Icon name={x.icon} size={17} stroke={2.1} /></span>{x.t}</li>
          ))}
        </ul>

        <form className="tile chk-ticket" onSubmit={(e) => { e.preventDefault(); checkTicket(); }}>
          <h2 className="chk-h2">Check a ticket</h2>
          <div className="chk-ticket-row">
            <label htmlFor="ticket" className="sr-only">Ticket code</label>
            <input id="ticket" className="input mono chk-ticket-input" placeholder="TQ-4M9X" value={ticket} onChange={(e) => setTicket(e.target.value.toUpperCase())} />
            <button className="btn btn-filled chk-ticket-btn" type="submit" disabled={ticketBusy}>
              {ticketBusy ? <span className="chk-spin" aria-hidden /> : "Check"}
            </button>
          </div>
          {ticketResult && (
            <p key={ticketResult.text} className={`chk-ticket-result t-${ticketResult.tone}`} role="status" lang={ticketResult.lang}>
              <span className="chk-ticket-dot" aria-hidden />
              <span>{ticketResult.text}</span>
            </p>
          )}
        </form>

        <div className="chk-channels">
          <a className="tile chk-channel" href="/phone">
            <span className="chk-channel-icon" aria-hidden><Icon name="phone" size={18} /></span>
            <span className="chk-channel-title">SMS, USSD</span>
            <Icon name="chevron" size={16} className="chk-channel-go" />
          </a>
          <a className="tile chk-channel" href="/social">
            <span className="chk-channel-icon" aria-hidden><Icon name="at" size={18} /></span>
            <span className="chk-channel-title">Simulated X</span>
            <Icon name="chevron" size={16} className="chk-channel-go" />
          </a>
        </div>

        <details className="tile chk-how">
          <summary>How it works <Icon name="chevron" size={15} className="chk-chev" /></summary>
          <ol className="chk-pipe" aria-label="How every check runs">
            {LAYERS.map((l, i) => (
              <li key={l.key}><strong>{i + 1}. {l.name}</strong><span>{l.promise}</span></li>
            ))}
          </ol>
          <ul className="chk-pipe chk-pipe-4" aria-label="What each answer means">
            {ANSWERS.map((x) => <li key={x.t}><strong>{x.t}</strong><span>{x.s}</span></li>)}
          </ul>
          <p className="chk-foot">Only a signature can say official. Tabbat never adds a “fake” label by itself.</p>
        </details>
      </aside>
    </div>
  );
}
