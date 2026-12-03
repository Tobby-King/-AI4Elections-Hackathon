"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { VerdictCard } from "@/components/Verdict";
import { api, spotlight } from "@/components/ui";
import { identifyLanguage } from "@/lib/langid";
import { LANG_NAMES, LANGS, type Lang, type Outcome, type VerifyResult } from "@/lib/types";

export interface Sample {
  label: string;
  dot: string;
  text: string;
}

type Turn = { id: number; text: string; result?: VerifyResult; error?: string };

/* The three layers every check runs through, in order. */
const LAYERS: { key: string; name: string; icon: IconName; c: string; doing: string; promise: string }[] = [
  { key: "provenance", name: "Provenance", icon: "seal", c: "var(--brand)", doing: "Matching signatures in the public registry", promise: "Was it signed by an official issuer? Matched against the tamper-evident registry." },
  { key: "factcheck", name: "Fact-check", icon: "search", c: "var(--brand-2)", doing: "Searching published fact-checks in five languages", promise: "Already debunked? Matched even when reworded or translated." },
  { key: "review", name: "Human review", icon: "people", c: "var(--brand-3)", doing: "Ranking by potential harm for fact-checkers", promise: "Neither? A trained fact-checker decides. The AI never says false." },
];

/** Which layer settled each outcome. */
const RESOLVED_AT: Record<Outcome, 1 | 2 | 3> = { verified: 1, altered: 1, outdated: 1, factcheck: 2, unverified: 3 };
const STEP_MS = 420;

const ANSWERS: { icon: IconName; c: string; t: string; s: string }[] = [
  { icon: "seal", c: "var(--green)", t: "Verified official", s: "Exact match to a signed, current notice." },
  { icon: "warning", c: "var(--red)", t: "Altered or outdated", s: "A real notice that was edited, expired, replaced or withdrawn. Tabbat shows what changed." },
  { icon: "search", c: "var(--indigo)", t: "Matches a fact-check", s: "A known rumour, even when reworded or in another language." },
  { icon: "tray", c: "var(--gray)", t: "Sent to fact-checkers", s: "Tabbat cannot prove it either way, so a person will review it. You get a ticket." },
];

function reducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/** First meaningful line of a sample, for the scenario tiles. */
function preview(text: string) {
  const lines = text.split("\n").map((l) => l.replace(/[*]/g, "").trim()).filter((l) => l && !/^forwarded/i.test(l));
  return lines.join(" ").replace(/\s+/g, " ");
}

