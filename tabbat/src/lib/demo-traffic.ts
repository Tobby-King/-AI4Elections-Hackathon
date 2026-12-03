/**
 * Synthetic demo traffic. A fresh install has a signed registry and a
 * fact-check archive but nobody has checked anything yet, so every dashboard
 * and AI answer would read "no data". This runs a fixed, labelled set of
 * synthetic messages through the real pipeline (verify) once, so the counts,
 * the review queue, triage scores and trend alerts all come from Tabbat's
 * own logic rather than from numbers typed in by hand.
 *
 * Runs only when nothing has been checked yet. Set TABBAT_DEMO_TRAFFIC=off to
 * disable (e.g. for a real deployment). `npm run reset` re-creates it.
 */
import { SEED_FACTCHECKS, SEED_MESSAGES } from "./seed-data";
import * as T from "./tabbat";
import type { Channel, Lang } from "./types";

type Job = { text: string; lang?: Lang; channel: Channel };

/** Small deterministic PRNG so every install gets the same demo picture. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CHANNEL_WEIGHTS: [Channel, number][] = [["whatsapp", 42], ["web", 20], ["telegram", 11], ["x", 11], ["sms", 11], ["ussd", 5]];

function pickChannel(r: () => number, allowed?: Channel[]): Channel {
  const pool = allowed ? CHANNEL_WEIGHTS.filter(([c]) => allowed.includes(c)) : CHANNEL_WEIGHTS;
  const total = pool.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [c, w] of pool) if ((x -= w) <= 0) return c;
  return pool[0][0];
}

/** Forwarding artefacts people really add, so normalisation is exercised too. */
const WRAP = [(s: string) => s, (s: string) => `Forwarded many times\n${s}`, (s: string) => `*${s}*`, (s: string) => `${s} 🙏🙏 pls share`, (s: string) => `URGENT!! ${s}`];

/** Brand-new rumours (no fact-check yet): these become tickets for human review. */
const NEW_RUMOURS: { text: string; lang: Lang; copies: number }[] = [
  { text: "INEC says voters in Kano must bring two passport photographs to the polling unit or they will be turned back", lang: "en", copies: 9 },
  { text: "Polling units in Rivers will only accept voters whose PVC was collected after June, others should stay home", lang: "en", copies: 7 },
  { text: "Dem don cancel election for Lagos Island, INEC go announce new date later, make una no waste time go vote", lang: "pcm", copies: 6 },
  { text: "Hukumar zabe ta ce za a rufe rumfunan zabe a Kaduna da karfe goma na safe saboda tsaro", lang: "ha", copies: 5 },
  { text: "Soldiers will be at every polling unit in Oyo to collect phones from voters before they enter", lang: "en", copies: 4 },
  { text: "Anyone wearing party colours in Enugu will have their vote cancelled by the BVAS machine", lang: "en", copies: 3 },
  { text: "Election officials in Benue are paying voters to leave their PVC with them overnight", lang: "en", copies: 2 },
  { text: "New rule: you must vote in the ward where you were born, not where you registered", lang: "en", copies: 1 },
];

/** Tampered copies of genuine notices (a date or time changed). */
function tamper(text: string): string[] {
  const out: string[] = [];
  if (/20 February 2027/.test(text)) out.push(text.replace("20 February 2027", "27 February 2027"), text.replace("Saturday, 20 February 2027", "Sunday, 21 February 2027"));
  if (/2:30pm/.test(text)) out.push(text.replace(/2:30pm/g, "12:00pm"));
  if (/8:30am/.test(text)) out.push(text.replace("8:30am", "10:00am"));
  return out;
}

function jobs(): Job[] {
  const r = rng(2027);
  const list: Job[] = [];
  const idx = T.index();
  const signed = [...idx.messages.values()];
  const statusOf = (key: string) => {
    const seed = SEED_MESSAGES.find((m) => m.key === key);
    return signed.find((m) => seed && m.text === seed.text);
  };

  for (const seed of SEED_MESSAGES) {
    const m = statusOf(seed.key);
    if (!m) continue;
    // Genuine notices are the most-forwarded thing; old or withdrawn ones keep circulating too.
    const current = !seed.revoke && Date.parse(seed.validUntil) > Date.now() && !SEED_MESSAGES.some((x) => x.supersedesKey === seed.key);
    const n = current ? 14 + Math.floor(r() * 10) : 6 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const channel = pickChannel(r);
      // Basic phones send the short check code rather than the whole notice.
      const text = channel === "ussd" || (channel === "sms" && r() < 0.6) ? m.checkCode : WRAP[Math.floor(r() * WRAP.length)](seed.text);
      list.push({ text, lang: seed.lang, channel });
    }
    for (const t of tamper(seed.text)) {
      const copies = 4 + Math.floor(r() * 6);
      for (let i = 0; i < copies; i++) list.push({ text: WRAP[Math.floor(r() * WRAP.length)](t), lang: seed.lang, channel: pickChannel(r, ["whatsapp", "telegram", "web", "x"]) });
    }
  }

  // Known rumours, in the languages people actually forwarded them in.
  for (const fc of SEED_FACTCHECKS) {
    for (const v of fc.variants) {
      const copies = 2 + Math.floor(r() * 5);
      for (let i = 0; i < copies; i++) list.push({ text: WRAP[Math.floor(r() * WRAP.length)](v.text), lang: v.lang, channel: pickChannel(r) });
    }
  }

  for (const rum of NEW_RUMOURS) for (let i = 0; i < rum.copies; i++) list.push({ text: rum.text, lang: rum.lang, channel: pickChannel(r, ["whatsapp", "telegram", "x", "web", "sms"]) });

  // Shuffle so channels and outcomes interleave like real traffic.
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

let running: Promise<void> | null = null;

export function demoTrafficEnabled(): boolean {
  return (process.env.TABBAT_DEMO_TRAFFIC ?? "on").toLowerCase() !== "off";
}

/** True when the counts include the synthetic demo traffic. */
export function hasDemoTraffic(): boolean {
  return Boolean(T.db().state.demoTrafficAt);
}

/** Generates the demo traffic once, on a fresh install. Safe to call on every request. */
export function ensureDemoTraffic(): Promise<void> {
  if (!demoTrafficEnabled()) return Promise.resolve();
  const d = T.db();
  if (d.state.demoTrafficAt || Object.keys(d.state.metrics).length > 0 || d.state.queue.length > 0) return Promise.resolve();
  running ??= (async () => {
    try {
      for (const j of jobs()) await T.verify(j.text, { channel: j.channel, lang: j.lang });
      const db = T.db();
      db.state.demoTrafficAt = new Date().toISOString();
      T.logAudit("system", "demo-traffic", undefined, "Synthetic demo traffic run through the pipeline");
      db.save();
    } catch (e) {
      console.error("[tabbat] demo traffic failed", e);
    } finally {
      running = null;
    }
  })();
  return running;
}
