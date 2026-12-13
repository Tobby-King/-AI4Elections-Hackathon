/**
 * Tabbat service: the three-layer pipeline and every state-changing operation.
 * API routes and scripts call into this module only.
 */
import { ANY, safeCounts } from "./small-groups";
import { generateEd25519, hmac, randomId, sha256Hex, shortCode, type KeyPair } from "./crypto";
import { draftDebunk } from "./debunk";
import { BIG_WORDS, CONTEXT, LABELS, STRINGS, fill, formatDate } from "./i18n";
import { DRAFT_REVIEWER, TEAM_REVIEW_PREFIX } from "./editor-review";
import { identifyLanguage } from "./langid";
import { DataError, MAX_MESSAGE, TooLongError, isBlank, ticketInput } from "./message";
import { redactNames } from "./names";
import { requireSecondPerson, twoPersonRule, TwoPersonError } from "./two-person";
import { ClaimMatcher, HINT_THRESHOLD, embeddingMatch } from "./matcher";
import { allCheckCodes, exactForm, extractCheckCode, forwardedCore, isBareCheckCode, isHarmlessCopy, looksLikeCheckCode, looseKey, normalize } from "./normalize";
import {
  allocateCheckCode,
  buildIndex,
  currentVersion,
  makeEntry,
  messageStatus,
  pendingReplacement,
  preferCurrent,
  toPublic,
  verifyChain,
  type RegistryIndex,
  type SignRequest,
} from "./registry";
import { pickRelated } from "./related-notice";
import { SEED_FACTCHECKS, SEED_ISSUERS, SEED_MESSAGES, SEED_X_POSTS } from "./seed-data";
import { loadedPublicFactChecks } from "./factchecks-public";
import { changedWords, wordDiff } from "./similarity";
import { loadDb, retentionDays, type Db } from "./store";
import { claimsIssuer, extractFeatures, extractRegion, model as triageModel, score as triageScore } from "./triage";
import { postApprovedToLiveX } from "./x-live";
import type {
  Channel,
  DebunkDraft,
  EntryType,
  FactCheck,
  Lang,
  PublicMessage,
  QueueItem,
  Rating,
  SignedMessage,
  TraceStep,
  VerdictProposal,
  VerifyResult,
  XPost,
} from "./types";

/** Near-duplicate score at or above which a message is treated as an altered copy. Set by scripts/eval.ts. */
export const ALTERED_THRESHOLD = 0.5;
export const BOT_HANDLE = "TabbatCheck";

// ---------------------------------------------------------------------------
// Bootstrapping

let indexCache: { list: unknown; length: number; idx: RegistryIndex } | undefined;
let matcherCache: { list: unknown; n: number; m: ClaimMatcher } | undefined;

const withPublic = new WeakSet<Db>();

export function db(): Db {
  const d = loadDb(generateEd25519);
  if (d.state.registry.length === 0) seed(d);
  if (!withPublic.has(d)) {
    withPublic.add(d);
    addPublicFactChecks(d);
    addMissingSeedFactChecks(d);
  }
  return d;
}

/**
 * On start, brings the public fact-checks in line with their licences.
 * Public fact-checks are off by default (see factchecks-public.ts). Any public
 * entry that is not loaded now is removed, so a store that loaded it before
 * stops showing and matching it. Allowed ones that are missing are added.
 * A reviewer's own entries and the invented ones are never touched.
 */
function addPublicFactChecks(d: Db) {
  const want = loadedPublicFactChecks();
  const ids = new Set(want.map((f) => f.id));
  const before = d.state.factChecks.length;
  d.state.factChecks = d.state.factChecks.filter((f) => f.origin !== "public" || ids.has(f.id));
  const removed = before - d.state.factChecks.length;
  const have = new Set(d.state.factChecks.map((f) => f.id));
  const missing = want.filter((f) => !have.has(f.id));
  if (!missing.length && !removed) return;
  d.state.factChecks.push(...missing.map((f) => structuredClone(f)));
  if (removed) audit(d, "system", "public-factchecks.removed", undefined, `${removed} public fact-check(s) removed: no recorded permission, or switched off`);
  d.save();
}

/**
 * A store seeded before the invented archive grew (11 December 2026) gets the
 * new invented fact-checks too. Only missing ids are added; nothing is changed or removed.
 */
function addMissingSeedFactChecks(d: Db) {
  const have = new Set(d.state.factChecks.map((f) => f.id));
  const missing = SEED_FACTCHECKS.filter((f) => !have.has(f.id));
  if (missing.length) {
    d.state.factChecks.push(...missing.map((f) => structuredClone(f)));
    audit(d, "system", "seed-factchecks.added", undefined, `${missing.length} invented fact-check(s) added to the archive`);
  }
  // The editor review (src/lib/factchecks-review.json) decides whether an AI-drafted entry gives a verdict.
  // A store seeded earlier follows it: only the review fields change, both ways (approved, or back to draft).
  const code = new Map(SEED_FACTCHECKS.map((f) => [f.id, f]));
  let synced = 0;
  for (const f of d.state.factChecks) {
    const c = code.get(f.id);
    if (f.origin !== "seed" || !c) continue;
    const drafted = (r: string) => r === DRAFT_REVIEWER || r.startsWith(TEAM_REVIEW_PREFIX);
    if (!drafted(f.reviewerId) || !drafted(c.reviewerId)) continue;
    if (f.reviewerId === c.reviewerId && f.source.name === c.source.name && JSON.stringify(f.draftLangs) === JSON.stringify(c.draftLangs)) continue;
    f.reviewerId = c.reviewerId;
    f.source = { ...c.source };
    if (c.draftLangs) f.draftLangs = [...c.draftLangs];
    else delete f.draftLangs;
    synced++;
  }
  if (synced) audit(d, "system", "seed-factchecks.reviewed", undefined, `${synced} AI-drafted fact-check(s) updated from the team's editor review`);
  if (missing.length || synced) d.save();
}

let chainCache: { list: unknown; key: string; ok: boolean } | undefined;

/** Stops when the registry fails its own check. Checked again whenever its newest entry changes. */
export function requireSoundRegistry(): void {
  const r = db().state.registry;
  const key = `${r.length}|${r[r.length - 1]?.hash}`;
  if (chainCache?.list !== r || chainCache.key !== key) {
    let ok = false;
    try {
      ok = verifyChain(r).ok;
    } catch {
      /* unreadable entries count as broken */
    }
    chainCache = { list: r, key, ok };
    if (!ok) console.error("[tabbat] the registry failed its check: nothing will be verified or signed");
  }
  if (!chainCache.ok) throw new DataError("Tabbat's registry failed its safety check, so nothing can be confirmed or signed right now. Rely only on official INEC channels.");
}

export function index(): RegistryIndex {
  const d = db();
  if (!indexCache || indexCache.list !== d.state.registry || indexCache.length !== d.state.registry.length) {
    indexCache = { list: d.state.registry, length: d.state.registry.length, idx: buildIndex(d.state.registry) };
  }
  return indexCache.idx;
}

function matcher(): ClaimMatcher {
  const d = db();
  if (!matcherCache || matcherCache.list !== d.state.factChecks || matcherCache.n !== d.state.factChecks.length) {
    matcherCache = { list: d.state.factChecks, n: d.state.factChecks.length, m: new ClaimMatcher(d.state.factChecks) };
  }
  return matcherCache.m;
}

function append(d: Db, type: EntryType, actor: string, key: KeyPair, body: Record<string, unknown>, ts?: string) {
  const prev = d.state.registry[d.state.registry.length - 1];
  const e = makeEntry(prev, type, actor, key, body, ts);
  d.state.registry.push(e);
  return e;
}

function audit(d: Db, actor: string, action: string, ref?: string, detail?: string, proposer?: string) {
  d.state.audit.push({ at: new Date().toISOString(), actor, action, ref, detail, ...(proposer ? { proposer } : {}) });
  if (d.state.audit.length > 5000) d.state.audit.splice(0, d.state.audit.length - 5000);
}

