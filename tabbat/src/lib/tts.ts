/**
 * Read-aloud with Kokoro (open-weight, Apache 2.0), self-hosted as the `tts`
 * service (Kokoro-FastAPI). The browser never talks to Kokoro directly: it
 * calls /api/tts, which forwards here. If Kokoro is not configured or not
 * reachable, the client falls back to the browser's own voice.
 *
 *   TABBAT_TTS_URL      e.g. http://tts:8880/v1
 *   TABBAT_TTS_API_KEY  shared secret (Kokoro-FastAPI API_KEYS)
 */

import { demoOwnAi, publicDemo } from "./llm";

export interface Voice {
  id: string;
  label: string;
  accent: "US" | "UK";
  gender: "female" | "male";
}

function cfg() {
  const url = publicDemo() && !demoOwnAi() ? undefined : process.env.TABBAT_TTS_URL?.replace(/\/$/, "");
  return { url, key: process.env.TABBAT_TTS_API_KEY };
}

function headers(): Record<string, string> {
  const k = cfg().key;
  return { "content-type": "application/json", ...(k ? { authorization: `Bearer ${k}` } : {}) };
}

// Kokoro's English voices: a=American, b=British; f=female, m=male. Experimental
// and legacy voices (v0*, *_inno, *_santa) are left out.
function describe(id: string): Voice | null {
  const m = id.match(/^([ab])([fm])_([a-z]+)$/);
  if (!m || /^v0/.test(m[3]) || ["santa"].includes(m[3])) return null;
  const name = m[3].charAt(0).toUpperCase() + m[3].slice(1);
  return { id, label: name, accent: m[1] === "a" ? "US" : "UK", gender: m[2] === "f" ? "female" : "male" };
}

let cache: { at: number; voices: Voice[]; ok: boolean } | null = null;

export async function listVoices(): Promise<{ available: boolean; voices: Voice[]; defaultVoice: string }> {
  const { url } = cfg();
  if (!url) return { available: false, voices: [], defaultVoice: "" };
  if (cache && Date.now() - cache.at < 60_000) return { available: cache.ok, voices: cache.voices, defaultVoice: pickDefault(cache.voices) };
  try {
    const res = await fetch(`${url}/audio/voices`, { headers: headers(), signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { voices?: (string | { id: string })[] };
    const voices = (body.voices ?? []).map((v) => describe(typeof v === "string" ? v : v.id)).filter((v): v is Voice => v !== null);
    voices.sort((a, b) => a.accent.localeCompare(b.accent) || a.gender.localeCompare(b.gender) || a.label.localeCompare(b.label));
    cache = { at: Date.now(), voices, ok: voices.length > 0 };
  } catch {
    cache = { at: Date.now(), voices: [], ok: false };
  }
  return { available: cache.ok, voices: cache.voices, defaultVoice: pickDefault(cache.voices) };
}

function pickDefault(voices: Voice[]): string {
  return (voices.find((v) => v.id === "af_heart") ?? voices[0])?.id ?? "";
}

/** Returns Kokoro's audio response (streamed through), or null if unavailable. */
export async function synthesize(text: string, voice: string, speed = 1): Promise<Response | null> {
  const { url } = cfg();
  if (!url) return null;
  const { voices } = await listVoices();
  if (!voices.some((v) => v.id === voice)) return null;
  try {
    const res = await fetch(`${url}/audio/speech`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ model: "kokoro", input: text.slice(0, 1500), voice, response_format: "mp3", speed: Math.min(1.4, Math.max(0.7, Number.isFinite(speed) ? speed : 1)) }),
      signal: AbortSignal.timeout(30_000),
    });
    return res.ok && res.body ? res : null;
  } catch {
    return null;
  }
}
