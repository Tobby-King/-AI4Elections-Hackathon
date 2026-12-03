/**
 * Append-only, hash-chained public registry.
 *
 * Every entry carries the hash of the previous entry and an Ed25519 signature
 * by its actor: the registry operator for issuer onboarding and key events,
 * the issuer itself for signing and revoking messages. Any edit to history
 * breaks the chain, and the public verifier page recomputes it in the browser.
 */
import { canonicalJson, sha256Hex, shortCode, signText, verifyText, type KeyPair } from "./crypto";
import { normalize } from "./normalize";
import { NearDuplicateIndex } from "./similarity";
import type { Issuer, Lang, MessageStatus, PublicMessage, RegistryEntry, SignedMessage, EntryType } from "./types";

export const GENESIS_PREV = "0".repeat(64);

export function signingBytes(e: Pick<RegistryEntry, "seq" | "ts" | "type" | "actor" | "keyId" | "body" | "prevHash">): string {
  return canonicalJson({ seq: e.seq, ts: e.ts, type: e.type, actor: e.actor, keyId: e.keyId, body: e.body, prevHash: e.prevHash });
}

export function entryHash(bytes: string, sig: string): string {
  return sha256Hex(`${bytes}.${sig}`);
}

export function makeEntry(
  prev: RegistryEntry | undefined,
  type: EntryType,
  actor: string,
  key: KeyPair,
  body: Record<string, unknown>,
  ts = new Date().toISOString(),
): RegistryEntry {
  const partial = { seq: prev ? prev.seq + 1 : 0, ts, type, actor, keyId: key.keyId, body, prevHash: prev ? prev.hash : GENESIS_PREV };
  const bytes = signingBytes(partial);
  const sig = signText(key.privateKeyPem, bytes);
  return { ...partial, sig, hash: entryHash(bytes, sig) };
}

// ---------------------------------------------------------------------------
// Derived state

export interface RegistryIndex {
  length: number;
  headHash: string;
  operatorKey?: { keyId: string; publicKey: string };
  issuers: Map<string, Issuer>;
  messages: Map<string, SignedMessage>;
  byFingerprint: Map<string, SignedMessage>;
  byCode: Map<string, SignedMessage>;
  near: NearDuplicateIndex<SignedMessage>;
}

/** Replays the chain into the current view. Assumes the chain verified. */
export function buildIndex(entries: RegistryEntry[]): RegistryIndex {
  const idx: RegistryIndex = {
    length: entries.length,
    headHash: entries.length ? entries[entries.length - 1].hash : GENESIS_PREV,
    issuers: new Map(),
    messages: new Map(),
    byFingerprint: new Map(),
    byCode: new Map(),
    near: new NearDuplicateIndex(),
  };
  for (const e of entries) {
    const b = e.body as Record<string, any>;
    switch (e.type) {
      case "registry.genesis":
        idx.operatorKey = { keyId: e.keyId, publicKey: b.publicKey };
        break;
      case "issuer.register":
        idx.issuers.set(b.issuerId, {
          id: b.issuerId,
          name: b.name,
          shortName: b.shortName,
          role: b.role,
          aliases: b.aliases ?? [],
          keys: [{ keyId: b.keyId, publicKey: b.publicKey, status: "active", addedAt: e.ts }],
          registeredAt: e.ts,
        });
        break;
      case "key.rotate": {
        const iss = idx.issuers.get(b.issuerId);
        if (!iss) break;
        for (const k of iss.keys) if (k.keyId === b.oldKeyId) k.status = "rotated";
        iss.keys.push({ keyId: b.newKeyId, publicKey: b.publicKey, status: "active", addedAt: e.ts });
        break;
      }
      case "key.revoke": {
        const iss = idx.issuers.get(b.issuerId);
        for (const k of iss?.keys ?? []) if (k.keyId === b.keyId) k.status = "revoked";
        break;
      }
      case "message.sign": {
        const m: SignedMessage = {
          messageId: b.messageId,
          checkCode: b.checkCode,
          fingerprint: b.fingerprint,
          issuerId: e.actor,
          keyId: e.keyId,
          title: b.title,
          text: b.text,
          lang: b.lang,
          validFrom: b.validFrom,
          validUntil: b.validUntil,
          supersedes: b.supersedes,
          signedAt: e.ts,
          seq: e.seq,
        };
        idx.messages.set(m.messageId, m);
        idx.byFingerprint.set(m.fingerprint, m);
        idx.byCode.set(m.checkCode, m);
        idx.near.add(m, normalize(m.text));
        if (m.supersedes) {
          const old = idx.messages.get(m.supersedes);
          if (old) old.supersededBy = m.messageId;
        }
        break;
      }
      case "message.revoke": {
        const m = idx.messages.get(b.messageId as string);
        if (m) m.revoked = { at: e.ts, reason: b.reason };
        break;
      }
    }
  }
  return idx;
}