function seed(d: Db) {
  const op = d.keys.operator;
  const t0 = "2025-10-01T08:00:00+01:00";
  append(d, "registry.genesis", "registry", op, { name: "Tabbat public registry (hackathon demo)", publicKey: op.publicKey }, t0);
  for (const iss of SEED_ISSUERS) {
    const k = generateEd25519();
    d.keys.issuers[iss.id] = [k];
    append(d, "issuer.register", "registry", op, { issuerId: iss.id, name: iss.name, shortName: iss.shortName, role: iss.role, aliases: iss.aliases, keyId: k.keyId, publicKey: k.publicKey }, t0);
  }
  const ids = new Map<string, string>();
  const ordered = [...SEED_MESSAGES].sort((a, b) => (a.signedAt ?? "").localeCompare(b.signedAt ?? ""));
  for (const m of ordered) {
    const signed = signInternal(d, m.issuerId, { title: m.title, text: m.text, lang: m.lang, validFrom: m.validFrom, validUntil: m.validUntil, supersedes: m.supersedesKey ? ids.get(m.supersedesKey) : undefined }, m.signedAt);
    ids.set(m.key, signed.messageId);
  }
  for (const m of SEED_MESSAGES.filter((x) => x.revoke)) {
    const key = activeKey(d, m.issuerId);
    append(d, "message.revoke", m.issuerId, key, { messageId: ids.get(m.key), reason: m.revoke }, "2026-11-02T08:00:00+01:00");
  }
  d.state.factChecks.push(...SEED_FACTCHECKS, ...loadedPublicFactChecks().map((f) => structuredClone(f)));
  const now = Date.now();
  SEED_X_POSTS.forEach((p, i) =>
    d.state.xPosts.push({ id: `x_${i + 1}`, ...p, createdAt: new Date(now - (SEED_X_POSTS.length - i) * 17 * 60_000).toISOString(), synthetic: true }),
  );
  audit(d, "system", "seed", undefined, "Synthetic demo data loaded");
  d.save();
  indexCache = undefined;
}

function activeKey(d: Db, issuerId: string): KeyPair {
  const idx = buildIndexFrom(d);
  const iss = idx.issuers.get(issuerId);
  const active = iss?.keys.find((k) => k.status === "active");
  const pair = d.keys.issuers[issuerId]?.find((k) => k.keyId === active?.keyId);
  if (!pair) throw new Error(`no active key for ${issuerId}`);
  return pair;
}

function buildIndexFrom(d: Db): RegistryIndex {
  if (indexCache && indexCache.list === d.state.registry && indexCache.length === d.state.registry.length) return indexCache.idx;
  const idx = buildIndex(d.state.registry);
  indexCache = { list: d.state.registry, length: d.state.registry.length, idx };
  return idx;
}

// ---------------------------------------------------------------------------
// Issuer operations

function signInternal(d: Db, issuerId: string, req: SignRequest, ts?: string): SignedMessage {
  const idx = buildIndexFrom(d);
  if (!idx.issuers.has(issuerId)) throw new Error("unknown issuer");
  const text = req.text.trim();
  if (!/[\p{L}\p{N}]/u.test(req.title)) throw new Error("the notice needs a title");
  if ((normalize(text).match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 10) throw new Error("the message needs at least 10 letters or digits");
  if (text.length < 20) throw new Error("message too short to sign");
  if (text.length > 1500) throw new Error("message too long; broadcasts must fit a few SMS");
  if (!(new Date(req.validUntil) > new Date(req.validFrom))) throw new Error("validity window is empty");
  const fingerprint = sha256Hex(normalize(text));
  // A correction may differ only in a day name, so compare the strict form, not just the fingerprint.
  // A text that was withdrawn or has expired may be signed again, so may one that a withdrawn notice replaced.
  const existing = [...idx.messages.values()].find((m) => {
    if (m.fingerprint !== fingerprint || exactForm(m.text) !== exactForm(text)) return false;
    const status = messageStatus(m, idx);
    if (status !== "superseded") return status === "current" || status === "not-yet-valid";
    const cur = currentVersion(m, idx);
    return Boolean(cur) && cur!.messageId !== req.supersedes;
  });
  if (existing) throw new Error(`this exact text is already signed as ${existing.checkCode}`);
  if (req.supersedes) {
    const old = idx.messages.get(req.supersedes);
    if (!old || old.issuerId !== issuerId) throw new Error("can only supersede your own messages");
    if (!ts && messageStatus(old, idx) !== "current") throw new Error("that notice is no longer current; correct the newest version instead");
    const waiting = ts ? undefined : pendingReplacement(old, idx);
    if (waiting) throw new Error(`${waiting.checkCode} is already waiting to replace that notice; withdraw it first`);
  }
  const key = activeKey(d, issuerId);
  const messageId = randomId("msg", 6);
  const checkCode = allocateCheckCode(fingerprint, idx);
  const e = append(d, "message.sign", issuerId, key, {
    messageId,
    checkCode,
    fingerprint,
    title: req.title.trim().slice(0, 120),
    text,
    lang: req.lang,
    validFrom: new Date(req.validFrom).toISOString(),
    validUntil: new Date(req.validUntil).toISOString(),
    supersedes: req.supersedes,
  }, ts);
  return buildIndexFrom(d).messages.get(messageId) ?? ({ messageId, checkCode, seq: e.seq } as SignedMessage);
}

/**
 * `actor` is the person who signed (their account id); the registry records only the issuer.
 * With the two-person rule on, `proposedBy` must name a different person (see proposeIssuerAction).
 */
export function signMessage(issuerId: string, req: SignRequest, actor = issuerId, proposedBy?: string): PublicMessage {
  if (twoPersonRule()) requireSecondPerson(proposedBy, actor, "notice");
  requireSoundRegistry();
  const d = db();
  const m = signInternal(d, issuerId, req);
  audit(d, actor, "message.sign", m.checkCode, `${issuerId}: ${req.title}`, proposedBy);
  d.save();
  return toPublic(m, index());
}

export function revokeMessage(issuerId: string, messageId: string, reason: string, actor = issuerId, proposedBy?: string): PublicMessage {
  if (twoPersonRule()) requireSecondPerson(proposedBy, actor, "withdrawal");
  requireSoundRegistry();
  const d = db();
  const idx = index();
  const m = idx.messages.get(messageId);
  if (!m || m.issuerId !== issuerId) throw new Error("message not found for this issuer");
  if (m.revoked) throw new Error("already revoked");
  append(d, "message.revoke", issuerId, activeKey(d, issuerId), { messageId, reason: reason.trim().slice(0, 300) || "Withdrawn by issuer" });
  audit(d, actor, "message.revoke", m.checkCode, `${issuerId}: ${reason}`, proposedBy);
  d.save();
  return toPublic(index().messages.get(messageId)!, index());
}

/** Operator action: replace an issuer's key. Old messages stay valid; revoke instead if compromised. */
export function rotateKey(issuerId: string, compromised = false, actor = "registry", proposedBy?: string): { keyId: string } {
  if (twoPersonRule()) requireSecondPerson(proposedBy, actor, "key change");
  requireSoundRegistry();
  const d = db();
  const old = activeKey(d, issuerId);
  const k = generateEd25519();
  d.keys.issuers[issuerId].push(k);
  append(d, "key.rotate", "registry", d.keys.operator, { issuerId, oldKeyId: old.keyId, newKeyId: k.keyId, publicKey: k.publicKey });
  if (compromised) append(d, "key.revoke", "registry", d.keys.operator, { issuerId, keyId: old.keyId, reason: "reported compromised" });
  audit(d, actor, compromised ? "key.revoke" : "key.rotate", issuerId, old.keyId, proposedBy);
  d.save();
  return { keyId: k.keyId };
}

// ---------------------------------------------------------------------------
// Registry changes waiting for a second person (two-person rule, see two-person.ts)

export type IssuerAction =
  | { kind: "sign"; req: SignRequest }
  | { kind: "revoke"; messageId: string; reason: string }
  | { kind: "rotate"; compromised: boolean };

export interface PendingIssuerAction {
  id: string;
  issuerId: string;
  action: IssuerAction;
  proposedBy: string;
  at: string;
}

const MAX_PENDING = 50;

function pendingList(d: Db): PendingIssuerAction[] {
  return (d.state.pendingIssuer ??= []);
}

const ACTION_WORD: Record<IssuerAction["kind"], string> = { sign: "notice", revoke: "withdrawal", rotate: "key change" };

/** One person asks to sign, withdraw or change a key. Nothing reaches the registry until someone else approves. */
export function proposeIssuerAction(issuerId: string, action: IssuerAction, by: string): PendingIssuerAction {
  requireSoundRegistry();
  const d = db();
  if (!index().issuers.has(issuerId)) throw new Error("unknown issuer");
  if (action.kind === "sign") {
    const r = action.req;
    if (!r.title?.trim() || !r.text?.trim()) throw new Error("title and text are required");
    if (Number.isNaN(Date.parse(r.validFrom)) || Number.isNaN(Date.parse(r.validUntil))) throw new Error("validity dates are required");
  } else if (action.kind === "revoke") {
    const m = index().messages.get(action.messageId);
    if (!m || m.issuerId !== issuerId) throw new Error("message not found for this issuer");
    if (m.revoked) throw new Error("already revoked");
  }
  const list = pendingList(d);
  if (list.filter((p) => p.issuerId === issuerId).length >= MAX_PENDING) throw new Error("too many changes are waiting: approve or reject some first");
  const p: PendingIssuerAction = { id: randomId("pa", 6), issuerId, action: structuredClone(action), proposedBy: by, at: new Date().toISOString() };
  list.push(p);
  const what = action.kind === "sign" ? `sign: ${action.req.title}` : action.kind === "revoke" ? `withdraw ${action.messageId}` : action.compromised ? "replace a compromised key" : "replace the key";
  audit(d, by, "issuer.propose", p.id, `${issuerId}: ${what}`);
  d.save();
  return p;
}

export function pendingIssuerActions(issuerId: string): PendingIssuerAction[] {
  return pendingList(db()).filter((p) => p.issuerId === issuerId);
}

/** A second person, from the same issuer, approves and carries out a proposed change. */
export function approveIssuerAction(id: string, issuerId: string, by: string): { done: IssuerAction["kind"]; result: unknown } {
  const d = db();
  const p = pendingList(d).find((x) => x.id === id && x.issuerId === issuerId);
  if (!p) throw new Error("no such change is waiting for this issuer");
  requireSecondPerson(p.proposedBy, by, ACTION_WORD[p.action.kind]);
  const a = p.action;
  const result =
    a.kind === "sign" ? signMessage(issuerId, a.req, by, p.proposedBy)
    : a.kind === "revoke" ? revokeMessage(issuerId, a.messageId, a.reason, by, p.proposedBy)
    : rotateKey(issuerId, a.compromised, by, p.proposedBy);
  d.state.pendingIssuer = pendingList(d).filter((x) => x.id !== id);
  d.save();
  return { done: a.kind, result };
}

/** Anyone from the issuer, including the proposer, can turn a proposed change down. */
export function rejectIssuerAction(id: string, issuerId: string, by: string): void {
  const d = db();
  const p = pendingList(d).find((x) => x.id === id && x.issuerId === issuerId);
  if (!p) throw new Error("no such change is waiting for this issuer");
  d.state.pendingIssuer = pendingList(d).filter((x) => x.id !== id);
  audit(d, by, "issuer.reject", p.id, `${issuerId}: ${ACTION_WORD[p.action.kind]}`, p.proposedBy);
  d.save();
}

/** Who may sign. Parties, candidates and campaigns may not: Tabbat is nonpartisan. */
export const ISSUER_ROLES = ["electoral-body", "observer", "newsroom"] as const;

/**
 * Operator action, after checking the organisation out of band: adds a new
 * issuer and its first key to the registry. Run from the command line
 * (scripts/issuer.mts), never from a public page.
 */
export function registerIssuer(
  p: { id: string; name: string; shortName?: string; role: string; aliases?: string[] },
  actor = "registry",
): { issuerId: string; keyId: string; publicKey: string } {
  requireSoundRegistry();
  const d = db();
  const id = p.id.trim();
  const name = p.name.trim();
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(id)) throw new Error("the issuer id must be 3 to 40 lower-case letters, digits or dashes");
  if (name.length < 3 || name.length > 120) throw new Error("the name must be 3 to 120 characters");
  if (!(ISSUER_ROLES as readonly string[]).includes(p.role)) throw new Error(`role must be one of: ${ISSUER_ROLES.join(", ")}. Parties, candidates and campaigns cannot sign.`);
  if (buildIndexFrom(d).issuers.has(id) || d.keys.issuers[id]) throw new Error("an issuer with that id already exists");
  const shortName = (p.shortName ?? "").trim().slice(0, 40) || name.slice(0, 40);
  const aliases = [...new Set((p.aliases ?? []).map((a) => a.trim().slice(0, 80)).filter(Boolean))].slice(0, 10);
  const k = generateEd25519();
  d.keys.issuers[id] = [k];
  append(d, "issuer.register", "registry", d.keys.operator, { issuerId: id, name, shortName, role: p.role, aliases, keyId: k.keyId, publicKey: k.publicKey });
  audit(d, actor, "issuer.register", id, name);
  d.save();
  return { issuerId: id, keyId: k.keyId, publicKey: k.publicKey };
}

