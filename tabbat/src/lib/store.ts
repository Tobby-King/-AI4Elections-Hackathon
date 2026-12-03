/**
 * Persistence. A small JSON store with atomic writes keeps the prototype
 * dependency-free ("README runs from scratch on a clean machine"). The
 * interface is narrow so it can be swapped for PostgreSQL in production.
 *
 * Private keys are kept in a separate file from public state so the public
 * registry can be exported or mirrored without ever touching key material.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { AuditEvent, FactCheck, QueueItem, RegistryEntry, XPost } from "./types";
import type { KeyPair } from "./crypto";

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

function atomicWrite(file: string, data: string, mode?: number): void {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, data, { encoding: "utf8", mode });
  renameSync(tmp, file);
}

type Holder = { db?: Db; dir?: string };
const g = globalThis as unknown as { __tabbatDb?: Holder };
g.__tabbatDb ??= {};

/** Loads (or creates empty) state. Seeding is done by the caller. */
export function loadDb(createKeys: () => KeyPair): Db {
  const dir = dataDir();
  const holder = g.__tabbatDb!;
  if (holder.db && holder.dir === dir) return holder.db;

  mkdirSync(dir, { recursive: true });
  const stateFile = path.join(dir, "state.json");
  const keysFile = path.join(dir, "keys.json");

  const state: PublicState = existsSync(stateFile)
    ? (JSON.parse(readFileSync(stateFile, "utf8")) as PublicState)
    : { version: 1, createdAt: new Date().toISOString(), registry: [], factChecks: [], queue: [], xPosts: [], audit: [], metrics: {} };

  const keys: KeyStore = existsSync(keysFile)
    ? (JSON.parse(readFileSync(keysFile, "utf8")) as KeyStore)
    : { operator: createKeys(), issuers: {}, sessionSecret: process.env.TABBAT_SESSION_SECRET || randomBytes(32).toString("base64url") };

  const db: Db = {
    state,
    keys,
    save() {
      atomicWrite(stateFile, JSON.stringify(state, null, 1));
      atomicWrite(keysFile, JSON.stringify(keys, null, 1), 0o600);
    },
  };
  holder.db = db;
  holder.dir = dir;
  return db;
}

/** Test helper: forget the cached db so a new TABBAT_DATA_DIR is picked up. */
export function resetDbCache(): void {
  g.__tabbatDb = {};
}
