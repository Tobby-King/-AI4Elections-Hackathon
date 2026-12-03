"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ThinkingOrb } from "thinking-orbs";
import { VoiceBeam } from "voice-glow";
import { VoiceOrb, type VoiceOrbState } from "voice-ring";
import { Icon, TabbatMark } from "@/components/Icon";
import { PixelReveal } from "@/components/PixelReveal";
import { Widget } from "@/components/Widget";
import { Sheet, useToast } from "@/components/ui";
import { toSpeech } from "@/lib/speech-text";
import { ModeSwitch } from "@/components/ModeSwitch";
import type { Engine, ResolvedWidget, StreamEvent, WidgetPlan } from "@/lib/insights";
import type { IconName } from "@/components/Icon";
import type { ScopeReply } from "@/lib/scope";
import { identifyLanguage } from "@/lib/langid";
import { LANG_NAMES, LANGS, type Lang } from "@/lib/types";
import { loadPins, planKey, savePins, toPlan } from "../dashboard/pins";
import { SPEEDS, speakText, useMicLevel, useSpeech, useVoices, type VoiceOption } from "../dashboard/voice";

type Block = { kind: "text"; id: string; text: string } | { kind: "widget"; widget: ResolvedWidget };

interface Turn {
  id: number;
  question: string;
  lang: Lang;
  status: string;
  title?: string;
  summary?: string;
  engine?: Engine;
  model?: string;
  blocks: Block[];
  done: boolean;
  ms?: number;
  error?: string;
  /** Set when the question was outside what Ask Tabbat answers. */
  scope?: ScopeReply;
  /** Every block has finished building on screen. */
  settled?: boolean;
}

type Phase = "idle" | "listening" | "thinking" | "answering" | "speaking";

const SUGGESTIONS: { q: string; icon: IconName; tag: string }[] = [
  { q: "What did voters get told?", icon: "bubble", tag: "Messages" },
  { q: "Altered messages by channel", icon: "warning", tag: "Tampering" },
  { q: "What is spreading right now?", icon: "flame", tag: "Trending" },
  { q: "How big is the review queue by state?", icon: "tray", tag: "Review" },
  { q: "Is the registry intact?", icon: "chain", tag: "Integrity" },
  { q: "How accurate is Tabbat?", icon: "seal", tag: "Accuracy" },
];

/** Who planned the answer, for the small badge on each reply. */
function engineLabel(engine: Engine, model?: string): { text: string; title: string; icon: IconName; cls: string } {
  if (engine === "claude") return { text: model ? `Claude · ${model}` : "Claude", title: "Planned by Claude", icon: "sparkles", cls: "pill-indigo" };
  if (engine === "model") return { text: `Tabbat model${model ? ` · ${model}` : ""}`, title: "Planned by Tabbat's own model", icon: "sparkles", cls: "pill-blue" };
  return { text: "Built-in planner", title: "Planned by built-in rules", icon: "list", cls: "" };
}

/** Resolved colour scheme (data-theme wins, else the OS), kept live. */
function useDarkScheme(): boolean {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      const t = document.documentElement.getAttribute("data-theme");
      setDark(t === "dark" ? true : t === "light" ? false : mq.matches);
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", read);
    return () => { obs.disconnect(); mq.removeEventListener("change", read); };
  }, []);
  return dark;
}