export function issuerMessages(issuerId: string): PublicMessage[] {
  const idx = index();
  return [...idx.messages.values()].filter((m) => m.issuerId === issuerId).sort((a, b) => b.seq - a.seq).map((m) => toPublic(m, idx));
}

// ---------------------------------------------------------------------------
// The pipeline

/** Hard limit for one request. Text between this and MAX_MESSAGE is only looked at for altered notices. */
const MAX_TEXT = 60_000;

export interface VerifyOptions {
  lang?: Lang;
  channel: Channel;
  /** When false, nothing is queued (used by evaluation and previews). */
  enqueue?: boolean;
  /** Re-render an earlier answer in another language: reuse its ticket, do not count it again. */
  rerender?: { ticket?: string };
  xPostId?: string;
}

function issuerLabel(m: PublicMessage) {
  return m.issuer.name.replace(/\s*\((?:demo key|synthetic)\)/, "");
}

function statusReason(p: PublicMessage, lang: Lang): string {
  const s = STRINGS[lang].outdated;
  switch (p.status) {
    case "expired": return fill(s.expired, { until: formatDate(p.validUntil, lang) });
    case "superseded": return s.superseded;
    case "revoked": return s.revoked;
    case "not-yet-valid": return fill(s.notYet, { from: formatDate(p.validFrom, lang) });
    default: return "";
  }
}

function provenAnswer(m: SignedMessage, idx: RegistryIndex, lang: Lang, trace: TraceStep[], extra: Partial<VerifyResult> = {}): Omit<VerifyResult, "detected"> {
  const S = STRINGS[lang];
  const p = toPublic(m, idx);
  const vars = { issuer: issuerLabel(p), date: formatDate(p.signedAt, lang), until: formatDate(p.validUntil, lang) };
  if (p.status === "current") {
    const waiting = pendingReplacement(m, idx);
    const note = waiting ? ` ${fill(LABELS[lang].pendingNotice, { code: waiting.checkCode, from: formatDate(waiting.validFrom, lang) })}` : "";
    return {
      outcome: "verified",
      lang,
      headline: S.verified.headline,
      body: fill(S.verified.body, vars) + note,
      short: `✅ ${S.verified.headline}: ${p.issuer.shortName}, ${p.checkCode}. ${fill(S.verified.body, vars)}${note}`,
      checkCode: p.checkCode,
      message: p,
      trace,
      disclaimer: S.disclaimer,
      ...extra,
    };
  }
  const cur = currentVersion(m, idx);
  const early = p.status === "not-yet-valid";
  const headline = early ? BIG_WORDS[lang]["not-yet-valid"] : S.outdated.headline;
  const body = early ? fill(LABELS[lang].notYetBody, { ...vars, from: formatDate(p.validFrom, lang) }) : fill(S.outdated.body, { ...vars, reason: statusReason(p, lang) });
  return {
    outcome: "outdated",
    lang,
    headline,
    body,
    short: `⚠️ ${headline}: ${body}${cur ? ` → ${cur.checkCode}` : ""}`,
    checkCode: p.checkCode,
    message: p,
    current: cur ? toPublic(cur, idx) : undefined,
    outdatedReason: p.status as VerifyResult["outdatedReason"],
    trace,
    disclaimer: S.disclaimer,
    ...extra,
  };
}

const isBrokenCode = (s: string) => s.length <= 60 && !isBareCheckCode(s) && looksLikeCheckCode(s);