export function messageStatus(m: SignedMessage, idx: RegistryIndex, now = new Date()): MessageStatus {
  if (m.revoked) return "revoked";
  // A message signed with a key that was later revoked is treated as revoked: the key may be compromised.
  const key = idx.issuers.get(m.issuerId)?.keys.find((k) => k.keyId === m.keyId);
  if (key?.status === "revoked") return "revoked";
  if (m.supersededBy) return "superseded";
  if (new Date(m.validUntil) < now) return "expired";
  if (new Date(m.validFrom) > now) return "not-yet-valid";
  return "current";
}

/** Follows the supersede chain to the newest version still in force. */
export function currentVersion(m: SignedMessage, idx: RegistryIndex): SignedMessage | undefined {
  let cur: SignedMessage | undefined = m;
  const seen = new Set<string>();
  while (cur?.supersededBy && !seen.has(cur.messageId)) {
    seen.add(cur.messageId);
    cur = idx.messages.get(cur.supersededBy);
  }
  return cur && cur.messageId !== m.messageId && !cur.revoked ? cur : undefined;
}

export function toPublic(m: SignedMessage, idx: RegistryIndex, now = new Date()): PublicMessage {
  const iss = idx.issuers.get(m.issuerId);
  return {
    messageId: m.messageId,
    checkCode: m.checkCode,
    issuer: { id: m.issuerId, name: iss?.name ?? m.issuerId, shortName: iss?.shortName ?? m.issuerId },
    title: m.title,
    text: m.text,
    validFrom: m.validFrom,
    validUntil: m.validUntil,
    signedAt: m.signedAt,
    status: messageStatus(m, idx, now),
    seq: m.seq,
  };
}

/** A unique check code for a fingerprint, avoiding collisions with existing codes. */
export function allocateCheckCode(fingerprint: string, idx: RegistryIndex): string {
  for (let salt = 0; salt < 1000; salt++) {
    const code = shortCode("TB", fingerprint, salt);
    if (!idx.byCode.has(code)) return code;
  }
  throw new Error("check code space exhausted");
}

export interface SignRequest {
  title: string;
  text: string;
  lang: Lang;
  validFrom: string;
  validUntil: string;
  supersedes?: string;
}

// ---------------------------------------------------------------------------
// Verification (mirrors public/verify.js used by the browser)

export interface ChainReport {
  ok: boolean;
  checked: number;
  headHash: string;
  errors: { seq: number; problem: string }[];
}

export function verifyChain(entries: RegistryEntry[]): ChainReport {
  const errors: ChainReport["errors"] = [];
  const keys = new Map<string, { publicKey: string; owner: string; revoked: boolean }>();
  let prev = GENESIS_PREV;
  let operatorKeyId: string | undefined;
  for (const [i, e] of entries.entries()) {
    const bytes = signingBytes(e);
    if (e.seq !== i) errors.push({ seq: e.seq, problem: `sequence gap: expected ${i}` });
    if (e.prevHash !== prev) errors.push({ seq: e.seq, problem: "previous-hash link broken" });
    if (entryHash(bytes, e.sig) !== e.hash) errors.push({ seq: e.seq, problem: "entry hash does not match contents" });
    const b = e.body as Record<string, any>;
    if (e.type === "registry.genesis") {
      if (i !== 0) errors.push({ seq: e.seq, problem: "genesis not first" });
      operatorKeyId = e.keyId;
      keys.set(e.keyId, { publicKey: b.publicKey, owner: "registry", revoked: false });
    }
    const signer = keys.get(e.keyId);
    if (!signer) errors.push({ seq: e.seq, problem: `unknown signing key ${e.keyId}` });
    else {
      if (!verifyText(signer.publicKey, bytes, e.sig)) errors.push({ seq: e.seq, problem: "signature invalid" });
      if (signer.owner !== e.actor) errors.push({ seq: e.seq, problem: `key ${e.keyId} does not belong to ${e.actor}` });
      if (signer.revoked) errors.push({ seq: e.seq, problem: "signed with a revoked key" });
    }
    const operatorOnly = ["issuer.register", "key.rotate", "key.revoke"].includes(e.type);
    if (operatorOnly && e.keyId !== operatorKeyId) errors.push({ seq: e.seq, problem: "issuer and key events must be signed by the registry operator" });
    if (e.type === "issuer.register") keys.set(b.keyId, { publicKey: b.publicKey, owner: b.issuerId, revoked: false });
    if (e.type === "key.rotate") keys.set(b.newKeyId, { publicKey: b.publicKey, owner: b.issuerId, revoked: false });
    if (e.type === "key.revoke") {
      const k = keys.get(b.keyId);
      if (k) k.revoked = true;
    }
    if (e.type === "message.sign" && b.fingerprint !== sha256Hex(normalize(String(b.text)))) {
      errors.push({ seq: e.seq, problem: "message fingerprint does not match its text" });
    }
    prev = e.hash;
  }
  return { ok: errors.length === 0, checked: entries.length, headHash: prev, errors };
}
