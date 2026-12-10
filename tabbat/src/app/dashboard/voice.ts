"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/types";

/**
 * Microphone level for the orb and waves. Audio is analysed in the browser
 * only; nothing is recorded or uploaded by this hook.
 */
export function useMicLevel() {
  const levelRef = useRef(0);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<() => void>(() => undefined);

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      let raf = 0;
      const tick = () => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const target = Math.min(1, rms * 7);
        // Fast attack, slow release: feels responsive without flicker.
        levelRef.current += (target - levelRef.current) * (target > levelRef.current ? 0.5 : 0.08);
        raf = requestAnimationFrame(tick);
      };
      tick();
      stopRef.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        levelRef.current = 0;
      };
      setActive(true);
    } catch (e) {
      setError((e as Error).name === "NotAllowedError" ? "Microphone permission was declined." : "No microphone is available.");
      setActive(false);
    }
  }, []);

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => undefined;
    setActive(false);
  }, []);

  useEffect(() => () => stopRef.current(), []);
  return { levelRef, active, error, start, stop };
}

// Minimal typing for the Web Speech API (not in TypeScript's DOM lib everywhere).
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export const SPEECH_LOCALE: Record<Lang, string> = { en: "en-NG", pcm: "en-NG", ha: "ha-NG", yo: "yo-NG", ig: "ig-NG" };

/** Browser speech-to-text with live partial results. */
export function useSpeech(onFinal: (text: string) => void) {
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    setSupported(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);

  const start = useCallback((lang: Lang) => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    recRef.current?.abort();
    const rec = new Ctor();
    rec.lang = SPEECH_LOCALE[lang];
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = "";
    rec.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else live += r[0].transcript;
      }
      setInterim((finalText + " " + live).trim());
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") setError(e.error === "language-not-supported" ? "This browser cannot transcribe that language yet. Type instead, or pick English." : `Speech error: ${e.error}`);
    };
    rec.onend = () => {
      setListening(false);
      const text = finalText.trim();
      setInterim("");
      if (text) finalRef.current(text);
    };
    setError(null);
    setInterim("");
    recRef.current = rec;
    rec.start();
    setListening(true);
  }, []);

  const stop = useCallback(() => recRef.current?.stop(), []);
  useEffect(() => () => recRef.current?.abort(), []);
  return { supported, listening, interim, error, start, stop };
}

/** A voice the reader can choose. Server voices are Tabbat's own; device voices come from the browser. */
export interface VoiceOption {
  id: string;
  label: string;
  detail: string;
  gender: "female" | "male" | "unknown";
  kind: "server" | "device";
}

export const DEVICE_PREFIX = "device:";
const VOICE_KEY = "tabbat.voice";
const SPEED_KEY = "tabbat.voiceSpeed";
export const SPEEDS = [
  { value: 0.9, label: "Slower" },
  { value: 1, label: "Normal" },
  { value: 1.12, label: "Faster" },
] as const;

// Common female and male system voice names (macOS, Windows, Android, ChromeOS).
const FEMALE = /\b(female|woman|samantha|zira|susan|hazel|karen|moira|tessa|victoria|fiona|serena|aria|jenny|libby|sonia|natasha|ezinne|catherine|kate|allison|ava|joanna|kendra|kimberly|salli|amy|emma|olivia|nicky|veena|heera|linda|heather|eva|zoe|martha|stephanie|shelley|sandy|flo|grandma)\b/i;
const MALE = /\b(male|man|abeo|daniel|david|mark|george|james|alex|fred|tom|aaron|arthur|oliver|ryan|guy|thomas|rishi|lee|matthew|brian|joey|justin|russell|eddy|reed|rocko|grandpa|ralph|albert|junior)\b/i;

function regionName(lang: string): string {
  const region = lang.split(/[-_]/)[1];
  if (!region) return "English";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(region.toUpperCase()) ?? region;
  } catch {
    return region;
  }
}