/** Layered scan shown while a message is being checked. */
function ScanCard({ startedAt, final, outcome }: { startedAt: number; final?: 1 | 2 | 3; outcome?: Outcome }) {
  const [tick, setTick] = useState(() => Math.floor((Date.now() - startedAt) / STEP_MS));
  useEffect(() => {
    const h = setInterval(() => setTick(Math.floor((Date.now() - startedAt) / STEP_MS)), 80);
    return () => clearInterval(h);
  }, [startedAt]);
  // Without an answer yet, keep cycling through the layers.
  const active = final ? Math.min(tick, final - 1) : tick % 3;
  return (
    <div className={`chk-scan${final ? ` chk-v-${outcome}` : ""}`} role="status" aria-label="Checking the message">
      <div className="chk-scan-beam" aria-hidden />
      <div className="chk-scan-head">
        <span className="chk-scan-orb" aria-hidden><TabbatMark size={18} color="#fff" accent="rgba(255,255,255,0.7)" /></span>
        <span className="chk-scan-title">{final ? "Answer found" : "Checking"}</span>
        <span className="chk-scan-sub">{LAYERS[active].doing}</span>
      </div>
      <ol className="chk-scan-steps">
        {LAYERS.map((l, i) => {
          const state = final && i + 1 === final && tick >= final - 1 ? "hit" : i < active ? "done" : i === active ? "active" : "idle";
          return (
            <li key={l.key} className="chk-scan-step" data-state={state} style={{ ["--lc" as string]: l.c }}>
              <span className="chk-scan-dot" aria-hidden>
                {state === "done" ? <Icon name="check" size={13} stroke={3} /> : state === "hit" ? <Icon name={l.icon} size={13} stroke={2.4} /> : i + 1}
              </span>
              <span className="chk-scan-name">{l.name}</span>
              <span className="chk-scan-bar" aria-hidden><i /></span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TurnView({ t, onShown }: { t: Turn; onShown: () => void }) {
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
      <div className="chk-me">
        <div className="chk-bubble">{t.text}</div>
      </div>
      {shown && t.result ? (
        <VerdictCard r={t.result} />
      ) : shown && t.error ? (
        <div className="chk-error" role="alert">
          <span className="chk-error-icon"><Icon name="warning" size={18} stroke={2.2} /></span>
          <span>{t.error}</span>
        </div>
      ) : (
        <ScanCard startedAt={t.id} final={final} outcome={t.result?.outcome} />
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
  const [ticket, setTicket] = useState("");
  const [ticketResult, setTicketResult] = useState<string | null>(null);
  const [ticketBusy, setTicketBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);
  // Arriving from Ask Tabbat with a message (/?text=...): check it straight away.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const u = new URL(window.location.href);
    const incoming = u.searchParams.get("text")?.slice(0, 4000).trim();
    if (!incoming) return;
    u.searchParams.delete("text");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    void send(incoming);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const scrollToEnd = useCallback(() => {
    endRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "end" });
  }, []);
  useEffect(() => {
    if (turns.length) scrollToEnd();
  }, [turns.length, scrollToEnd]);
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [text]);

  async function send(msg: string) {
    const t = msg.trim();
    if (!t || busy) return;
    const id = Date.now();
    setTurns((x) => [...x, { id, text: t }]);
    setText("");
    setBusy(true);
    try {
      const result = await api<VerifyResult>("/api/verify", { json: { text: t, lang: override ?? undefined } });
      setTurns((x) => x.map((turn) => (turn.id === id ? { ...turn, result } : turn)));
      if (result.ticket) setTicket(result.ticket);
    } catch (e) {
      setTurns((x) => x.map((turn) => (turn.id === id ? { ...turn, error: (e as Error).message } : turn)));
    } finally {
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

  async function checkTicket() {
    if (!ticket.trim()) return;
    setTicketBusy(true);
    try {
      const tl = override ?? lastResult?.lang ?? "en";
      const r = await api<{ found: boolean; status?: string; answer?: { summary: string; rating: string; source: { name: string } } }>(`/api/ticket/${encodeURIComponent(ticket.trim())}?lang=${tl}`);
      setTicketResult(
        !r.found ? "No ticket with that code." : r.answer ? `Fact-checked: ${r.answer.rating}. ${r.answer.summary} (${r.answer.source.name})` : r.status === "dismissed" ? "Reviewed. No verdict was published." : "Still with fact-checkers. Rely on official INEC channels until then.",
      );
    } catch (e) {
      setTicketResult((e as Error).message);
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

  const ticketTone = !ticketResult ? "" : ticketResult.startsWith("Fact-checked") ? "indigo" : ticketResult.startsWith("Still with") ? "orange" : ticketResult.startsWith("Reviewed") ? "green" : "gray";
  const detected = !override && live?.certain && text.trim() ? LANG_NAMES[live.lang] : null;

  return (
    <div className="chk">
      <section className="chk-hero" aria-labelledby="chk-title">
        <div className="chk-hero-copy">
          <div className="chk-kicker">
            <span className="chk-live"><i aria-hidden />Live</span>
            <span>Election message verifier</span>
            <span className="chk-kicker-sep" aria-hidden>·</span>
            <span className="chk-kicker-year">Nigeria 2027</span>
          </div>
          <h1 id="chk-title" className="display chk-title">
            Is this message <span className="grad-text chk-title-word">real</span>?
          </h1>
          <p className="chk-lede">
            Paste or forward any election message. Tabbat tells you in seconds whether it is <strong>official</strong>, <strong>altered</strong>, <strong>outdated</strong>, already <strong>fact-checked</strong>, or with human fact-checkers.
          </p>
          <ul className="chk-trust" aria-label="Promises">
            <li><Icon name="lock" size={15} stroke={2.2} />Only a signature can say official</li>
            <li><Icon name="people" size={15} stroke={2.2} />Only a person can say false</li>
            <li><Icon name="globe" size={15} stroke={2.2} />English, Pidgin, Hausa, Yoruba, Igbo</li>
          </ul>
        </div>

        <ol className="chk-pipe" data-busy={busy || undefined} aria-label="How every check runs">
          <span className="chk-pipe-rail" aria-hidden><i /></span>
          {LAYERS.map((l, i) => (
            <li key={l.key} className="chk-pipe-step" style={{ ["--lc" as string]: l.c, ["--d" as string]: `${i * 0.12 + 0.15}s` }}>
              <span className="chk-pipe-node" aria-hidden><Icon name={l.icon} size={18} stroke={2.1} /></span>
              <span className="chk-pipe-text">
                <span className="chk-pipe-num">Layer 0{i + 1}</span>
                <span className="chk-pipe-name">{l.name}</span>
                <span className="chk-pipe-desc">{l.promise}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="chk-grid">
        <section className="chk-main" aria-label="Conversation">
          <div className="chk-thread">
            {turns.length === 0 && (
              <div className="chk-empty">
                <div className="chk-empty-head">
                  <div className="chk-demo" aria-hidden>
                    <div className="chk-demo-msg">
                      <span className="chk-demo-fwd"><Icon name="repost" size={11} stroke={2.4} />Forwarded many times</span>
                      <span className="chk-demo-line" style={{ width: "92%" }} />
                      <span className="chk-demo-line" style={{ width: "74%" }} />
                      <span className="chk-demo-line" style={{ width: "58%" }} />
                    </div>
                    <span className="chk-demo-beam" />
                    <span className="chk-demo-seal"><Icon name="seal" size={16} stroke={2.4} /></span>
                  </div>
                  <div>
                    <h2 className="title-2">Paste a message to begin</h2>
                    <p className="chk-empty-sub">WhatsApp forwards, SMS, posts or a check code like <span className="mono">TB-7K3Q</span>. Or try a real-world scenario:</p>
                  </div>
                </div>
                <div className="chk-samples" role="group" aria-label="Sample messages">
                  {samples.map((s) => (
                    <button key={s.label} type="button" className="chk-sample spotlight" onPointerMove={spotlight} onClick={() => send(s.text)} disabled={busy} style={{ ["--sc" as string]: s.dot }}>
                      <span className="chk-sample-top">
                        <span className="chk-sample-dot" aria-hidden />
                        <span className="chk-sample-label">{s.label}</span>
                        <Icon name="arrowUp" size={14} stroke={2.4} className="chk-sample-go" />
                      </span>
                      <span className="chk-sample-text" aria-hidden>{preview(s.text)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t) => <TurnView key={t.id} t={t} onShown={scrollToEnd} />)}
            <div ref={endRef} className="chk-end" />
          </div>

          <div className="chk-composer">
            {turns.length > 0 && (
              <div className="chk-chips" role="group" aria-label="Sample messages">
                {samples.map((s) => (
                  <button key={s.label} type="button" className="chk-chip" onClick={() => send(s.text)} disabled={busy} style={{ ["--sc" as string]: s.dot }}>
                    <span className="chk-chip-dot" aria-hidden />
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <form className="chk-row" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <label htmlFor="msg" className="sr-only">Message to check</label>
              <textarea
                id="msg"
                ref={taRef}
                rows={1}
                value={text}
                placeholder="Paste a message or a check code like TB-7K3Q"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(text);
                  }
                }}
              />
              <div className="chk-lang" ref={menuRef}>
                {override ? (
                  <button type="button" className="chk-lang-chip" onClick={() => setOverride(null)} aria-label={`Answering in ${LANG_NAMES[override]}. Remove to detect automatically.`} title="Tap to go back to automatic detection">
                    {LANG_NAMES[override]} <Icon name="xmark" size={12} stroke={2.6} />
                  </button>
                ) : unsure ? (
                  <button type="button" className="chk-lang-warn" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Tabbat is not sure which language this is. Choose a language." title="Not sure which language this is. Tap to choose.">
                    <Icon name="warning" size={16} stroke={2.2} />
                  </button>
                ) : null}
                {menuOpen && (
                  <div className="chk-lang-menu" role="menu" aria-label="Answer language">
                    <div className="chk-lang-head">Not sure of the language. Answer in:</div>
                    {options.map((l, i) => (
                      <button key={l} type="button" role="menuitem" className="chk-lang-item" onClick={() => choose(l)}>
                        <span>{LANG_NAMES[l]}</span>
                        {i === 0 && ranked.length > 0 && <span className="caption tertiary">Best guess</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button className="chk-send" type="submit" disabled={!text.trim() || busy} aria-label="Check message" onPointerMove={magnet} onPointerLeave={unmagnet}>
                {busy ? <span className="chk-spin" aria-hidden /> : <Icon name="arrowUp" size={20} stroke={2.6} />}
              </button>
            </form>
            <div className="chk-hint" aria-hidden>
              {detected ? (
                <span className="chk-hint-lang"><Icon name="globe" size={12} stroke={2.2} />{detected} detected</span>
              ) : (
                <span><Icon name="lock" size={12} stroke={2.2} />Checked against the signed public registry</span>
              )}
              <span className="chk-hint-keys"><span className="kbd">Enter</span> to check · <span className="kbd">Shift</span>+<span className="kbd">Enter</span> new line</span>
            </div>
          </div>
        </section>

        <aside className="chk-side" aria-label="About the answers">
          <div className="chk-block">
            <div className="chk-block-head">
              <span className="chk-label">The four answers</span>
              <span className="chk-label-note">No automatic “fake” label</span>
            </div>
            <div className="chk-answers">
              {ANSWERS.map((x) => (
                <div className="chk-answer spotlight" key={x.t} onPointerMove={spotlight} style={{ ["--ac" as string]: x.c }}>
                  <span className="chk-answer-icon" aria-hidden><Icon name={x.icon} size={18} stroke={2.1} /></span>
                  <div className="chk-answer-title">{x.t}</div>
                  <div className="chk-answer-sub">{x.s}</div>
                </div>
              ))}
            </div>
            <p className="chk-foot">There is no automatic “fake” label. Tabbat never guesses.</p>
          </div>

          <div className="chk-block">
            <form className="chk-ticket" onSubmit={(e) => { e.preventDefault(); checkTicket(); }}>
              <div className="chk-ticket-head">
                <span className="chk-ticket-icon" aria-hidden><Icon name="tray" size={18} stroke={2.1} /></span>
                <div>
                  <h2 className="chk-ticket-title">Check a ticket</h2>
                  <p className="chk-ticket-sub">Got a ticket from an earlier check? See if a fact-checker has answered.</p>
                </div>
              </div>
              <div className="chk-ticket-row">
                <label htmlFor="ticket" className="sr-only">Ticket code</label>
                <input id="ticket" className="input mono chk-ticket-input" placeholder="TQ-4M9X" value={ticket} onChange={(e) => setTicket(e.target.value.toUpperCase())} />
                <button className="btn btn-filled chk-ticket-btn" type="submit" disabled={ticketBusy}>
                  {ticketBusy ? <span className="chk-spin" aria-hidden /> : "Check"}
                </button>
              </div>
              {ticketResult && (
                <p key={ticketResult} className={`chk-ticket-result t-${ticketTone}`} role="status">
                  <span className="chk-ticket-dot" aria-hidden />
                  <span>{ticketResult}</span>
                </p>
              )}
            </form>
            <p className="chk-foot">When a fact-checker publishes a verdict, your ticket shows it, and every future copy of the message is answered instantly.</p>
          </div>

          <div className="chk-block">
            <div className="chk-block-head"><span className="chk-label">Also on</span></div>
            <div className="chk-channels">
              <a className="chk-channel spotlight" href="/phone" onPointerMove={spotlight} style={{ ["--ac" as string]: "var(--teal)" }}>
                <span className="chk-answer-icon" aria-hidden><Icon name="phone" size={18} /></span>
                <span className="chk-channel-main"><span className="chk-channel-title">SMS and USSD</span><span className="chk-channel-sub">Any phone, no data needed</span></span>
                <Icon name="chevron" size={16} className="chk-channel-go" />
              </a>
              <a className="chk-channel spotlight" href="/social" onPointerMove={spotlight} style={{ ["--ac" as string]: "var(--tint)" }}>
                <span className="chk-answer-icon" aria-hidden><Icon name="at" size={18} /></span>
                <span className="chk-channel-main"><span className="chk-channel-title">Ask @TabbatCheck on X</span><span className="chk-channel-sub">Answers in the thread, with proof</span></span>
                <Icon name="chevron" size={16} className="chk-channel-go" />
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
