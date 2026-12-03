/**
 * Tabbat service: the three-layer pipeline and every state-changing operation.
 * API routes and scripts call into this module only.
 */
import { generateEd25519, randomId, sha256Hex, shortCode, type KeyPair } from "./crypto";
import { draftDebunk } from "./debunk";
import { LABELS, STRINGS, fill, formatDate } from "./i18n";
import { identifyLanguage } from "./langid";
import { ClaimMatcher, HINT_THRESHOLD, embeddingMatch } from "./matcher";
import { allCheckCodes, exactForm, extractCheckCode, isBareCheckCode, isHarmlessCopy, normalize } from "./normalize";
import {
  allocateCheckCode,
  buildIndex,
  currentVersion,
  makeEntry,
  messageStatus,
  toPublic,
  verifyChain,
  type RegistryIndex,
  type SignRequest,
} from "./registry";
import { SEED_FACTCHECKS, SEED_ISSUERS, SEED_MESSAGES, SEED_X_POSTS } from "./seed-data";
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
  VerifyResult,
  XPost,
} from "./types";

/** Near-duplicate score at or above which a message is treated as an altered copy. Set by scripts/eval.ts. */
export const ALTERED_THRESHOLD = 0.5;
/** Queue items this similar are the same claim (one ticket, copies counted). */
export const CLUSTER_THRESHOLD = 0.55;
export const BOT_HANDLE = "TabbatCheck";

// ---------------------------------------------------------------------------
// Bootstrapping

let indexCache: { length: number; idx: RegistryIndex } | undefined;
let matcherCache: { n: number; m: ClaimMatcher } | undefined;

export function db(): Db {
  const d = loadDb(generateEd25519);
  if (d.state.registry.length === 0) seed(d);
  return d;
}

export function index(): RegistryIndex {
  const d = db();
  if (!indexCache || indexCache.length !== d.state.registry.length) {
    indexCache = { length: d.state.registry.length, idx: buildIndex(d.state.registry) };
  }
  return indexCache.idx;
}

function matcher(): ClaimMatcher {
  const d = db();
  if (!matcherCache || matcherCache.n !== d.state.factChecks.length) {
    matcherCache = { n: d.state.factChecks.length, m: new ClaimMatcher(d.state.factChecks) };
  }
  return matcherCache.m;
}

function append(d: Db, type: EntryType, actor: string, key: KeyPair, body: Record<string, unknown>, ts?: string) {
  const prev = d.state.registry[d.state.registry.length - 1];
  const e = makeEntry(prev, type, actor, key, body, ts);
  d.state.registry.push(e);
  return e;
}

function audit(d: Db, actor: string, action: string, ref?: string, detail?: string) {
  d.state.audit.push({ at: new Date().toISOString(), actor, action, ref, detail });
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
  d.state.factChecks.push(...SEED_FACTCHECKS);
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
  if (indexCache && indexCache.length === d.state.registry.length) return indexCache.idx;
  const idx = buildIndex(d.state.registry);
  indexCache = { length: d.state.registry.length, idx };
  return idx;
}

// ---------------------------------------------------------------------------
// Issuer operations