/** True below the given width, kept live. */
function useNarrow(px = 640): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${px}px)`);
    const read = () => setNarrow(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, [px]);
  return narrow;
}

/** Cursor-follow glow on the suggestion cards. */
function glow(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/** Greeting by the visitor's local time of day. */
function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  if (h >= 17 && h < 22) return "Good evening";
  return "Working late";
}

/**
 * Generative answer: blocks are revealed one after another as they arrive,
 * each waiting for the previous one to finish building (text typing, chart
 * construction). Numbers are already final; only the presentation is paced.
 */
function Blocks({ blocks, done, render, onSettled }: { blocks: Block[]; done: boolean; render: (b: Block, i: number) => React.ReactNode; onSettled: () => void }) {
  const [shown, setShown] = useState(0);
  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (shown >= blocks.length) {
      if (done) settledRef.current();
      return;
    }
    if (reduce) return setShown(blocks.length);
    const prev = blocks[shown - 1];
    const wait = !prev ? 120 : prev.kind === "text" ? 160 + Math.ceil(prev.text.split(/\s+/).length / 2) * 28 : prev.widget.kind === "kpi" ? 420 : 380 + ((prev.widget.rows?.length ?? prev.widget.matrix?.rows.length ?? prev.widget.stats?.length ?? prev.widget.statuses?.length ?? 2) * 90);
    const t = setTimeout(() => setShown((n) => n + 1), wait);
    return () => clearTimeout(t);
  }, [shown, blocks.length, done, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const building = shown < blocks.length || !done;
  return (
    <>
      {blocks.slice(0, shown).map(render)}
      {building && blocks.length > 0 && (
        <div className="ai-composing" aria-live="polite"><ThinkingOrb state="composing" size={20} theme="auto" aria-label="Composing" /><span className="ai-shimmer">Composing…</span></div>
      )}
    </>
  );
}

/** Reveals streamed text word by word. */
function TypeText({ text }: { text: string }) {
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(words.length);
    setN(0);
    const t = setInterval(() => setN((x) => (x >= words.length ? (clearInterval(t), x) : x + 2)), 28);
    return () => clearInterval(t);
  }, [words]);
  const typing = n < words.length;
  return (
    <p className="ai-text">
      <span aria-hidden>{words.slice(0, n).join("")}{typing && <span className="ai-caret" />}</span>
      <span className="sr-only">{text}</span>
    </p>
  );
}

export function AiExperience() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [override, setOverride] = useState<Lang | null>(null);
  const [voiceLang, setVoiceLang] = useState<Lang>("en");
  const [menuOpen, setMenuOpen] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const vc = useVoices();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const stopSpeech = useRef<() => void>(() => undefined);
  const [pins, setPins] = useState<WidgetPlan[]>([]);
  const [hello, setHello] = useState("Hello");
  const [orbType, setOrbType] = useState<"pixel" | "aura">("pixel");
  const mic = useMicLevel();
  const outRef = useRef(0);
  const orbRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const dark = useDarkScheme();
  const narrow = useNarrow();

  // "/" jumps to the prompt from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const saved = loadPins();
    if (saved) setPins(saved);
    else fetch("/api/insights").then((r) => r.json()).then((r: { defaultPins: WidgetPlan[] }) => setPins(r.defaultPins)).catch(() => undefined);
    setHello(greeting());
    const o = new URLSearchParams(window.location.search).get("orb");
    if (o === "aura" || o === "pixel") setOrbType(o);
    const t = setInterval(() => setHello(greeting()), 60_000);
    return () => clearInterval(t);
  }, []);

  const speech = useSpeech((text) => {
    mic.stop();
    void ask(text);
  });

  // Live language detection on every keystroke and every partial transcript.
  const liveText = speech.listening ? speech.interim : input;
  const live = useMemo(() => (liveText.trim().split(/\s+/).length >= 2 ? identifyLanguage(liveText) : null), [liveText]);
  const unsure = !override && Boolean(live && !live.certain);

  useEffect(() => {
    if (speech.listening) setPhase("listening");
    else setPhase((p) => (p === "listening" ? "idle" : p));
  }, [speech.listening]);
  useEffect(() => {
    if (speech.error) toast.show(speech.error, "warning");
  }, [speech.error, toast]);
  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  const orbState: VoiceOrbState = phase === "listening" ? "listening" : phase === "thinking" ? "processing" : phase === "answering" || phase === "speaking" ? "speaking" : "idle";
  const orbLevel = useCallback(() => (phase === "speaking" ? outRef.current : mic.levelRef.current), [phase, mic.levelRef]);

  async function toggleListening() {
    if (speech.listening) return speech.stop();
    if (!speech.supported) return toast.show("Voice input needs Chrome, Edge or Safari. You can type instead.", "warning");
    window.speechSynthesis?.cancel();
    await mic.start();
    speech.start(override ?? voiceLang);
  }

  const ask = useCallback(async (raw: string) => {
    const question = raw.trim();
    if (!question) return;
    const g = identifyLanguage(question);
    const qLang: Lang = override ?? (g.certain ? g.lang : voiceLang);
    if (!override && g.certain) setVoiceLang(g.lang);
    const id = Date.now();
    setInput("");
    setTurns((t) => [...t, { id, question, lang: qLang, status: "Understanding your question", blocks: [], done: false }]);
    setPhase("thinking");
    const update = (fn: (t: Turn) => Turn) => setTurns((all) => all.map((t) => (t.id === id ? fn(t) : t)));
    const spoken: string[] = [];
    try {
      const res = await fetch("/api/insights/stream", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, lang: qLang }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? `request failed (${res.status})`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as StreamEvent;
          if (ev.type === "status") update((t) => ({ ...t, status: ev.text }));
          else if (ev.type === "meta") {
            setPhase("answering");
            update((t) => ({ ...t, title: ev.title, summary: ev.summary, engine: ev.engine, model: ev.model }));
          } else if (ev.type === "text") {
            spoken.push(ev.text);
            update((t) => ({ ...t, blocks: [...t.blocks, { kind: "text", id: ev.id, text: ev.text }] }));
          } else if (ev.type === "widget") update((t) => ({ ...t, blocks: [...t.blocks, { kind: "widget", widget: ev.widget }] }));
          else if (ev.type === "scope") update((t) => ({ ...t, scope: ev.reply }));
          else if (ev.type === "error") update((t) => ({ ...t, error: ev.text }));
          else if (ev.type === "done") update((t) => ({ ...t, done: true, ms: ev.ms }));
        }
      }
      // A stream that ends early must never leave the answer spinning.
      update((t) => (t.done ? t : { ...t, done: true, error: t.error ?? (t.title ? undefined : "The answer didn't arrive. Please try again.") }));
    } catch (e) {
      const msg = (e as Error).message;
      update((t) => ({ ...t, done: true, error: /fetch|network|load failed/i.test(msg) ? "Can't reach Tabbat right now. Check your connection and try again." : msg }));
    }
  }, [override, voiceLang]); // eslint-disable-line react-hooks/exhaustive-deps

  /** What gets spoken: the title, summary and narration, cleaned for speech. */
  function script(t: Turn): string {
    const texts = t.blocks.filter((b): b is Extract<Block, { kind: "text" }> => b.kind === "text").map((b) => b.text);
    return toSpeech([t.title ? `${t.title}.` : "", t.summary ?? "", ...texts].filter(Boolean).join(" "));
  }
  const readable = (t: Turn) => Boolean(t.settled && !t.error && (t.summary || t.blocks.some((b) => b.kind === "text")));

  function stopReading() {
    stopSpeech.current();
    stopSpeech.current = () => undefined;
    setSpeakingId(null);
    setLoadingId(null);
  }

  function read(t: Turn) {
    if (speakingId === t.id || loadingId === t.id) return stopReading();
    stopReading();
    setLoadingId(t.id);
    stopSpeech.current = speakText(script(t), vc.voice, {
      levelRef: outRef,
      speed: vc.speed,
      onStart: () => {
        setLoadingId(null);
        setSpeakingId(t.id);
        setPhase("speaking");
      },
      onEnd: () => {
        setLoadingId(null);
        setSpeakingId((id) => (id === t.id ? null : id));
        setPhase((p) => (p === "speaking" ? "idle" : p));
      },
    });
  }

  /** Plain-text copy of the whole answer, including every chart's figures. */
  function plainText(t: Turn): string {
    const lines: string[] = [t.question, "", t.title ?? "", t.summary ?? ""];
    for (const b of t.blocks) {
      if (b.kind === "text") { lines.push("", b.text); continue; }
      const w = b.widget;
      lines.push("", w.title + (w.subtitle ? ` (${w.subtitle})` : ""));
      if (w.kind === "kpi") lines.push(w.value === null || w.value === undefined ? "fewer than 5" : String(w.value));
      w.rows?.forEach((r) => lines.push(`- ${r.label}: ${r.value === null ? "fewer than 5" : r.value}`));
      if (w.matrix) w.matrix.rows.forEach((r, i) => lines.push(`- ${r.label}: ${w.matrix!.cols.map((c, j) => `${c.label} ${w.matrix!.cells[i][j] ?? "<5"}`).join(", ")}`));
      w.stats?.forEach((x) => lines.push(`- ${x.label}: ${x.value}${x.foot ? ` (${x.foot})` : ""}`));
      w.statuses?.forEach((x) => lines.push(`- ${x.label}: ${x.ok ? "yes" : "no"}, ${x.note}`));
      w.items?.forEach((x) => lines.push(`- ${x.title}: ${x.detail}${x.badge ? ` (${x.badge})` : ""}`));
    }
    t.scope?.actions.forEach((a) => lines.push(`- ${a.label}`));
    if (t.blocks.some((b) => b.kind === "widget")) lines.push("", "Computed live by Tabbat from aggregated records.");
    return lines.filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").trim();
  }

  async function copy(t: Turn) {
    const text = plainText(t);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopiedId(t.id);
    window.setTimeout(() => setCopiedId((id) => (id === t.id ? null : id)), 1600);
  }

  const settle = useCallback((id: number) => {
    setTurns((all) => all.map((t) => (t.id === id && !t.settled ? { ...t, settled: true } : t)));
    setPhase((p) => (p === "answering" || p === "thinking" ? "idle" : p));
  }, []);

  useEffect(() => () => stopSpeech.current(), []);

  function pin(w: ResolvedWidget) {
    const p = toPlan(w);
    if (pins.some((x) => planKey(x) === planKey(p))) return;
    const next = [...pins, p];
    setPins(next);
    savePins(next);
    toast.show("Pinned to Components");
  }
  const isPinned = (w: ResolvedWidget) => pins.some((x) => planKey(x) === planKey(toPlan(w)));

  const caption = {
    idle: speech.supported ? "Tap the orb to speak, or type below" : "Type your question below",
    listening: "Listening…",
    thinking: "Thinking…",
    answering: "Building your answer",
    speaking: "Speaking",
  }[phase];
  const compact = turns.length > 0;
  const busy = phase === "thinking" || phase === "answering";
  const orbButton = (
    <button type="button" className={`ai-orb phase-${phase}`} onClick={toggleListening} aria-label={speech.listening ? "Stop listening" : "Start voice question"} aria-pressed={speech.listening}>
      <span className="ai-orb-halo" aria-hidden />
      <div ref={orbRef} className="ai-orb-inner">
        <VoiceOrb type={orbType} state={orbState} level={orbLevel} size={compact ? 48 : narrow ? 176 : 208} theme="auto" aria-label="Tabbat voice orb" />
      </div>
    </button>
  );

  return (
    <div className={`ai-full ${compact ? "is-compact" : ""} ai-phase-${phase}`}>
      <PixelReveal levelRef={mic.levelRef} orbRef={orbRef} className="ai-bg" />
      <div className="ai-aurora" aria-hidden><i /><i /><i /></div>

      <header className="ai-top">
        <Link href="/" className="ai-brand" aria-label="Tabbat home">
          <span className="ai-brand-tile"><TabbatMark size={20} color="#FFFFFF" accent="rgba(255,255,255,0.72)" /></span>
          <span className="ai-brand-name">Tabbat</span>
          <span className="ai-brand-tag">AI</span>
        </Link>
        {compact && (
          <div className="ai-top-orb">
            {orbButton}
            <p className="ai-caption" aria-live="polite">{caption}</p>
          </div>
        )}
        <div className="ai-top-right">
          <button type="button" className="ai-settings-btn" onClick={() => { stopReading(); setSettingsOpen(true); }} aria-label="Settings" title="Settings">
            <Icon name="gear" size={18} stroke={1.9} />
          </button>
          <ModeSwitch on onHero />
        </div>
      </header>

      <main className="ai-main" ref={threadRef}>
        <section className="ai-center" aria-label="Ask Tabbat">
          {!compact && (
            <div className="ai-hero-copy">
              <span className="ai-eyebrow"><span className="ai-live-dot" aria-hidden />Ask Tabbat · live election intelligence</span>
              <h1 className="ai-greeting">
                <span className="ai-greet-hello">{hello}.</span>
                <span className="ai-greet-q">What would you like to <span className="grad-text">know</span>?</span>
              </h1>
            </div>
          )}
          {!compact && orbButton}
          <p className="ai-caption" aria-live="polite">{caption}</p>
          {speech.listening && <p className="ai-interim">{speech.interim || " "}</p>}
          {mic.error && <p className="ai-error">{mic.error}</p>}
          {!compact && (
            <div className="ai-suggest" role="group" aria-label="Suggested questions">
              {SUGGESTIONS.map((s, i) => (
                <button key={s.q} type="button" className="ai-chip" style={{ "--i": i } as React.CSSProperties} onClick={() => ask(s.q)} onPointerMove={glow}>
                  <span className="ai-chip-icon"><Icon name={s.icon} size={16} stroke={2.1} /></span>
                  <span className="ai-chip-text">
                    <span className="ai-chip-tag">{s.tag}</span>
                    <span className="ai-chip-q">{s.q}</span>
                  </span>
                  <span className="ai-chip-go" aria-hidden><Icon name="arrowUp" size={14} stroke={2.6} /></span>
                </button>
              ))}
            </div>
          )}
        </section>

        {compact && (
          <div className="ai-thread">
            {turns.map((t) => {
              const working = !t.settled && !t.error;
              const eng = t.engine && !t.scope ? engineLabel(t.engine, t.model) : null;
              return (
                <section key={t.id} className="ai-turn" aria-label={t.question}>
                  <div className="ai-q"><div className="ai-q-bubble">{t.question}</div></div>
                  <article className={`ai-card${working ? " is-working" : ""}${t.error ? " is-error" : ""}`}>
                    <div className="ai-answer-head">
                      <span className="ai-avatar" aria-hidden><TabbatMark size={18} color="#FFFFFF" accent="rgba(255,255,255,0.72)" /></span>
                      <div className="ai-head-main">
                        <div className="ai-head-meta">
                          <span className="ai-who">Tabbat</span>
                          {t.lang !== "en" && <span className="pill"><Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[t.lang]}</span>}
                          {eng && (
                            <span className={`pill ${eng.cls}`} title={eng.title}>
                              <Icon name={eng.icon} size={12} stroke={2.2} />{eng.text}
                            </span>
                          )}
                        </div>
                        {t.title ? (
                          <h2 className="ai-title">
                            {t.scope && <Icon name={t.scope.kind === "partisan" || t.scope.kind === "personal" || t.scope.kind === "instructions" ? "shield" : t.scope.kind === "check" ? "seal" : t.scope.kind === "voter-info" ? "info" : t.scope.kind === "greeting" || t.scope.kind === "thanks" || t.scope.kind === "about" ? "sparkles" : "info"} size={20} stroke={2.1} className="ai-title-icon" />}
                            {t.title}
                          </h2>
                        ) : !t.error ? (
                          <div className="ai-status"><ThinkingOrb state="searching" size={20} theme="auto" aria-label="Working" /><span className="ai-shimmer">{t.status}…</span></div>
                        ) : null}
                        {t.summary && <p className="ai-summary">{t.summary}</p>}
                      </div>
                    </div>
                    {!t.title && !t.error && (
                      <div className="ai-skel" aria-hidden>
                        <span className="skeleton" style={{ width: "72%" }} />
                        <span className="skeleton" style={{ width: "94%" }} />
                        <span className="skeleton" style={{ width: "58%" }} />
                      </div>
                    )}
                    {t.title && !t.scope && t.blocks.length === 0 && !t.done && (
                      <div className="ai-skel-chart" aria-hidden>
                        {[64, 88, 42, 74, 30].map((w, i) => <span key={i} className="skeleton" style={{ width: `${w}%` }} />)}
                      </div>
                    )}
                    <div className="ai-blocks">
                      <Blocks
                        blocks={t.blocks}
                        done={t.done}
                        onSettled={() => settle(t.id)}
                        render={(b, i) =>
                          b.kind === "text" ? <TypeText key={`t${i}`} text={b.text} /> : (
                            <Widget key={b.widget.id} w={b.widget} animate full={b.widget.kind !== "kpi"} action={
                              <button className={`ai-pin${isPinned(b.widget) ? " is-pinned" : ""}`} onClick={() => pin(b.widget)} disabled={isPinned(b.widget)} aria-label={`Pin ${b.widget.title}`}>
                                <Icon name={isPinned(b.widget) ? "check" : "plus"} size={13} stroke={2.6} />{isPinned(b.widget) ? "Pinned" : "Pin"}
                              </button>
                            } />
                          )
                        }
                      />
                    </div>
                    {t.scope && t.scope.actions.length > 0 && (
                      <div className={`ai-scope kind-${t.scope.kind}`}>
                        {t.scope.actions.map((a) =>
                          a.href ? (
                            a.href.startsWith("/") ? (
                              <Link key={a.label} href={a.href} className="ai-scope-link">{a.label}<Icon name="chevron" size={12} stroke={2.6} /></Link>
                            ) : (
                              <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer" className="ai-scope-link">{a.label}<Icon name="link" size={13} stroke={2.4} /></a>
                            )
                          ) : (
                            <button key={a.label} type="button" className="chip" onClick={() => void ask(a.ask ?? a.label)}>{a.label}</button>
                          ),
                        )}
                      </div>
                    )}
                    {t.error && (
                      <div className="ai-err" role="alert">
                        <span className="ai-err-icon"><Icon name="warning" size={16} stroke={2.2} /></span>
                        <span className="ai-err-text">{t.error}</span>
                        <button type="button" className="ai-retry" onClick={() => void ask(t.question)}><Icon name="refresh" size={14} stroke={2.4} />Try again</button>
                      </div>
                    )}
                    {t.settled && !t.error && (
                      <div className="ai-actions">
                        {readable(t) && (
                          <button type="button" className={`ai-act${speakingId === t.id ? " is-on" : ""}`} onClick={() => read(t)} aria-pressed={speakingId === t.id}
                            aria-label={speakingId === t.id ? "Stop reading" : loadingId === t.id ? "Preparing audio, tap to cancel" : "Read this answer aloud"} title={speakingId === t.id ? "Stop" : "Read aloud"}>
                            {loadingId === t.id ? <span className="ai-spinner" /> : <Icon name={speakingId === t.id ? "stop" : "speaker"} size={17} stroke={2} />}
                          </button>
                        )}
                        <button type="button" className={`ai-act${copiedId === t.id ? " is-done" : ""}`} onClick={() => copy(t)} aria-label={copiedId === t.id ? "Copied" : "Copy answer"} title={copiedId === t.id ? "Copied" : "Copy"}>
                          <Icon name={copiedId === t.id ? "check" : "copy"} size={17} stroke={2} />
                        </button>
                        {copiedId === t.id && <span className="ai-act-note" role="status">Copied</span>}
                        {t.blocks.some((b) => b.kind === "widget") && <span className="ai-computed"><span className="ai-live-dot" aria-hidden />Computed live · {t.ms} ms</span>}
                      </div>
                    )}
                  </article>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <footer className="ai-bottom">
        <VoiceBeam level={() => mic.levelRef.current} paused={!speech.listening} theme={dark ? "dark" : "light"} className={`ai-beam ${speech.listening ? "on" : "off"}`}>
          <form className={`ai-bar${busy ? " is-busy" : ""}`} onSubmit={(e) => { e.preventDefault(); void ask(input); }}>
            <button type="button" className={`ai-mic ${speech.listening ? "on" : ""}`} onClick={toggleListening} aria-label={speech.listening ? "Stop listening" : "Speak your question"} aria-pressed={speech.listening}>
              <Icon name={speech.listening ? "xmark" : "mic"} size={19} stroke={2.2} />
            </button>
            <label htmlFor="ai-q" className="sr-only">Ask about Tabbat&rsquo;s numbers</label>
            <input id="ai-q" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={speech.listening ? "Listening…" : "Ask anything about Tabbat's numbers"} autoComplete="off" />
            {!input && !speech.listening && <kbd className="ai-kbd" aria-hidden>/</kbd>}
            <div className="ai-lang">
              {override ? (
                <button type="button" className="lang-chip" onClick={() => setOverride(null)} title="Tap to go back to automatic detection">{LANG_NAMES[override]} <Icon name="xmark" size={12} stroke={2.6} /></button>
              ) : unsure ? (
                <button type="button" className="lang-warn" onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Not sure which language this is. Choose a language." title="Not sure which language this is">
                  <Icon name="warning" size={16} stroke={2.2} />
                </button>
              ) : live ? (
                <span className="ai-lang-pill" title="Detected automatically as you type or speak"><Icon name="globe" size={12} stroke={2.2} />{LANG_NAMES[live.lang]}</span>
              ) : null}
              {menuOpen && (
                <div className="lang-menu" role="menu">
                  <div className="lang-menu-head">Not sure of the language. It is:</div>
                  {[...new Set([...(live?.ranked.map((r) => r.lang) ?? []), ...LANGS])].map((l, i) => (
                    <button key={l} type="button" role="menuitem" className="lang-item" onClick={() => { setOverride(l); setVoiceLang(l); setMenuOpen(false); }}>
                      <span>{LANG_NAMES[l]}</span>{i === 0 && <span className="caption tertiary">Best guess</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button className="ai-send" type="submit" disabled={!input.trim() || phase === "thinking"} aria-label="Ask"><Icon name="arrowUp" size={19} stroke={2.6} /></button>
          </form>
        </VoiceBeam>
        <p className="ai-foot">Every figure is computed live from aggregated records.</p>
      </footer>
      <VoiceSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} vc={vc} levelRef={outRef} />
      {toast.node}
    </div>
  );
}

const SAMPLE = "Hello, I am Tabbat. I check whether election messages really come from INEC.";

/** Settings sheet: choose the read-aloud voice and speed. Changes apply at once; Cancel puts them back. */
function VoiceSettings({ open, onClose, vc, levelRef }: { open: boolean; onClose: () => void; vc: ReturnType<typeof useVoices>; levelRef: { current: number } }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const stop = useRef<() => void>(() => undefined);
  const start = useRef<{ voice: string; speed: number } | null>(null);
  useEffect(() => {
    if (open) start.current = { voice: vc.voice, speed: vc.speed };
    else {
      stop.current();
      setPlaying(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function preview(id: string, speed = vc.speed) {
    stop.current();
    setPlaying(id);
    stop.current = speakText(SAMPLE, id, { levelRef, speed, onStart: () => undefined, onEnd: () => setPlaying((p) => (p === id ? null : p)) });
  }
  function pick(v: VoiceOption) {
    if (playing === v.id) {
      stop.current();
      return setPlaying(null);
    }
    vc.choose(v.id);
    preview(v.id);
  }
  const cancel = () => {
    if (start.current) {
      vc.choose(start.current.voice);
      vc.setSpeed(start.current.speed);
    }
    onClose();
  };
  const groups: { title: string; items: VoiceOption[] }[] = vc.voices.some((v) => v.kind === "server")
    ? [
        { title: "Female", items: vc.voices.filter((v) => v.gender === "female") },
        { title: "Male", items: vc.voices.filter((v) => v.gender === "male") },
      ]
    : [{ title: "Voices", items: vc.voices }];

  return (
    <Sheet open={open} onClose={cancel} title="Settings" action={<button className="btn btn-plain" style={{ fontWeight: 600 }} onClick={onClose}>Done</button>}>
      <h3 className="settings-title">Read-aloud voice</h3>
      {!vc.ready ? (
        <div className="settings-group" aria-busy="true"><div className="settings-row"><span className="ai-spinner" /> Loading voices…</div></div>
      ) : vc.voices.length === 0 ? (
        <p className="settings-note">This device has no voices for reading aloud.</p>
      ) : (
        groups.filter((g) => g.items.length).map((g) => (
          <section key={g.title} aria-label={g.title}>
            {groups.length > 1 && <h4 className="settings-sub">{g.title}</h4>}
            <div className="settings-group" role="radiogroup" aria-label={`${g.title} voices`}>
              {g.items.map((v) => {
                const on = vc.voice === v.id;
                return (
                  <button key={v.id} type="button" role="radio" aria-checked={on} className={`settings-row${on ? " on" : ""}`} onClick={() => pick(v)}>
                    <span className="settings-label">
                      <span>{v.label}</span>
                      <span className="caption secondary">{v.detail}{groups.length === 1 && v.gender !== "unknown" ? ` · ${v.gender === "female" ? "Female" : "Male"}` : ""}</span>
                    </span>
                    {playing === v.id ? (
                      <span className="settings-playing" aria-label="Playing sample, tap to stop"><Icon name="stop" size={16} stroke={2.2} /></span>
                    ) : on ? (
                      <Icon name="check" size={18} stroke={2.6} style={{ color: "var(--tint)" }} />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
      <p className="settings-note">Tap a voice to hear it.</p>

      <h3 className="settings-title">Speaking speed</h3>
      <div className="segmented" role="radiogroup" aria-label="Speaking speed" style={{ width: "100%" }}>
        {SPEEDS.map((x) => (
          <button key={x.value} type="button" role="radio" aria-checked={vc.speed === x.value} aria-pressed={vc.speed === x.value} style={{ flex: 1 }}
            onClick={() => { vc.setSpeed(x.value); if (vc.voice) preview(vc.voice, x.value); }}>{x.label}</button>
        ))}
      </div>
    </Sheet>
  );
}