export async function verify(received: string, opts: VerifyOptions): Promise<VerifyResult> {
  const rawText = received.trim();
  if (isBlank(rawText)) throw new Error("paste or forward a message to check");
  if (rawText.length > MAX_TEXT) throw new TooLongError();
  requireSoundRegistry();
  // Layer 1 may look at the start of a longer text to find an altered notice. Nothing else may.
  const text = rawText.slice(0, MAX_MESSAGE);
  const guess = identifyLanguage(text);
  const lang: Lang = opts.lang ?? guess.lang;
  let rerender = Boolean(opts.rerender);
  const detected = { lang: guess.lang, confidence: guess.confidence, certain: guess.certain, chosen: Boolean(opts.lang) };
  const S = STRINGS[lang];
  const L = LABELS[lang];
  const idx = index();
  const trace: TraceStep[] = [];
  let t = performance.now();
  const step = (layer: 1 | 2 | 3, name: string, result: string) => {
    const now = performance.now();
    trace.push({ layer, step: name, result, ms: Math.round((now - t) * 100) / 100 });
    t = now;
  };
  const finish = (r0: Omit<VerifyResult, "detected">): VerifyResult => {
    const r = { ...r0, detected } as VerifyResult;
    if (rerender) return r;
    const d = db();
    const key = `${r.outcome}|${opts.channel}|${r.lang}`;
    d.state.metrics[key] = (d.state.metrics[key] ?? 0) + 1;
    d.save();
    return r;
  };

  // ---- Layer 1: provenance --------------------------------------------------
  const code = extractCheckCode(text);
  if (isBareCheckCode(rawText) && code) {
    const m = idx.byCode.get(code);
    step(1, L.tCode, fill(m ? L.tCodeFound : L.tCodeNone, { code }));
    if (!m) {
      return finish({
        outcome: "unverified",
        lang,
        headline: S.unverified.headline.split(",")[0],
        body: fill(S.unknownCode, { code }),
        short: `❌ ${fill(S.unknownCode, { code })}`,
        checkCode: code,
        trace,
        disclaimer: S.disclaimer,
      });
    }
    const r = provenAnswer(m, idx, lang, trace);
    r.body += ` ${fill(S.codeOnly, { text: m.text })}`;
    r.short = `${r.short} ${fill(S.codeOnly, { text: m.text.slice(0, 200) })}`;
    return finish(r);
  }

  // A code with a letter missing, added or mistyped: ask for it again. Nothing for a person to review.
  if (isBrokenCode(rawText)) {
    step(1, L.tCode, L.codeNotFound);
    return finish({
      outcome: "unverified",
      lang,
      headline: S.unverified.headline.split(",")[0],
      body: L.badCode,
      short: `❌ ${L.badCode}`,
      trace,
      disclaimer: S.disclaimer,
    });
  }

  // Lines and prefixes that chat and mail apps add ("Fwd:", "[12:30, 03/12/2026] Ade:", "Sent from my iPhone") are set aside first.
  const core = forwardedCore(text);
  const norm = normalize(core);
  const fp = sha256Hex(norm);
  const fpAsSent = sha256Hex(normalize(text));
  // Two notices may share a fingerprint (a correction that only fixes a day name), so look at each.
  const found = norm ? [...idx.messages.values()].filter((m) => m.fingerprint === fp || m.fingerprint === fpAsSent) : [];
  // Words past the limit are never read, so such a message cannot be called official.
  const cutOff = rawText.length > text.length;
  // A harmless copy may not share the fingerprint (tone marks left out, a Hausa date or a phone number written
  // another way), so notices with the same rough key are compared too. isHarmlessCopy alone decides.
  const loose = norm && !cutOff ? looseKey(core) : "";
  const alike = loose ? [...idx.messages.values()].filter((m) => !found.includes(m) && looseKey(m.text) === loose) : [];
  const exact = cutOff ? undefined : preferCurrent([...found, ...alike].filter((m) => isHarmlessCopy(m.text, rawText, m.checkCode)), idx);
  step(1, L.tExact, exact ? fill(L.tExactFound, { code: exact.checkCode }) : found.length ? fill(L.tNearly, { code: found[0].checkCode }) : L.tExactNone);
  if (exact) return finish(provenAnswer(exact, idx, lang, trace));

  const codeMsg = code ? idx.byCode.get(code) : undefined;
  const near = norm ? idx.near.query(norm, ALTERED_THRESHOLD) : [];
  step(1, L.tNear, near.length ? fill(L.tNearFound, { code: near[0].item.checkCode }) : L.tNearNone);
  const closest = found[0] ?? alike[0] ?? near[0]?.item ?? (codeMsg && idx.near.query(norm, 0.25).find((x) => x.item.messageId === codeMsg.messageId)?.item);
  if (closest) {
    const candidate = preferCurrent([...idx.messages.values()].filter((m) => m.fingerprint === closest.fingerprint), idx) ?? closest;
    const diff = wordDiff(candidate.text, cutOff ? rawText.slice(0, 4000).trimEnd() + " " + rawText.slice(4000).trim().slice(0, 500) : core);
    const wrongCode = allCheckCodes(rawText).find((c) => c !== candidate.checkCode && !allCheckCodes(candidate.text).includes(c));
    if (wrongCode && !diff.some((x) => x.op === "added" && x.text.includes(wrongCode))) diff.push({ op: "added", text: wrongCode });
    const { removed, added } = changedWords(diff);
    step(1, L.tDiff, fill(L.tDiffFound, { a: removed.join(" | ") || L.tNone, b: added.join(" | ") || L.tNone }));
    const original = toPublic(candidate, idx);
    const cur = original.status === "current" ? undefined : currentVersion(candidate, idx);
    const vars = { issuer: issuerLabel(original) };
    return finish({
      outcome: "altered",
      lang,
      headline: S.altered.headline,
      body: fill(S.altered.body, vars),
      short: `⛔ ${S.altered.headline}. ${fill(S.altered.body, vars)} ${original.checkCode}`,
      checkCode: original.checkCode,
      message: original,
      current: cur ? toPublic(cur, idx) : undefined,
      diff,
      similarity: Math.round((near[0]?.score ?? 0) * 100) / 100,
      trace,
      disclaimer: S.disclaimer,
    });
  }
  const claimed = claimsIssuer(text);
  step(1, L.tIssuer, claimed ? fill(L.tIssuerFound, { x: claimed }) : L.tIssuerNone);

  // ---- Layer 2: claim matching ---------------------------------------------
  // A text that was only partly read may deny itself further on, so it is never matched or queued.
  if (cutOff && opts.enqueue !== false) throw new TooLongError();
  const ranked = cutOff ? [] : matcher().rank(text, 3);
  const emb = cutOff ? null : await embeddingMatch(text, db().state.factChecks);
  let best: (typeof ranked)[number] | undefined = ranked[0];
  // Published texts are stored without phone numbers and links. Compare without them too, but only if they are the same ones.
  const hidden = hiddenParts(text);
  if (!cutOff && hidden && !best?.same) {
    const c = matcher().rank(redact(text), 1)[0];
    if (c?.same && c.factCheck.variants.some((v) => (v as Hidden).hidden === hidden)) best = c;
  }
  if (emb && !best?.same && emb.score > (best?.score ?? 0)) {
    // The embedding service may suggest a claim, but it must pass the same strict check.
    const c = matcher().candidate(text, emb.factCheckId);
    if (c) best = { ...c, engine: "embeddings" };
  }
  // The matcher writes its reason in English only, so other languages get the result without it.
  const claim = best?.factCheck.claim.slice(0, 60);
  if (lang === "en") step(2, `claim match (${best?.engine ?? "tfidf"})`, best ? `best “${claim}”: ${best.same ? best.reason : `not the same claim, ${best.reason}`}` : L.tClaimEmpty);
  else step(2, L.tClaim, best ? fill(best.same ? L.tClaimSame : L.tClaimOther, { claim }) : L.tClaimEmpty);
  const claimNote = claimed ? ` ${fill(S.unverified.claims, { claimed })}` : "";
  // An AI-drafted entry that no person has reviewed is never a verdict: the voter gets "not verified" and a ticket.
  if (best?.same && isUnreviewedDraft(best.factCheck)) {
    step(2, lang === "en" ? "unreviewed draft" : L.tClaim, lang === "en" ? `matches “${claim}”, an AI-drafted entry no person has reviewed: not a verdict, sent to a fact-checker` : fill(L.tClaimOther, { claim }));
    best = undefined;
  }
  if (best?.same) {
    const fc = best.factCheck;
    const summary = fc.summary[lang] ?? fc.summary.en;
    // An AI-drafted summary in this language that no native speaker has checked says so, even after the English was approved.
    const draftTranslation = Boolean(fc.summary[lang] && fc.draftLangs?.includes(lang));
    const body = fill(S.factcheck.body, { source: fc.source.name.replace(/\s*\(synthetic\)/, ""), date: formatDate(fc.publishedAt, lang), rating: S.ratings[fc.rating], summary }) + (draftTranslation ? ` (${L.draft})` : "");
    return finish({
      outcome: "factcheck",
      lang,
      headline: S.factcheck.headline,
      body: body + claimNote,
      short: `🔎 ${S.factcheck.headline}: ${body}`,
      factCheck: { id: fc.id, claim: fc.claim, rating: fc.rating, summary, source: fc.source, publishedAt: fc.publishedAt, score: Math.round(best.score * 100) / 100, ...(draftTranslation ? { draftTranslation } : {}) },
      claimedIssuer: claimed,
      trace,
      disclaimer: S.disclaimer,
    });
  }
  step(2, L.tAbstain, L.tAbstainWhy);

  // ---- Layer 3: triage to humans --------------------------------------------
  // Shown again only if this ticket really is for this text. Anything else is a new message and is really sent.
  const earlier = opts.rerender?.ticket && opts.enqueue !== false ? db().state.queue.find((q) => q.ticket === opts.rerender!.ticket && messageTest(text)(q)) : undefined;
  let ticket = earlier?.ticket ?? "TQ-PREVIEW";
  let triage = triageScore(extractFeatures(text, [opts.channel], 1));
  if (earlier) {
    step(3, L.tAlready, ticket);
  } else if (opts.enqueue !== false) {
    rerender = false;
    const item = enqueue(text, lang, opts.channel, opts.xPostId);
    ticket = item.ticket;
    triage = { score: item.score, reasons: item.reasons, floor: false };
    step(3, L.tQueued, fill(item.copies === 1 ? L.tQueuedCopy : L.tQueuedCopies, { ticket, score: item.score.toFixed(2), n: String(item.copies) }));
  } else step(3, L.tPreview, fill(L.tRisk, { score: triage.score.toFixed(2) }));
  const body = fill(S.unverified.body, { ticket }) + claimNote;
  // Context only: the verdict above is unchanged whatever this finds.
  const context = relatedContext(core, lang, idx);
  return finish({
    outcome: "unverified",
    lang,
    headline: S.unverified.headline,
    body,
    short: `⏳ ${S.unverified.headline}. ${body}`,
    ticket,
    claimedIssuer: claimed,
    triage: { score: triage.score, reasons: triage.reasons },
    ...(context ? { context } : {}),
    trace,
    disclaimer: S.disclaimer,
  });
}