function signInternal(d: Db, issuerId: string, req: SignRequest, ts?: string): SignedMessage {
  const idx = buildIndexFrom(d);
  if (!idx.issuers.has(issuerId)) throw new Error("unknown issuer");
  const text = req.text.trim();
  if (text.length < 20) throw new Error("message too short to sign");
  if (text.length > 1500) throw new Error("message too long; broadcasts must fit a few SMS");
  if (!(new Date(req.validUntil) > new Date(req.validFrom))) throw new Error("validity window is empty");
  const fingerprint = sha256Hex(normalize(text));
  // A correction may differ only in a day name, so compare the strict form, not just the fingerprint.
  const existing = [...idx.messages.values()].find((m) => m.fingerprint === fingerprint && exactForm(m.text) === exactForm(text));
  if (existing) throw new Error(`this exact text is already signed as ${existing.checkCode}`);
  if (req.supersedes) {
    const old = idx.messages.get(req.supersedes);
    if (!old || old.issuerId !== issuerId) throw new Error("can only supersede your own messages");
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

export function signMessage(issuerId: string, req: SignRequest): PublicMessage {
  const d = db();
  const m = signInternal(d, issuerId, req);
  audit(d, issuerId, "message.sign", m.checkCode, req.title);
  d.save();
  return toPublic(m, index());
}

export function revokeMessage(issuerId: string, messageId: string, reason: string): PublicMessage {
  const d = db();
  const idx = index();
  const m = idx.messages.get(messageId);
  if (!m || m.issuerId !== issuerId) throw new Error("message not found for this issuer");
  if (m.revoked) throw new Error("already revoked");
  append(d, "message.revoke", issuerId, activeKey(d, issuerId), { messageId, reason: reason.trim().slice(0, 300) || "Withdrawn by issuer" });
  audit(d, issuerId, "message.revoke", m.checkCode, reason);
  d.save();
  return toPublic(index().messages.get(messageId)!, index());
}

/** Operator action: replace an issuer's key. Old messages stay valid; revoke instead if compromised. */
export function rotateKey(issuerId: string, compromised = false): { keyId: string } {
  const d = db();
  const old = activeKey(d, issuerId);
  const k = generateEd25519();
  d.keys.issuers[issuerId].push(k);
  append(d, "key.rotate", "registry", d.keys.operator, { issuerId, oldKeyId: old.keyId, newKeyId: k.keyId, publicKey: k.publicKey });
  if (compromised) append(d, "key.revoke", "registry", d.keys.operator, { issuerId, keyId: old.keyId, reason: "reported compromised" });
  audit(d, "registry", compromised ? "key.revoke" : "key.rotate", issuerId, old.keyId);
  d.save();
  return { keyId: k.keyId };
}

export function issuerMessages(issuerId: string): PublicMessage[] {
  const idx = index();
  return [...idx.messages.values()].filter((m) => m.issuerId === issuerId).sort((a, b) => b.seq - a.seq).map((m) => toPublic(m, idx));
}

// ---------------------------------------------------------------------------
// The pipeline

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
    return {
      outcome: "verified",
      lang,
      headline: S.verified.headline,
      body: fill(S.verified.body, vars),
      short: `✅ ${S.verified.headline}: ${p.issuer.shortName}, ${p.checkCode}. ${fill(S.verified.body, vars)}`,
      checkCode: p.checkCode,
      message: p,
      trace,
      disclaimer: S.disclaimer,
      ...extra,
    };
  }
  const cur = currentVersion(m, idx);
  const body = fill(S.outdated.body, { ...vars, reason: statusReason(p, lang) });
  return {
    outcome: "outdated",
    lang,
    headline: S.outdated.headline,
    body,
    short: `⚠️ ${S.outdated.headline}: ${body}${cur ? ` → ${cur.checkCode}` : ""}`,
    checkCode: p.checkCode,
    message: p,
    current: cur ? toPublic(cur, idx) : undefined,
    outdatedReason: p.status as VerifyResult["outdatedReason"],
    trace,
    disclaimer: S.disclaimer,
    ...extra,
  };
}

