/**
 * Persistence. Two SQLite files in the data folder, using Node's built-in
 * node:sqlite (Node 22.13 or newer), so there is nothing extra to install:
 *
 * - state.db: public state (registry, fact-checks, review queue, posts, log, totals).
 * - keys.db: private keys and the session secret, kept apart so the public
 *   state can be copied or shared without ever touching key material.
 *   With TABBAT_KEY_ENCRYPTION_KEY set (required in production), keys.db holds
 *   them only as one AES-256-GCM sealed box (see key-encryption.ts).
 *
 * Both run in WAL mode. A save writes only what changed (see doc-file.ts).
 * Older copies kept everything in state.json and keys.json. Those are moved
 * into SQLite once, on the first start, and the JSON files are kept in a
 * backup folder. The interface is narrow so it can be swapped for PostgreSQL
 * later (docs/growth-cost-pilot.md).
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { AuditEvent, FactCheck, QueueItem, RegistryEntry, XPost } from "./types";
import type { KeyPair } from "./crypto";
import type { StaffUser } from "./accounts";
import { DataError } from "./message";
import { DamagedFileError, DocFile } from "./doc-file";
import { encryptionKey, isSealed, KEY_ENV, KeyEncryptionError, requireKeyInProduction, seal, unseal, type SealedFile } from "./key-encryption";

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
  /** Registry changes waiting for a second person (two-person rule). See tabbat.ts proposeIssuerAction. */
  pendingIssuer?: import("./tabbat").PendingIssuerAction[];
  /** Set once synthetic demo traffic has been run through the pipeline (see demo-traffic.ts). */
  demoTrafficAt?: string;
}

export interface KeyStore {
  operator: KeyPair;
  issuers: Record<string, KeyPair[]>;
  sessionSecret: string;
  /** Staff accounts with their password hashes (see accounts.ts). Kept here, never in the public state. */
  users?: StaffUser[];
}

export interface Db {
  state: PublicState;
  keys: KeyStore;
  save(): void;
}

/** File names in the data folder. */
export const FILES = { state: "state.db", keys: "keys.db", oldState: "state.json", oldKeys: "keys.json" } as const;