// ---------------------------------------------------------------------------
// Queue

const SENDER_DETAILS: [RegExp, string][] = [
  [/(?:\+?234[\s.-]?|0)[789][01]\d[\s.-]?\d{3}[\s.-]?\d{4}\b/g, "[phone]"],
  [/\b(?:t\.me|wa\.me|x\.com|twitter\.com)\/\S+/gi, "[link]"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]"],
  [/(^|\s)@\w{2,}/g, "$1[handle]"],
  [/\b\d{11}\b/g, "[number]"],
];

/** Strip sender details and people's names (see names.ts) before anything is stored. */
/**
 * Seed entries drafted by AI that no editor and different approver have approved
 * (src/lib/factchecks-synthetic.ts, src/lib/editor-review.ts). They can be matched, but never give a verdict.
 */
export function isUnreviewedDraft(fc: Pick<FactCheck, "reviewerId">): boolean {
  return fc.reviewerId === DRAFT_REVIEWER;
}

export function redact(text: string): string {
  return redactNames(SENDER_DETAILS.reduce((s, [re, to]) => s.replace(re, to), text)).text;
}

/** Extra field on stored texts that had something removed. */
type Hidden = { hidden?: string };

/**
 * A keyed hash of what redact() removes, or undefined if nothing. "Call this
 * number" with another number is another claim. The key is in keys.json, never
 * with the hash, so the number cannot be guessed back from stored messages.
 */
function hiddenParts(text: string): string | undefined {
  const parts: string[] = [];
  let s = text;
  for (const [re, to] of SENDER_DETAILS) {
    for (const m of s.match(re) ?? []) parts.push(to + m.trim().toLowerCase().replace(/[.,;:!?)]+$/, "").replace(to === "[phone]" || to === "[number]" ? /\D/g : /$^/, "").replace(to === "[phone]" ? /^234/ : /$^/, "0"));
    s = s.replace(re, to);
  }
  for (const n of redactNames(s).names) parts.push(`[name]${n}`);
  return parts.length ? hmac(db().keys.sessionSecret, parts.join("|")).slice(0, 22) : undefined;
}

/**
 * The form two messages must share to get one ticket. Only an "URGENT:" at the
 * start and "please share" at the end are ignored. Any other different word,
 * number, sign or question mark could change the meaning, so it gets its own ticket.
 */
function groupKey(text: string): string {
  const core = text
    .replace(/^[^\p{L}\p{N}?]*(?:urgent|breaking(?: news)?)[ \t]*[:!]+\s*/iu, "")
    .replace(/([.!?\n])\s{0,3}(?:please |pls |abeg )?(?:share|forward)(?: this| it)?(?: to (?:all|everyone|everybody))?(?: now)?[.!]*\s{0,3}$/iu, "$1");
  return `${exactForm(core) || core.trim()}|${allCheckCodes(text)}`;
}

const keyCache = new WeakMap<QueueItem, string>();

/** A test for "is this queue item the same message?". */
function messageTest(text: string): (q: QueueItem) => boolean {
  const clean = redact(text).trim();
  const want = groupKey(clean);
  const hidden = hiddenParts(text);
  // Older items have no hash: if something was removed, we cannot tell, so they are not joined.
  if (!hidden && /\[(?:phone|link|email|handle|number|name)\]/.test(clean)) return () => false;
  return (q) => {
    let key = keyCache.get(q);
    if (key === undefined) keyCache.set(q, (key = groupKey(q.text)));
    return key === want && hidden === (q as Hidden).hidden;
  };
}

function enqueue(text: string, lang: Lang, channel: Channel, xPostId?: string): QueueItem {
  const d = db();
  const clean = redact(text).trim();
  const now = new Date().toISOString();
  const same = messageTest(text);
  let item = d.state.queue.find((q) => q.status === "open" && same(q));
  if (item) {
    item.copies += 1;
    item.lastSeenAt = now;
    item.sightings.push(now);
    if (item.sightings.length > 200) item.sightings.splice(0, item.sightings.length - 200);
    if (!item.channels.includes(channel)) item.channels.push(channel);
  } else {
    const id = randomId("q", 6);
    let ticket = shortCode("TQ", sha256Hex(clean + now));
    for (let salt = 1; d.state.queue.some((q) => q.ticket === ticket); salt++) ticket = shortCode("TQ", sha256Hex(clean + now), salt);
    item = {
      id,
      ticket,
      text: clean,
      lang,
      channels: [channel],
      createdAt: now,
      lastSeenAt: now,
      copies: 1,
      sightings: [now],
      region: extractRegion(clean),
      claimedIssuer: claimsIssuer(clean),
      score: 0,
      features: extractFeatures(clean, [channel], 1),
      reasons: [],
      status: "open",
      xPostIds: [],
    };
    const hidden = hiddenParts(text);
    if (hidden) (item as Hidden).hidden = hidden;
    d.state.queue.push(item);
  }
  if (xPostId && !item.xPostIds.includes(xPostId)) item.xPostIds.push(xPostId);
  item.features = extractFeatures(item.text, item.channels, item.copies);
  const s = triageScore(item.features);
  item.score = s.score;
  item.reasons = s.reasons;
  d.save();
  return item;
}

export function queue(status: QueueItem["status"] | "all" = "open"): QueueItem[] {
  purgeExpired();
  return db()
    .state.queue.filter((q) => status === "all" || q.status === status)
    .sort((a, b) => (status === "open" ? b.score - a.score || b.copies - a.copies : b.lastSeenAt.localeCompare(a.lastSeenAt)));
}

export interface TrendAlert {
  itemId: string;
  ticket: string;
  text: string;
  region?: string;
  lastHour: number;
  copies: number;
}

/** Claims spreading fast. Tracks claims, never accounts. */
export function trends(windowMinutes = 60, minSightings = 3): TrendAlert[] {
  const since = Date.now() - windowMinutes * 60_000;
  return queue("open")
    .map((q) => ({ itemId: q.id, ticket: q.ticket, text: q.text, region: q.region, copies: q.copies, lastHour: q.sightings.filter((s) => Date.parse(s) >= since).length }))
    .filter((t) => t.lastHour >= minSightings)
    .sort((a, b) => b.lastHour - a.lastHour);
}