/** English device voices, Nigerian first, then British and American; female voices first within each. */
export function deviceVoices(): VoiceOption[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const rank = (l: string) => (/-NG/i.test(l) ? 0 : /-GB/i.test(l) ? 1 : /-US/i.test(l) ? 2 : 3);
  const seen = new Set<string>();
  return window.speechSynthesis
    .getVoices()
    .filter((v) => /^en\b/i.test(v.lang))
    .map((v) => {
      const gender: VoiceOption["gender"] = FEMALE.test(v.name) ? "female" : MALE.test(v.name) ? "male" : "unknown";
      // Strip vendor prefixes so "Microsoft Zira - English (United States)" reads as "Zira".
      const label = v.name.replace(/^(Microsoft|Google|Apple)\s+/i, "").replace(/\s*[-–(].*$/, "").replace(/\s+Online$/i, "").trim() || v.name;
      return { v, gender, label, r: rank(v.lang) };
    })
    .filter((x) => (seen.has(x.v.voiceURI) ? false : (seen.add(x.v.voiceURI), true)))
    .sort((a, b) => a.r - b.r || (a.gender === "female" ? 0 : 1) - (b.gender === "female" ? 0 : 1) || a.label.localeCompare(b.label))
    .map(({ v, gender, label }) => ({ id: DEVICE_PREFIX + v.voiceURI, label, detail: regionName(v.lang), gender, kind: "device" as const }));
}

/** The best default: a female voice, preferring Nigerian English. */
export function defaultVoice(list: VoiceOption[]): string {
  return (list.find((v) => v.gender === "female") ?? list[0])?.id ?? "";
}

function readStore(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function writeStore(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

/**
 * The voices this reader can use right now and their saved choice.
 * Tabbat's own voices when the voice service is up; otherwise the voices on this device.
 */
export function useVoices() {
  const [server, setServer] = useState<VoiceOption[] | null>(null);
  const [device, setDevice] = useState<VoiceOption[]>([]);
  const [chosen, setChosen] = useState("");
  const [speed, setSpeedState] = useState(1);

  useEffect(() => {
    setChosen(readStore(VOICE_KEY));
    const sp = Number(readStore(SPEED_KEY));
    if (SPEEDS.some((x) => x.value === sp)) setSpeedState(sp);
    fetch("/api/tts/voices")
      .then((r) => r.json())
      .then((v: { available: boolean; voices: { id: string; label: string; accent: "US" | "UK"; gender: "female" | "male" }[] }) =>
        setServer(v.available ? v.voices.map((x) => ({ id: x.id, label: x.label, detail: x.accent === "UK" ? "British" : "American", gender: x.gender, kind: "server" as const })) : []),
      )
      .catch(() => setServer([]));
    if (!("speechSynthesis" in window)) return;
    const load = () => setDevice(deviceVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const ready = server !== null;
  const voices = server && server.length ? server : device;
  // Server default is Heart (female); otherwise the best female device voice.
  const fallbackDefault = server && server.length ? (server.find((v) => v.id === "af_heart") ? "af_heart" : defaultVoice(server)) : defaultVoice(device);
  const voice = voices.some((v) => v.id === chosen) ? chosen : fallbackDefault;

  const choose = useCallback((id: string) => {
    setChosen(id);
    writeStore(VOICE_KEY, id);
  }, []);
  const setSpeed = useCallback((v: number) => {
    setSpeedState(v);
    writeStore(SPEED_KEY, String(v));
  }, []);
  return { ready, voices, voice, choose, speed, setSpeed, current: voices.find((v) => v.id === voice) };
}

/** Pick a device voice: the one asked for, else the best female English voice. */
function deviceVoice(uri?: string): SpeechSynthesisVoice | undefined {
  const all = window.speechSynthesis.getVoices();
  const exact = uri ? all.find((v) => v.voiceURI === uri) : undefined;
  if (exact) return exact;
  const id = defaultVoice(deviceVoices());
  return all.find((v) => DEVICE_PREFIX + v.voiceURI === id);
}

/**
 * Reads text aloud with the chosen voice. Tabbat's own voices play through
 * /api/tts; if that service cannot answer, the best female voice on this
 * device reads instead, without interrupting the reader. While audio plays,
 * `levelRef` follows it so the orb moves with the voice.
 * Returns a function that stops playback.
 */
export function speakText(
  text: string,
  voice: string,
  opts: { onStart: () => void; onEnd: () => void; levelRef: { current: number }; speed?: number },
): () => void {
  const speed = opts.speed ?? 1;
  let stopped = false;
  let stopFn = () => undefined as void;
  const finish = () => {
    if (stopped) return;
    stopped = true;
    opts.levelRef.current = 0;
    opts.onEnd();
  };

  const onDevice = (uri?: string) => {
    if (!("speechSynthesis" in window)) return finish();
    const u = new SpeechSynthesisUtterance(text);
    const v = deviceVoice(uri);
    try {
      if (v) u.voice = v;
    } catch {
      /* some engines reject a voice they listed; the language still picks a sensible one */
    }
    u.lang = v?.lang ?? "en-NG";
    u.rate = speed;
    let raf = 0;
    u.onstart = () => {
      opts.onStart();
      // Device voices expose no audio level, so the orb follows a gentle speech rhythm.
      const pulse = () => {
        opts.levelRef.current = 0.3 + Math.abs(Math.sin(Date.now() / 140)) * 0.35;
        raf = requestAnimationFrame(pulse);
      };
      pulse();
    };
    u.onend = u.onerror = () => {
      cancelAnimationFrame(raf);
      finish();
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    stopFn = () => {
      cancelAnimationFrame(raf);
      window.speechSynthesis.cancel();
      finish();
    };
  };

  if (!voice || voice.startsWith(DEVICE_PREFIX)) {
    onDevice(voice ? voice.slice(DEVICE_PREFIX.length) : undefined);
    return () => stopFn();
  }

  const ctrl = new AbortController();
  stopFn = () => {
    ctrl.abort();
    finish();
  };
  fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, voice, speed }), signal: ctrl.signal })
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      an.connect(ctx.destination);
      const buf = new Float32Array(an.fftSize);
      let raf = 0;
      const tick = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const target = Math.min(1, Math.sqrt(sum / buf.length) * 6);
        opts.levelRef.current += (target - opts.levelRef.current) * (target > opts.levelRef.current ? 0.5 : 0.12);
        raf = requestAnimationFrame(tick);
      };
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        cancelAnimationFrame(raf);
        URL.revokeObjectURL(url);
        void ctx.close();
      };
      audio.onplay = () => {
        opts.onStart();
        tick();
      };
      audio.onended = audio.onerror = () => {
        cleanup();
        finish();
      };
      stopFn = () => {
        audio.pause();
        cleanup();
        finish();
      };
      if (stopped) return cleanup();
      await audio.play();
    })
    .catch(() => {
      if (!stopped && !ctrl.signal.aborted) onDevice();
    });
  return () => stopFn();
}

/**
 * The voice that should read an answer written in `lang`, or "" when none can.
 * English and Pidgin use the reader's chosen voice. Hausa, Yorùbá and Igbo need a
 * device voice for that language: an English voice would mispronounce them.
 */
export function voiceForLang(lang: Lang, chosen: string): string {
  if (lang === "en" || lang === "pcm") return chosen;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return "";
  const v = window.speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang));
  return v ? DEVICE_PREFIX + v.voiceURI : "";
}