function dataDir(): string {
  return process.env.TABBAT_DATA_DIR ?? path.join(process.cwd(), "data");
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

type Files = { state: DocFile; keys: DocFile };
type Holder = { db?: Db; dir?: string; timer?: NodeJS.Timeout; files?: Files };
const g = globalThis as unknown as { __tabbatDb?: Holder };
g.__tabbatDb ??= {};

const RESTORE = "Tabbat has stopped so that nothing is overwritten. Restore the data folder from a backup.";

let told = "";
let warnedPlain = false;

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

function checkState(v: unknown, name: string): PublicState {
  const s = v as PublicState;
  if (!s || typeof s !== "object" || Array.isArray(s)) stop(`The data file ${name} is damaged.`);
  if (!Array.isArray(s.registry) || !s.registry.length || !s.registry.every((e) => e && typeof e === "object" && e.body && typeof e.body === "object")) stop(`The data file ${name} is damaged: its registry is missing or incomplete.`);
  for (const k of ["factChecks", "queue", "xPosts", "audit"] as const) if (!Array.isArray(s[k] ?? [])) stop(`The data file ${name} is damaged: ${k} is not a list.`);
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

type KeysDoc = Record<string, unknown>;

/**
 * What is written to keys.db (or read from keys.json). With a key, the whole
 * key store is one sealed box; a new box (new random IV) is made only when the
 * keys changed, so an unchanged save writes nothing.
 */
function keysCodec(encKey: Buffer | null) {
  let lastPlain = "";
  let lastDoc: KeysDoc | undefined;
  return {
    encode(keys: KeyStore): KeysDoc {
      if (!encKey) return keys as unknown as KeysDoc;
      const plain = JSON.stringify(keys);
      if (plain !== lastPlain || !lastDoc) {
        lastDoc = { sealed: seal(plain, encKey) };
        lastPlain = plain;
      }
      return lastDoc;
    },
    /** Reads a stored doc. `plain` is true when it was not encrypted. */
    decode(doc: KeysDoc, name: string): { keys: KeyStore; plain: boolean } {
      const box = isSealed(doc) ? doc : (doc as { sealed?: unknown }).sealed;
      if (!isSealed(box)) return { keys: checkKeys(doc, name), plain: true };
      if (!encKey) refuse(`The data file ${name} is encrypted. Set ${KEY_ENV} to the key it was encrypted with.`);
      let text = "";
      try {
        text = unseal(box, encKey);
      } catch (e) {
        refuse(`${name}: ${(e as Error).message}`);
      }
      let keys: unknown;
      try {
        keys = JSON.parse(text);
      } catch {
        stop(`The data file ${name} is damaged.`);
      }
      const k = checkKeys(keys, name);
      // Remember the box, so saving the same keys again writes nothing.
      lastPlain = JSON.stringify(k);
      lastDoc = { sealed: box };
      return { keys: k, plain: false };
    },
  };
}

function checkKeys(v: unknown, name: string): KeyStore {
  const k = v as KeyStore;
  if (!k?.operator?.privateKeyPem || !k.issuers || typeof k.issuers !== "object" || !k.sessionSecret) stop(`The data file ${name} is damaged: some keys are missing.`);
  return k;
}

function openFile(dir: string, name: string): DocFile {
  try {
    return DocFile.open(path.join(dir, name));
  } catch (e) {
    if (e instanceof DamagedFileError) stop(`The data file ${name} is damaged or cannot be read.`);
    throw e;
  }
}

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

/** Moves files into a new backup folder in the data folder. Never deletes them. */
function keep(dir: string, why: string, names: string[]): string {
  const to = path.join(dir, `${why}-${stamp()}`);
  mkdirSync(to, { mode: 0o700 });
  for (const n of names) renameSync(path.join(dir, n), path.join(to, n));
  return to;
}

// ---------------------------------------------------------------------------
// One-time move from state.json and keys.json.

/**
 * Copies state.json and keys.json into state.db and keys.db, once.
 *
 * - Runs only when neither .db file is there. Damaged JSON stops the app and nothing is written.
 * - Each .db file is written under a temporary name and renamed when complete.
 * - The JSON files are then moved, unchanged, into a "json-backup-<time>" folder.
 * - If the app stopped half-way, the next start finishes the job. JSON files that
 *   do not match what was copied are left where they are, and a warning is shown.
 */
function migrateFromJson(dir: string, codec: ReturnType<typeof keysCodec>, encKey: Buffer | null): void {
  const p = (n: string) => path.join(dir, n);
  const has = (n: string) => existsSync(p(n));
  const json = [FILES.oldState, FILES.oldKeys].filter(has);

  // Stopped after keys.db was renamed but before state.db: keys.db came from keys.json, which is still here.
  if (has(FILES.keys) && !has(FILES.state) && has(FILES.oldState) && has(FILES.oldKeys)) {
    const k = openFile(dir, FILES.keys);
    const from = k.getMeta("migratedFromSha256");
    k.close();
    if (from === sha256(p(FILES.oldKeys))) {
      const to = keep(dir, "unfinished-move", [FILES.keys]);
      console.warn(`[tabbat] an earlier move from JSON did not finish; its keys.db is kept in ${to}. Starting the move again.`);
    }
  }

  if (has(FILES.state) || has(FILES.keys)) {
    // Already moved. Finish an interrupted move; otherwise leave any JSON alone.
    if (!json.length) return;
    const meta = new Map<string, string | undefined>();
    for (const [db, old] of [[FILES.state, FILES.oldState], [FILES.keys, FILES.oldKeys]] as const) {
      if (!has(db) || !has(old)) continue;
      const f = openFile(dir, db);
      meta.set(old, f.getMeta("migratedFromSha256"));
      f.close();
    }
    const done = json.filter((n) => meta.get(n) !== undefined && meta.get(n) === sha256(p(n)));
    if (done.length) {
      const to = keep(dir, "json-backup", done);
      console.info(`[tabbat] finished an earlier move from JSON: ${done.join(", ")} kept in ${to}`);
    }
    const other = json.filter((n) => !done.includes(n));
    if (other.length) console.warn(`[tabbat] ${other.join(" and ")} found next to the SQLite files. Not used and not changed.`);
    return;
  }

  if (!json.length) return;
  if (json.length === 1) {
    const there = json[0];
    stop(`The data file ${there === FILES.oldState ? FILES.oldKeys : FILES.oldState} is missing, but ${there} is there.`);
  }
  const state = checkState(readJson(p(FILES.oldState)), FILES.oldState);
  const { keys, plain } = codec.decode(readJson(p(FILES.oldKeys)), FILES.oldKeys);
  const at = new Date().toISOString();
  // Keys first, as with every save: state may refer to them.
  DocFile.create(p(FILES.keys), codec.encode(keys), { migratedFromSha256: sha256(p(FILES.oldKeys)), migratedAt: at });
  DocFile.create(p(FILES.state), state as unknown as Record<string, unknown>, { migratedFromSha256: sha256(p(FILES.oldState)), migratedAt: at });
  const to = keep(dir, "json-backup", [FILES.oldState, FILES.oldKeys]);
  console.info(`[tabbat] moved the data into SQLite. The old JSON files are kept, unchanged, in ${to}`);
  if (plain && encKey) console.warn(`[tabbat] ${path.join(to, FILES.oldKeys)} still holds the private keys in plain text. Delete it once the move is checked.`);
}

// ---------------------------------------------------------------------------

/** Loads (or creates empty) state. Seeding is done by the caller. */
export function loadDb(createKeys: () => KeyPair): Db {
  const dir = dataDir();
  const holder = g.__tabbatDb!;
  if (holder.db && holder.dir === dir) return holder.db;
  closeFiles(holder);

  const encKey = keyOrStop();
  const codec = keysCodec(encKey);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  migrateFromJson(dir, codec, encKey);

  const hasState = existsSync(path.join(dir, FILES.state));
  if (hasState !== existsSync(path.join(dir, FILES.keys))) stop(`The data file ${hasState ? FILES.keys : FILES.state} is missing, but ${hasState ? FILES.state : FILES.keys} is there.`);

  let files: Files | undefined;
  let state: PublicState;
  let keys: KeyStore;
  if (hasState) {
    const k = openFile(dir, FILES.keys);
    try {
      const loaded = codec.decode(k.load(), FILES.keys);
      keys = loaded.keys;
      if (loaded.plain && encKey) {
        // Migration: plain keys are encrypted at once, before anything else is written.
        // secure_delete overwrites the old rows; the checkpoint clears them from the side file.
        k.save(codec.encode(keys));
        k.checkpoint();
        console.warn(`[tabbat] ${FILES.keys} was plain text; it is now encrypted.`);
      }
      const s = openFile(dir, FILES.state);
      try {
        state = checkState(s.load(), FILES.state);
      } catch (e) {
        s.close();
        throw e;
      }
      files = { state: s, keys: k };
    } catch (e) {
      k.close();
      if (e instanceof SyntaxError) stop(`The data file ${keys! ? FILES.state : FILES.keys} is damaged or cannot be read.`);
      throw e;
    }
  } else {
    state = { version: 1, createdAt: new Date().toISOString(), registry: [], factChecks: [], queue: [], xPosts: [], audit: [], metrics: {} };
    keys = { operator: createKeys(), issuers: {}, sessionSecret: process.env.TABBAT_SESSION_SECRET || randomBytes(32).toString("base64url") };
  }
  if (!encKey && !warnedPlain) {
    warnedPlain = true;
    console.warn(`[tabbat] ${FILES.keys} is not encrypted. Set ${KEY_ENV} to encrypt it (required in production).`);
  }

  const db: Db = {
    state,
    keys,
    save() {
      tidy(state);
      if (!holder.files || holder.db !== db) {
        if (holder.db !== db) throw new Error("This copy of the data was closed. Load it again.");
        // The first save makes the files. Nothing is written before there is something to keep.
        DocFile.create(path.join(dir, FILES.keys), codec.encode(keys));
        DocFile.create(path.join(dir, FILES.state), state as unknown as Record<string, unknown>);
        const k = openFile(dir, FILES.keys);
        k.load();
        const s = openFile(dir, FILES.state);
        s.load();
        // The objects just written were read back as copies; the next save compares with those.
        holder.files = { state: s, keys: k };
        return;
      }
      // Keys change rarely. They are written before the state that refers to them, and only when changed.
      holder.files.keys.save(codec.encode(keys));
      holder.files.state.save(state as unknown as Record<string, unknown>);
    },
  };
  holder.db = db;
  holder.dir = dir;
  holder.files = files;
  if (state.registry.length && tidy(state)) db.save();
  // Deletes on time even when no one opens the app.
  clearInterval(holder.timer);
  holder.timer = setInterval(() => {
    try {
      if (tidy(state)) db.save();
      // Removed messages are also cleared from the write-ahead log's side file.
      holder.files?.state.checkpoint();
    } catch {
      /* try again next hour */
    }
  }, 3600_000);
  holder.timer.unref();
  return db;
}

function closeFiles(holder: Holder): void {
  holder.files?.state.close();
  holder.files?.keys.close();
  holder.files = undefined;
}

/** Test helper: close the files and forget the cached db so a new TABBAT_DATA_DIR is picked up. */
export function resetDbCache(): void {
  clearInterval(g.__tabbatDb?.timer);
  if (g.__tabbatDb) closeFiles(g.__tabbatDb);
  g.__tabbatDb = {};
}