const byTicket = (ticket: string) => {
  const code = ticketInput(ticket);
  return code ? db().state.queue.find((q) => q.ticket === code) : undefined;
};

export function ticketStatus(ticket: string, lang: Lang = "en"): { found: boolean; status?: QueueItem["status"]; answer?: VerifyResult["factCheck"]; text?: string } {
  const item = byTicket(ticket);
  if (!item) return { found: false };
  if (item.status === "resolved" && item.resolution?.factCheckId) {
    const fc = db().state.factChecks.find((f) => f.id === item.resolution!.factCheckId);
    if (fc)
      return {
        found: true,
        status: item.status,
        text: item.text,
        answer: { id: fc.id, claim: fc.claim, rating: fc.rating, summary: fc.summary[lang] ?? fc.summary.en, source: fc.source, publishedAt: fc.publishedAt, score: 1 },
      };
  }
  return { found: true, status: item.status, text: item.text };
}

/** The language of the message a ticket was given for, or English if there is no such ticket. */
export function ticketLang(ticket: string): Lang {
  return byTicket(ticket)?.lang ?? "en";
}

/** Evidence for a draft: current signed notices most related to the claim. */
export function relatedNotices(text: string, limit = 3): PublicMessage[] {
  const idx = index();
  return [...idx.messages.values()]
    .filter((m) => messageStatus(m, idx) === "current")
    .map((m) => ({ m, s: ClaimMatcher.similarity(m.text, text) }))
    .filter((x) => x.s > 0.08)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => toPublic(x.m, idx));
}

/**
 * For a "Not verified" answer: the current signed notices on the same topic as
 * the message, from the named or likely issuer (related-notice.ts). Never an
 * expired, superseded, withdrawn or not-yet-valid notice.
 */
export function relatedContext(text: string, lang: Lang, idx: RegistryIndex = index(), now = new Date()): VerifyResult["context"] {
  const picks = pickRelated(text, lang, idx.messages.values(), idx.issuers, (m) => messageStatus(m, idx, now) === "current");
  if (!picks.length) return undefined;
  const notices = picks.map((p) => toPublic(p.message, idx, now)).filter((p) => p.status === "current");
  return notices.length ? { topic: picks[0].topic, score: picks[0].score, notices } : undefined;
}

/** The context line for a short reply (SMS, WhatsApp, Telegram), or "" if there is none. */
export function contextLine(r: VerifyResult): string {
  const n = r.outcome === "unverified" ? r.context?.notices[0] : undefined;
  if (!n || n.status !== "current") return "";
  return `ℹ️ ${fill(CONTEXT[r.lang].short, { issuer: n.issuer.shortName, code: n.checkCode, until: formatDate(n.validUntil, r.lang) })}`;
}

/** A short reply with the context line added, only if the whole of both fits in `max`. The verdict is never cut for it. */
export function withContext(r: VerifyResult, text: string, max: number): string {
  const line = contextLine(r);
  return line && text.length + 1 + line.length <= max ? `${text} ${line}` : text;
}

export function archiveHint(text: string) {
  const r = matcher().rank(text, 1)[0];
  return r && r.score >= HINT_THRESHOLD ? { factCheckId: r.factCheck.id, claim: r.factCheck.claim, score: Math.round(r.score * 100) / 100 } : undefined;
}

export async function draftFor(itemId: string, reviewerId: string): Promise<DebunkDraft> {
  const d = db();
  const item = d.state.queue.find((q) => q.id === itemId);
  if (!item) throw new Error("queue item not found");
  const draft = await draftDebunk({ claim: item.text, lang: item.lang, region: item.region, evidence: relatedNotices(item.text) });
  item.draft = draft;
  audit(d, reviewerId, "draft.create", item.ticket, draft.generator);
  d.save();
  return draft;
}

export interface Approval {
  claim: string;
  rating: Rating;
  summary: Partial<Record<Lang, string>> & { en: string };
  reply?: string;
  sourceName?: string;
}

const RATINGS: Rating[] = ["false", "misleading", "missing-context", "true"];

function checkApproval(a: Approval): void {
  if (!a.claim?.trim() || !a.summary?.en?.trim()) throw new Error("claim and English summary are required");
  if (!RATINGS.includes(a.rating)) throw new Error("unknown rating");
}

/** The form compared when a second person approves: the same words, so nobody approves something other than what was proposed. */
function approvalKey(a: Approval): string {
  const t = (x?: string) => (x ?? "").trim();
  const summary = Object.entries(a.summary ?? {}).map(([k, v]) => [k, t(v)]).filter(([, v]) => v).sort();
  return JSON.stringify([t(a.claim).slice(0, 300), a.rating, summary, t(a.reply), t(a.sourceName)]);
}

/** Two-person rule: one person proposes a verdict; it waits for a different approver. A new proposal replaces the old one. */
export function proposeVerdict(itemId: string, by: string, a: Approval): VerdictProposal {
  const d = db();
  const item = d.state.queue.find((q) => q.id === itemId);
  if (!item) throw new Error("queue item not found");
  if (item.status !== "open") throw new Error("already handled");
  checkApproval(a);
  const p: VerdictProposal = { by, at: new Date().toISOString(), claim: a.claim, rating: a.rating, summary: a.summary, ...(a.reply ? { reply: a.reply } : {}), ...(a.sourceName ? { sourceName: a.sourceName } : {}) };
  const replaced = item.proposal;
  item.proposal = p;
  audit(d, by, "verdict.propose", item.ticket, `${a.rating}: ${a.claim.slice(0, 200)}${replaced ? " (replaces an earlier proposal)" : ""}`);
  d.save();
  return p;
}

/** The verdict waiting for a second person on this item, if any. */
export function proposalFor(itemId: string): VerdictProposal | undefined {
  return db().state.queue.find((q) => q.id === itemId)?.proposal;
}

/** True when `a` is word for word the proposal waiting on this item. */
export function sameAsProposal(itemId: string, a: Approval): boolean {
  const p = proposalFor(itemId);
  return Boolean(p && approvalKey(p) === approvalKey(a));
}

export function approve(itemId: string, reviewerId: string, a: Approval): FactCheck {
  const d = db();
  const item = d.state.queue.find((q) => q.id === itemId);
  if (!item) throw new Error("queue item not found");
  if (item.status !== "open") throw new Error("already handled");
  checkApproval(a);
  let proposedBy: string | undefined;
  if (twoPersonRule()) {
    proposedBy = requireSecondPerson(item.proposal?.by, reviewerId, "verdict");
    if (approvalKey(item.proposal!) !== approvalKey(a)) throw new TwoPersonError("two-person rule: this is not the verdict that was proposed. Propose your version instead, and a different approver approves it.");
  }
  const fc: FactCheck = {
    id: randomId("fc", 5),
    claim: a.claim.trim().slice(0, 300),
    variants: [{ lang: item.lang, text: item.text, ...((item as Hidden).hidden ? { hidden: (item as Hidden).hidden } : {}) }],
    rating: a.rating,
    summary: Object.fromEntries(Object.entries(a.summary).filter(([, v]) => v && v.trim())) as FactCheck["summary"],
    source: { name: a.sourceName?.trim() || "Tabbat fact-checker desk" },
    publishedAt: new Date().toISOString(),
    reviewerId,
    ...(proposedBy ? { proposedBy } : {}),
    origin: "queue",
    queueItemId: item.id,
  };
  d.state.factChecks.push(fc);
  item.status = "resolved";
  item.resolution = { factCheckId: fc.id, reviewerId, at: fc.publishedAt, ...(proposedBy ? { proposedBy } : {}) };
  delete item.proposal;
  audit(d, reviewerId, "verdict.publish", item.ticket, `${fc.rating}: ${fc.claim}`, proposedBy);

  // Approved debunk goes out on X: in every thread that asked, and once on the bot account.
  const reply = (a.reply?.trim() || fc.summary.en).slice(0, 280);
  for (const postId of item.xPostIds.filter((x) => !x.startsWith("live:"))) postBot(d, reply, postId, reviewerId);
  const liveIds = item.xPostIds.filter((x) => x.startsWith("live:")).map((x) => x.slice(5));
  if (liveIds.length) void postApprovedToLiveX(liveIds, reply, reviewerId);
  postBot(d, `Fact-check: “${fc.claim.slice(0, 120)}” is ${STRINGS.en.ratings[fc.rating]}. ${reply}`.slice(0, 280), undefined, reviewerId);
  d.save();
  matcherCache = undefined;
  return fc;
}

