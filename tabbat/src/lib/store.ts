/**
 * Persistence. A small JSON store with atomic writes keeps the prototype
 * dependency-free ("README runs from scratch on a clean machine"). The
 * interface is narrow so it can be swapped for PostgreSQL in production.
 *
 * Private keys are kept in a separate file from public state so the public
 * registry can be exported or mirrored without ever touching key material.
 * That file is encrypted with AES-256-GCM when TABBAT_KEY_ENCRYPTION_KEY is
 * set, and must be in production (see key-encryption.ts).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { AuditEvent, FactCheck, QueueItem, RegistryEntry, XPost } from "./types";
import type { KeyPair } from "./crypto";
import { DataError } from "./message";
import { encryptionKey, isSealed, KEY_ENV, KeyEncryptionError, requireKeyInProduction, seal, unseal } from "./key-encryption";

export interface PublicState {
  version: 1;
  createdAt: string;
  registry: RegistryEntry[];
  factChecks: FactCheck[];
  queue: QueueItem[];
  xPosts: XPost[];
  audit: AuditEvent[];
  /** Aggregated counters only: "outcome|channel|lang" → count. No per-user records. */
  metrics: Record<string, number>;
  /** Set once synthetic demo traffic has been run through the pipeline (see demo-traffic.ts). */
  demoTrafficAt?: string;
}

export interface KeyStore {
  operator: KeyPair;
  issuers: Record<string, KeyPair[]>;
  sessionSecret: string;
}

export interface Db {
  state: PublicState;
  keys: KeyStore;
  save(): void;
}

function dataDir(): string {
  return process.env.TABBAT_DATA_DIR ?? path.join(process.cwd(), "data");
}

function atomicWrite(file: string, data: string): void {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, data, { encoding: "utf8", mode: 0o600 });
  renameSync(tmp, file);
}

// ---------------------------------------------------------------------------
// Limits on what is kept, so nobody can fill the disk by sending messages.

export const MAX_QUEUE = 2000;
export const MAX_POSTS = 1000;
export const MAX_AUDIT = 5000;
export const MAX_BOT_AUDIT = 500;