export async function verify(rawText: string, opts: VerifyOptions): Promise<VerifyResult> {
  const text = rawText.slice(0, 4000);
  const guess = identifyLanguage(text);
  const lang: Lang = opts.lang ?? guess.lang;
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
    if (opts.rerender) return r;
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

  const norm = normalize(text);
  const fp = sha256Hex(norm);
  // Two notices may share a fingerprint (a correction that only fixes a day name), so look at each.
  const found = [...idx.messages.values()].filter((m) => m.fingerprint === fp);
  // Words past the limit are never read, so such a message cannot be called official.
  const cutOff = rawText.trimEnd().length > text.length;
  const exact = cutOff ? undefined : found.find((m) => isHarmlessCopy(m.text, rawText, m.checkCode));
  step(1, L.tExact, exact ? fill(L.tExactFound, { code: exact.checkCode }) : found.length ? fill(L.tNearly, { code: found[0].checkCode }) : L.tExactNone);
  if (exact) return finish(provenAnswer(exact, idx, lang, trace));

  const codeMsg = code ? idx.byCode.get(code) : undefined;
  const near = idx.near.query(norm, ALTERED_THRESHOLD);
  step(1, L.tNear, near.length ? fill(L.tNearFound, { code: near[0].item.checkCode }) : L.tNearNone);
  const candidate = found[0] ?? near[0]?.item ?? (codeMsg && idx.near.query(norm, 0.25).find((x) => x.item.messageId === codeMsg.messageId)?.item);
  if (candidate) {
    const diff = wordDiff(candidate.text, cutOff ? rawText.slice(0, 4000).trimEnd() + " " + rawText.slice(4000).trim().slice(0, 500) : text);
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
  const ranked = matcher().rank(text, 3);
  const emb = await embeddingMatch(text, db().state.factChecks);
  let best = ranked[0];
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
  if (best?.same) {
    const fc = best.factCheck;
    const summary = fc.summary[lang] ?? fc.summary.en;
    const body = fill(S.factcheck.body, { source: fc.source.name.replace(/\s*\(synthetic\)/, ""), date: formatDate(fc.publishedAt, lang), rating: S.ratings[fc.rating], summary });
    return finish({
      outcome: "factcheck",
      lang,
      headline: S.factcheck.headline,
      body: body + claimNote,
      short: `🔎 ${S.factcheck.headline}: ${body}`,
      factCheck: { id: fc.id, claim: fc.claim, rating: fc.rating, summary, source: fc.source, publishedAt: fc.publishedAt, score: Math.round(best.score * 100) / 100 },
      claimedIssuer: claimed,
      trace,
      disclaimer: S.disclaimer,
    });
  }
  step(2, L.tAbstain, L.tAbstainWhy);

  // ---- Layer 3: triage to humans --------------------------------------------
  let ticket = opts.rerender?.ticket ?? "TQ-PREVIEW";
  let triage = triageScore(extractFeatures(text, [opts.channel], 1));
  if (opts.rerender) {
    step(3, L.tAlready, ticket);
  } else if (opts.enqueue !== false) {
    const item = enqueue(text, lang, opts.channel, opts.xPostId);
    ticket = item.ticket;
    triage = { score: item.score, reasons: item.reasons, floor: false };
    step(3, L.tQueued, fill(item.copies === 1 ? L.tQueuedCopy : L.tQueuedCopies, { ticket, score: item.score.toFixed(2), n: String(item.copies) }));
  } else step(3, L.tPreview, fill(L.tRisk, { score: triage.score.toFixed(2) }));
  const body = fill(S.unverified.body, { ticket }) + claimNote;
  return finish({
    outcome: "unverified",
    lang,
    headline: S.unverified.headline,
    body,
    short: `⏳ ${S.unverified.headline}. ${body}`,
    ticket,
    claimedIssuer: claimed,
    triage: { score: triage.score, reasons: triage.reasons },
    trace,
    disclaimer: S.disclaimer,
  });
}

// ---------------------------------------------------------------------------
// Queue

/** Strip sender details before anything is stored. */
export function redact(text: string): string {
  return text
    .replace(/(?:\+?234[\s.-]?|0)[789][01]\d[\s.-]?\d{3}[\s.-]?\d{4}\b/g, "[phone]")
    .replace(/\b(?:t\.me|wa\.me|x\.com|twitter\.com)\/\S+/gi, "[link]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/(^|\s)@\w{2,}/g, "$1[handle]")
    .replace(/\b\d{11}\b/g, "[number]");
}

function enqueue(text: string, lang: Lang, channel: Channel, xPostId?: string): QueueItem {
  const d = db();
  const clean = redact(text).trim();
  const now = new Date().toISOString();
  const open = d.state.queue.filter((q) => q.status === "open");
  let item = open
    .map((q) => ({ q, s: ClaimMatcher.similarity(q.text, clean) }))
    .filter((x) => x.s >= CLUSTER_THRESHOLD)
    .sort((a, b) => b.s - a.s)[0]?.q;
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

export function ticketStatus(ticket: string, lang: Lang = "en"): { found: boolean; status?: QueueItem["status"]; answer?: VerifyResult["factCheck"]; text?: string } {
  const item = db().state.queue.find((q) => q.ticket.toUpperCase() === ticket.trim().toUpperCase());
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
  return db().state.queue.find((q) => q.ticket.toUpperCase() === ticket.trim().toUpperCase())?.lang ?? "en";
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

export function approve(itemId: string, reviewerId: string, a: Approval): FactCheck {
  const d = db();
  const item = d.state.queue.find((q) => q.id === itemId);
  if (!item) throw new Error("queue item not found");
  if (item.status !== "open") throw new Error("already handled");
  if (!a.claim?.trim() || !a.summary?.en?.trim()) throw new Error("claim and English summary are required");
  if (!RATINGS.includes(a.rating)) throw new Error("unknown rating");
  const fc: FactCheck = {
    id: randomId("fc", 5),
    claim: a.claim.trim().slice(0, 300),
    variants: [{ lang: item.lang, text: item.text }],
    rating: a.rating,
    summary: Object.fromEntries(Object.entries(a.summary).filter(([, v]) => v && v.trim())) as FactCheck["summary"],
    source: { name: a.sourceName?.trim() || "Tabbat fact-checker desk" },
    publishedAt: new Date().toISOString(),
    reviewerId,
    origin: "queue",
    queueItemId: item.id,
  };
  d.state.factChecks.push(fc);
  item.status = "resolved";
  item.resolution = { factCheckId: fc.id, reviewerId, at: fc.publishedAt };
  audit(d, reviewerId, "verdict.publish", item.ticket, `${fc.rating}: ${fc.claim}`);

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
  if (parentText) return isBareCheckCode(withoutMention(parentText)) ? withoutMention(parentText) : parentText;
  const own = withoutMention(text);
  return own.length >= 15 || isBareCheckCode(own) ? own : null;
}

/**
 * The public reply. Only proof (a signature or a published fact-check) or
 * "sent to fact-checkers". Never "false" on its own authority.
 */
export function botReplyText(result: VerifyResult, subject = "post"): string {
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
      text = `⚠️ ${S.outdated.headline}. ${fill(L.xOutdated, { issuer: result.message!.issuer.shortName, code: result.checkCode, reason: result.lang === "en" ? result.outdatedReason : L[result.outdatedReason!] })}${result.current ? ` ${fill(L.xCurrent, { code: result.current.checkCode })}` : ""}`;
      break;
    case "factcheck":
      text = `🔎 ${S.factcheck.headline}: ${fill(L.xFactcheck, { source: result.factCheck!.source.name.replace(/\s*\(synthetic\)/, ""), rating: S.ratings[result.factCheck!.rating], summary: result.factCheck!.summary })}`;
      break;
    default:
      text = result.ticket
        ? `⏳ ${fill(L.xUnverified, { subject, ticket: result.ticket })}`
        : `⏳ ${result.body}`;
  }
  return text;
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
  const d = db();
  const parent = opts.replyTo ? d.state.xPosts.find((p) => p.id === opts.replyTo) : undefined;
  if (opts.replyTo && !parent) throw new Error("post not found");
  const post: XPost = {
    id: randomId("x", 5),
    author: opts.author ?? "Demo user (synthetic)",
    handle: opts.handle ?? "demo_user_sim",
    text: text.slice(0, 280),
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
  const isAsk = (p: XPost) => p.bot || (MENTION_RE.test(p.text) && (!mentionTarget(p.text) || Boolean(p.replyTo && isBareCheckCode(withoutMention(p.text)))));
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
  const suppress = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v >= MIN_GROUP ? v : null]));
  const idx = index();
  const verdicts = d.state.factChecks.filter((f) => f.origin === "queue");
  return {
    checks: { byOutcome: suppress(byOutcome), byChannel: suppress(byChannel), byLang: suppress(byLang), total: Object.values(byOutcome).reduce((a, b) => a + b, 0) },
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
  /** Results on data that did not choose the threshold (docs/evaluation-claims.json and evaluation-final.json). */
  fresh?: { organisers: { claims: number; answered: number; close: number }; heldOut: { n: number; precision: number; recall: number; answered: number; positives: number } };
}

/** Never shows the tuning-set result without the weaker, fresh one. */
function freshResults(): EvaluationSummary["fresh"] {
  try {
    const j = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-claims.json"), "utf8"));
    const final = JSON.parse(_read(_path.join(process.cwd(), "docs", "evaluation-final.json"), "utf8"));
    const o = j.organiserClaims, m = final.matching.systems[0];
    return { organisers: { claims: o.n, answered: o.answered, close: o.close }, heldOut: { n: m.n, precision: m.precision, recall: m.recall, answered: m.tp + m.fp, positives: m.tp + m.fn } };
  } catch {
    return undefined;
  }
}

export function evaluationSummary(): EvaluationSummary | null {
  const f = _path.join(process.cwd(), "docs", "evaluation.json");
  try {
    return _exists(f) ? { ...(JSON.parse(_read(f, "utf8")) as EvaluationSummary), fresh: freshResults() } : null;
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

export function logAudit(actor: string, action: string, ref?: string, detail?: string): void {
  const d = db();
  audit(d, actor, action, ref, detail);
  d.save();
}

/** Publishes a fact-check written outside the queue (from monitoring). */
export function publishFactCheck(reviewerId: string, a: { claim: string; rating: Rating; summaryEn: string; lang: Lang; variants: string[]; sourceName?: string; reply?: string }): FactCheck {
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
    origin: "queue",
  };
  d.state.factChecks.push(fc);
  audit(d, reviewerId, "verdict.publish", fc.id, `monitoring · ${fc.rating}: ${fc.claim}`);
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