export function dismiss(itemId: string, reviewerId: string, note: string): void {
  const d = db();
  const item = d.state.queue.find((q) => q.id === itemId);
  if (!item) throw new Error("queue item not found");
  if (item.status !== "open") throw new Error("already handled");
  item.status = "dismissed";
  item.resolution = { reviewerId, at: new Date().toISOString(), note: note.slice(0, 200) };
  audit(d, reviewerId, "queue.dismiss", item.ticket, note);
  d.save();
}

/** Deletes reviewed or stale unverified messages after the retention period. */
export function purgeExpired(now = Date.now()): number {
  const d = db();
  const days = retentionDays();
  const cutoff = now - days * 86_400_000;
  const before = d.state.queue.length;
  d.state.queue = d.state.queue.filter((q) => Date.parse(q.lastSeenAt) >= cutoff);
  if (d.state.queue.length !== before) {
    audit(d, "system", "retention.purge", undefined, `${before - d.state.queue.length} items`);
    d.save();
  }
  return before - d.state.queue.length;
}

// ---------------------------------------------------------------------------
// Simulated X

function postBot(d: Db, text: string, replyTo: string | undefined, reviewerId?: string): XPost {
  const p: XPost = { id: randomId("x", 5), author: "Tabbat (test account)", handle: BOT_HANDLE, text, createdAt: new Date().toISOString(), replyTo, bot: true, synthetic: true, likes: 0, reposts: 0 };
  d.state.xPosts.push(p);
  audit(d, reviewerId ?? "bot", "x.post", p.id, replyTo ? `reply to ${replyTo}` : "post");
  return p;
}

export function xFeed(): XPost[] {
  return [...db().state.xPosts].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const MENTION_RE = new RegExp(`@${BOT_HANDLE}\\b`, "i");

/** The post without the mention and the usual question words. */
const withoutMention = (text: string) => text.replace(new RegExp(`@${BOT_HANDLE}\\b`, "gi"), " ").replace(/\b(?:is this (?:true|real|fake)|true or false|check this|abeg check|confirm)\b\??/gi, " ").trim();

/** Text Tabbat checks when someone mentions it: the post being replied to, or the mention post itself. */
export function mentionTarget(text: string, parentText?: string): string | null {
  if (parentText) return isBareCheckCode(withoutMention(parentText)) || isBrokenCode(withoutMention(parentText)) ? withoutMention(parentText) : parentText;
  const own = withoutMention(text);
  return own.length >= 15 || isBareCheckCode(own) || isBrokenCode(own) ? own : null;
}

/**
 * The link to a published fact-check's own article, or "" if there is none.
 * Real outlets ask for credit and a link (DUBAWA's terms do), so every short
 * reply that shows a public fact-check ends with this link.
 */
export function sourceLink(r: VerifyResult): string {
  const url = r.outcome === "factcheck" ? r.factCheck?.source.url : undefined;
  return url && /^https:\/\/[^\s"<>]+$/.test(url) ? url : "";
}

/** Text cut to `max` characters, with the fact-check's link kept whole at the end. */
export function withSourceLink(r: VerifyResult, text: string, max: number): string {
  const link = sourceLink(r);
  const room = link ? max - link.length - 1 : max;
  const cut = text.length <= room ? text : `${text.slice(0, room - 1)}…`;
  return link ? `${cut} ${link}` : cut;
}

/**
 * The public reply. Only proof (a signature or a published fact-check) or
 * "sent to fact-checkers". Never "false" on its own authority.
 * A fact-check reply ends with the outlet's link and fits in `max` characters.
 */
export function botReplyText(result: VerifyResult, subject = "post", max = 280): string {
  const S = STRINGS[result.lang];
  const L = LABELS[result.lang];
  let text: string;
  switch (result.outcome) {
    case "verified":
      text = `✅ ${S.verified.headline}. ${fill(L.xVerified, { issuer: result.message!.issuer.shortName, code: result.checkCode, until: result.lang === "en" ? result.message!.validUntil.slice(0, 10) : formatDate(result.message!.validUntil, result.lang) })}`;
      break;
    case "altered": {
      const { removed, added } = changedWords(result.diff ?? []);
      const cut = result.lang === "en" ? 70 : 60; // the words around the quotes are longer
      text = `⛔ ${S.altered.headline}. ${fill(L.xAltered, { issuer: result.message!.issuer.shortName, code: result.checkCode, subject, a: removed.join(" … ").slice(0, cut), b: added.join(" … ").slice(0, cut) })}`;
      break;
    }
    case "outdated":
      text = `⚠️ ${result.headline}. ${fill(L.xOutdated, { issuer: result.message!.issuer.shortName, code: result.checkCode, reason: result.lang === "en" ? result.outdatedReason : L[result.outdatedReason!] })}${result.current ? ` ${fill(L.xCurrent, { code: result.current.checkCode })}` : ""}`;
      break;
    case "factcheck":
      text = `🔎 ${S.factcheck.headline}: ${fill(L.xFactcheck, { source: result.factCheck!.source.name.replace(/\s*\(synthetic\)/, ""), rating: S.ratings[result.factCheck!.rating], summary: result.factCheck!.summary })}`;
      break;
    default:
      text = result.ticket
        ? `⏳ ${fill(L.xUnverified, { subject, ticket: result.ticket })}`
        : `⏳ ${result.body}`;
  }
  return result.outcome === "factcheck" ? withSourceLink(result, text, max) : text;
}

const HELP_REPLY = `Hi! Reply to any election post with @${BOT_HANDLE} and I will check it: signed official notice, altered copy, outdated notice, published fact-check, or sent to human fact-checkers.`;

/**
 * Creates a synthetic post. If it mentions @TabbatCheck, Tabbat answers in the
 * thread, like a Grok-style mention bot, but only with proof.
 */
export async function xCreatePost(
  text: string,
  opts: { replyTo?: string; author?: string; handle?: string } = {},
): Promise<{ post: XPost; reply?: XPost; result?: VerifyResult }> {
  if (text.trim().length > 280) throw new Error("a post can have up to 280 characters");
  const d = db();
  const parent = opts.replyTo ? d.state.xPosts.find((p) => p.id === opts.replyTo) : undefined;
  if (opts.replyTo && !parent) throw new Error("post not found");
  const post: XPost = {
    id: randomId("x", 5),
    author: opts.author ?? "Demo user (synthetic)",
    handle: opts.handle ?? "demo_user_sim",
    text: text.trim(),
    createdAt: new Date().toISOString(),
    replyTo: parent?.id,
    synthetic: true,
    likes: 0,
    reposts: 0,
  };
  d.state.xPosts.push(post);
  d.save();
  if (!MENTION_RE.test(post.text)) return { post };

  // A mention under Tabbat's own reply means "check the original post" again.
  let target = parent;
  // Walk up past Tabbat's replies and other mention-only posts to the post being asked about.
  // A reply with only a code is also a question about the post above it; a new post with only a code is not.
  const isAsk = (p: XPost) => p.bot || (MENTION_RE.test(p.text) && (!mentionTarget(p.text) || Boolean(p.replyTo && (isBareCheckCode(withoutMention(p.text)) || isBrokenCode(withoutMention(p.text))))));
  while (target && isAsk(target) && target.replyTo) target = d.state.xPosts.find((p) => p.id === target!.replyTo);
  const toCheck = mentionTarget(post.text, target && !isAsk(target) ? target.text : undefined);
  if (!toCheck) {
    const reply = postBot(d, HELP_REPLY, post.id);
    d.save();
    return { post, reply };
  }
  const result = await verify(toCheck, { channel: "x", xPostId: target && !isAsk(target) ? target.id : post.id });
  const reply = postBot(d, botReplyText(result).slice(0, 280), post.id);
  d.save();
  return { post, reply, result };
}

/** Shortcut used by the "Ask @TabbatCheck" button: posts the mention reply for you. */
export async function xTagToCheck(postId: string): Promise<{ ask: XPost; reply: XPost; result: VerifyResult }> {
  const post = db().state.xPosts.find((p) => p.id === postId);
  if (!post) throw new Error("post not found");
  if (post.bot) throw new Error("Tabbat does not check its own posts");
  const r = await xCreatePost(`@${BOT_HANDLE} is this true?`, { replyTo: postId, author: "Concerned voter (synthetic)", handle: "voter_sim" });
  return { ask: r.post, reply: r.reply!, result: r.result! };
}

// ---------------------------------------------------------------------------
// Transparency

export const MIN_GROUP = 5;

export function transparency() {
  const d = db();
  const byOutcome: Record<string, number> = {};
  const byChannel: Record<string, number> = {};
  const byLang: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.state.metrics)) {
    const [o, c, l] = k.split("|");
    byOutcome[o] = (byOutcome[o] ?? 0) + v;
    byChannel[c] = (byChannel[c] ?? 0) + v;
    byLang[l] = (byLang[l] ?? 0) + v;
  }
  // One choice of shown numbers, shared with Ask Tabbat, so no mix of the two pages gives a small group away.
  const f = safeCounts(d.state.metrics, MIN_GROUP);
  const shown = (keys: string[], at: (k: string) => number | null) => Object.fromEntries(keys.map((k) => [k, at(k)]).filter(([, v]) => v !== null)) as Record<string, number>;
  const total = f(ANY, ANY, ANY);
  const idx = index();
  const verdicts = d.state.factChecks.filter((f) => f.origin === "queue");
  return {
    checks: {
      byOutcome: shown(Object.keys(byOutcome), (o) => f(o, ANY, ANY)),
      byChannel: shown(Object.keys(byChannel), (c) => f(ANY, c, ANY)),
      byLang: shown(Object.keys(byLang), (l) => f(ANY, ANY, l)),
      total: total ?? 0,
      totalHidden: total === null,
    },
    registry: { entries: idx.length, issuers: idx.issuers.size, messages: idx.messages.size, head: idx.headHash },
    queue: { open: d.state.queue.filter((q) => q.status === "open").length, resolved: d.state.queue.filter((q) => q.status === "resolved").length, dismissed: d.state.queue.filter((q) => q.status === "dismissed").length },
    verdicts: verdicts.length,
    factChecks: d.state.factChecks.length,
    triageModel: triageModel(),
    minGroup: MIN_GROUP,
  };
}