/** Days an unverified message is kept after it was last seen. A bad setting means 30, never "delete everything". */
export function retentionDays(): number {
  const n = Number(process.env.TABBAT_RETENTION_DAYS || 30);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/** Deletes messages past retention and trims lists that are full. Returns true if anything went. */
export function tidy(state: PublicState, now = Date.now()): boolean {
  const note = (action: string, n: number) => n > 0 && state.audit.push({ at: new Date(now).toISOString(), actor: "system", action, detail: `${n} items` });
  let changed = false;
  const cutoff = now - retentionDays() * 86_400_000;
  const kept = state.queue.filter((q) => !(Date.parse(q.lastSeenAt) < cutoff));
  if (kept.length !== state.queue.length) {
    note("retention.purge", state.queue.length - kept.length);
    state.queue = kept;
    changed = true;
  }
  if (state.queue.length > MAX_QUEUE) {
    // Handled items go first, then the least harmful and oldest. The newest is never dropped.
    const newest = state.queue[state.queue.length - 1];
    const worth = (q: QueueItem) => (q === newest ? 1e9 : (q.status === "open" ? 1000 : 0) + q.score * 100 + Math.min(99, q.copies));
    const drop = new Set([...state.queue].sort((a, b) => worth(a) - worth(b) || a.lastSeenAt.localeCompare(b.lastSeenAt)).slice(0, state.queue.length - MAX_QUEUE));
    state.queue = state.queue.filter((q) => !drop.has(q));
    console.warn(`[tabbat] review queue is full: ${drop.size} items dropped`);
    changed = true;
  }
  if (state.xPosts.length > MAX_POSTS) {
    // Keep the built-in sample posts (ids x_1, x_2, ...) and the newest of the rest.
    const extra = state.xPosts.filter((p) => !/^x_\d{1,3}$/.test(p.id));
    const drop = new Set(extra.slice(0, state.xPosts.length - MAX_POSTS));
    state.xPosts = state.xPosts.filter((p) => !drop.has(p));
    changed = true;
  }
  // Anyone can make the bot post, so its entries get a small share: they must never push out staff actions.
  const bot = state.audit.filter((a) => a.actor === "bot");
  if (bot.length > MAX_BOT_AUDIT) {
    const drop = new Set(bot.slice(0, bot.length - MAX_BOT_AUDIT));
    state.audit = state.audit.filter((a) => !drop.has(a));
  }
  if (state.audit.length > MAX_AUDIT) state.audit.splice(0, state.audit.length - MAX_AUDIT);
  return changed;
}

type Holder = { db?: Db; dir?: string; timer?: NodeJS.Timeout };
const g = globalThis as unknown as { __tabbatDb?: Holder };
g.__tabbatDb ??= {};

const RESTORE = "Tabbat has stopped so that nothing is overwritten. Restore the data folder from a backup.";

let told = "";

function stop(problem: string): never {
  const e = new DataError(`${problem} ${RESTORE}`);
  if (told !== e.message) console.error(`[tabbat] ${e.message}`);
  told = e.message;
  throw e;
}

function readJson<T>(file: string): T {
  let v: unknown;
  try {
    v = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    stop(`The data file ${path.basename(file)} is damaged or cannot be read.`);
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) stop(`The data file ${path.basename(file)} is damaged.`);
  return v as T;
}

function readState(file: string): PublicState {
  const s = readJson<PublicState>(file);
  if (!Array.isArray(s.registry) || !s.registry.length || !s.registry.every((e) => e && typeof e === "object" && e.body && typeof e.body === "object")) stop("The data file state.json is damaged: its registry is missing or incomplete.");
  for (const k of ["factChecks", "queue", "xPosts", "audit"] as const) if (!Array.isArray(s[k] ?? [])) stop(`The data file state.json is damaged: ${k} is not a list.`);
  s.factChecks ??= [];
  s.queue ??= [];
  s.xPosts ??= [];
  s.audit ??= [];
  s.metrics ??= {};
  return s;
}

/** Stops with a message for the operator, about settings rather than damaged files. */
function refuse(message: string): never {
  if (told !== message) console.error(`[tabbat] ${message}`);
  told = message;
  throw new DataError(message);
}

/** The encryption key, or a clear stop when it is missing in production or badly formed. */
function keyOrStop(): Buffer | null {
  try {
    requireKeyInProduction();
    return encryptionKey();
  } catch (e) {
    if (e instanceof KeyEncryptionError) refuse(e.message);
    throw e;
  }
}

function readKeys(file: string, key: Buffer | null): { keys: KeyStore; plain: boolean } {
  const raw = readJson<KeyStore | Record<string, unknown>>(file);
  let k = raw as KeyStore;
  const plain = !isSealed(raw);
  if (!plain) {
    if (!key) refuse(`The data file keys.json is encrypted. Set ${KEY_ENV} to the key it was encrypted with.`);
    let text: string;
    try {
      text = unseal(raw, key);
    } catch (e) {
      refuse((e as Error).message);
    }
    try {
      k = JSON.parse(text);
    } catch {
      stop("The data file keys.json is damaged.");
    }
  }
  if (!k || typeof k !== "object" || !k.operator?.privateKeyPem || !k.issuers || typeof k.issuers !== "object" || !k.sessionSecret) stop("The data file keys.json is damaged: some keys are missing.");
  return { keys: k, plain };
}

let warnedPlain = false;

/** Loads (or creates empty) state. Seeding is done by the caller. */
export function loadDb(createKeys: () => KeyPair): Db {
  const dir = dataDir();
  const holder = g.__tabbatDb!;
  if (holder.db && holder.dir === dir) return holder.db;

  const encKey = keyOrStop();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stateFile = path.join(dir, "state.json");
  const keysFile = path.join(dir, "keys.json");

  const hasState = existsSync(stateFile);
  if (hasState !== existsSync(keysFile)) stop(`The data file ${hasState ? "keys.json" : "state.json"} is missing, but ${hasState ? "state.json" : "keys.json"} is there.`);
  const state: PublicState = hasState
    ? readState(stateFile)
    : { version: 1, createdAt: new Date().toISOString(), registry: [], factChecks: [], queue: [], xPosts: [], audit: [], metrics: {} };

  const loaded = hasState ? readKeys(keysFile, encKey) : null;
  const keys: KeyStore = loaded?.keys ?? { operator: createKeys(), issuers: {}, sessionSecret: process.env.TABBAT_SESSION_SECRET || randomBytes(32).toString("base64url") };
  if (!encKey && !warnedPlain) {
    warnedPlain = true;
    console.warn(`[tabbat] keys.json is not encrypted. Set ${KEY_ENV} to encrypt it (required in production).`);
  }

  // Keys change rarely. They are written before the state that refers to them, and only when changed.
  const writeKeys = (k: string) => atomicWrite(keysFile, encKey ? JSON.stringify(seal(k, encKey)) : k);
  let savedKeys = "";
  if (loaded?.plain && encKey) {
    // Migration: a plain-text file from before is encrypted at once, before anything else is written.
    savedKeys = JSON.stringify(keys, null, 1);
    writeKeys(savedKeys);
    console.warn("[tabbat] keys.json was plain text; it is now encrypted.");
  }
  const db: Db = {
    state,
    keys,
    save() {
      tidy(state);
      const k = JSON.stringify(keys, null, 1);
      if (k !== savedKeys) {
        writeKeys(k);
        savedKeys = k;
      }
      atomicWrite(stateFile, JSON.stringify(state, null, 1));
    },
  };
  holder.db = db;
  holder.dir = dir;
  if (state.registry.length && tidy(state)) db.save();
  // Deletes on time even when no one opens the app.
  clearInterval(holder.timer);
  holder.timer = setInterval(() => {
    try {
      if (tidy(state)) db.save();
    } catch {
      /* try again next hour */
    }
  }, 3600_000);
  holder.timer.unref();
  return db;
}

/** Test helper: forget the cached db so a new TABBAT_DATA_DIR is picked up. */
export function resetDbCache(): void {
  clearInterval(g.__tabbatDb?.timer);
  g.__tabbatDb = {};
}