export function auditLog(limit = 100) {
  return db().state.audit.slice(-limit).reverse();
}

export function chainReport() {
  return verifyChain(db().state.registry);
}

export function issuersPublic() {
  return [...index().issuers.values()];
}

// ---------------------------------------------------------------------------
// Evaluation summary and model status (for the dashboard)

import { existsSync as _exists, readFileSync as _read } from "node:fs";
import _path from "node:path";
import { llmConfig, llmHealth } from "./llm";

export interface EvaluationSummary {
  generatedAt: string;
  normalisation: number;
  altered: { detection: number; falseVerified: number; falseAltered: number; n: number };
  matching: { threshold: number; precision: number; recall: number; perLang: { lang: Lang; precision: number; recall: number; n: number }[] };
  triage: { topShare: number; baseRate: number; reviewed: number; randomReviewed: number };
  language?: { accuracy: number; certainAccuracy: number; asked: number; n: number };
  planner?: { accuracy: number; engine: string; n: number };
  /** Results on data that did not choose the threshold (docs/evaluation-claims.json and evaluation-final2.json). */
  fresh?: { organisers: { claims: number; answered: number; close: number; reads?: { tabbat: number; keyword: number } }; heldOut: { n: number; precision: number; recall: number; answered: number; positives: number; date: string; runs: number } };
  /** The sealed triage set (docs/evaluation-triage.json) and the organisers' claims re-run (evaluation-triage-organisers.json): reads to find 80% of harmful messages. */
  triageSealed?: { n: number; harmful: number; runs: number; tabbat: number; keyword: number; random: number; before: number; organisers?: { tabbat: number; keyword: number } };
}

/**
 * Never shows the tuning-set result without the weaker, fresh one.
 * The headline uses the fourth sealed set (evaluation-final4.json), run once: what the voter is shown. Older sealed sets
 * were re-run after the matcher changed, so they are no longer clean tests.
 */
function freshResults(): EvaluationSummary["fresh"] {
  try {
    const j = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-claims.json"), "utf8"));
    const final = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-final4.json"), "utf8"));
    const o = j.organiserClaims, m = final.matching.systems[0];
    // Messages read to find 80% of the claims labelled false: Tabbat's triage against a plain keyword list.
    const r = (o.reads as { t: string; tabbat: number; keyword: number }[] | undefined)?.find((x) => x.t === "isFalse");
    const reads = r ? { tabbat: Math.round(r.tabbat), keyword: Math.round(r.keyword) } : undefined;
    return { organisers: { claims: o.n, answered: o.answered, close: o.close, reads }, heldOut: { n: m.n, precision: m.precision, recall: m.recall, answered: m.tp + m.fp, positives: m.tp + m.fn, date: String(final.generatedAt).slice(0, 10), runs: final.runs } };
  } catch {
    return undefined;
  }
}

function triageResults(): EvaluationSummary["triageSealed"] {
  try {
    const j = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-triage.json"), "utf8"));
    if (!j.finalSet) return undefined;
    const at80 = (k: string) => Math.round(j.overall.find((s: { key: string }) => s.key === k).reads.find((x: { p: number }) => x.p === 0.8).reads);
    let organisers: { tabbat: number; keyword: number } | undefined;
    try {
      const o = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-triage-organisers.json"), "utf8")).readsTo80[0];
      organisers = { tabbat: Math.round(o.newRanker), keyword: Math.round(o.keyword) };
    } catch {}
    return { n: j.n, harmful: j.harmful, runs: j.runs, tabbat: at80("after"), keyword: at80("kw"), random: at80("random"), before: at80("before"), organisers };
  } catch {
    return undefined;
  }
}

export function evaluationSummary(): EvaluationSummary | null {
  const f = _path.join(process.cwd(), "docs", "evaluation.json");
  try {
    return _exists(f) ? { ...(JSON.parse(_read(f, "utf8")) as EvaluationSummary), fresh: freshResults(), triageSealed: triageResults() } : null;
  } catch {
    return null;
  }
}

let llmStatus: { ready: boolean; model?: string; checkedAt: number } = { ready: false, checkedAt: 0 };

export async function refreshLlmStatus(): Promise<void> {
  if (Date.now() - llmStatus.checkedAt < 30_000) return;
  const h = await llmHealth();
  llmStatus = { ready: h.ready, model: h.model ?? llmConfig().model, checkedAt: Date.now() };
}

export function llmStatusCached() {
  return llmStatus;
}

// ---------------------------------------------------------------------------
// Used by monitoring

export function logAudit(actor: string, action: string, ref?: string, detail?: string, proposer?: string): void {
  const d = db();
  audit(d, actor, action, ref, detail, proposer);
  d.save();
}

/** Publishes a fact-check written outside the queue (from monitoring). */
export function publishFactCheck(reviewerId: string, a: { claim: string; rating: Rating; summaryEn: string; lang: Lang; variants: string[]; sourceName?: string; reply?: string }, proposedBy?: string): FactCheck {
  if (twoPersonRule()) requireSecondPerson(proposedBy, reviewerId, "fact-check");
  const d = db();
  if (!a.claim.trim() || !a.summaryEn.trim()) throw new Error("claim and summary are required");
  const fc: FactCheck = {
    id: randomId("fc", 5),
    claim: a.claim.trim().slice(0, 300),
    variants: a.variants.slice(0, 8).map((text) => ({ lang: a.lang, text: redact(text).slice(0, 600) })),
    rating: a.rating,
    summary: { en: a.summaryEn.trim().slice(0, 1200) },
    source: { name: a.sourceName?.trim() || "Tabbat monitoring desk" },
    publishedAt: new Date().toISOString(),
    reviewerId,
    ...(proposedBy ? { proposedBy } : {}),
    origin: "queue",
  };
  d.state.factChecks.push(fc);
  audit(d, reviewerId, "verdict.publish", fc.id, `monitoring · ${fc.rating}: ${fc.claim}`, proposedBy);
  if (a.reply) postBot(d, `Fact-check: “${fc.claim.slice(0, 120)}” is ${STRINGS.en.ratings[fc.rating]}. ${a.reply}`.slice(0, 280), undefined, reviewerId);
  d.save();
  matcherCache = undefined;
  return fc;
}

/** Posts an approved reply in the simulated X feed (sample posts) and returns how many went out. */
export function simulatedXReply(text: string, reviewerId: string): void {
  const d = db();
  postBot(d, text.slice(0, 280), undefined, reviewerId);
  d.save();
}

/** The signed notice with this check code, if any. */
export function noticeByCode(code: string): PublicMessage | undefined {
  const idx = index();
  const m = idx.byCode.get(code);
  return m ? toPublic(m, idx) : undefined;
}
