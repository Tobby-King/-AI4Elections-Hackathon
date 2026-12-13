import type { DiffOp } from "./similarity";

export type Lang = "en" | "pcm" | "ha" | "yo" | "ig";
export const LANGS: Lang[] = ["en", "pcm", "ha", "yo", "ig"];
export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  pcm: "Pidgin",
  ha: "Hausa",
  yo: "Yorùbá",
  ig: "Igbo",
};

export type Channel = "web" | "whatsapp" | "telegram" | "sms" | "ussd" | "x" | "api";

// ---------------------------------------------------------------------------
// Registry

export type EntryType =
  | "registry.genesis"
  | "issuer.register"
  | "key.rotate"
  | "key.revoke"
  | "message.sign"
  | "message.revoke";

export interface RegistryEntry {
  seq: number;
  ts: string;
  type: EntryType;
  /** "registry" for operator entries, otherwise an issuer id. */
  actor: string;
  keyId: string;
  body: Record<string, unknown>;
  prevHash: string;
  /** Ed25519 signature over canonicalJson({seq, ts, type, actor, keyId, body, prevHash}). */
  sig: string;
  /** sha256(canonical bytes + "." + sig). */
  hash: string;
}

export interface IssuerKey {
  keyId: string;
  publicKey: string;
  status: "active" | "rotated" | "revoked";
  addedAt: string;
}

export interface Issuer {
  id: string;
  name: string;
  shortName: string;
  role: "electoral-body" | "observer" | "newsroom" | "party" | "security";
  /** Names a message might use to claim this issuer. */
  aliases: string[];
  keys: IssuerKey[];
  registeredAt: string;
}

export type MessageStatus = "current" | "expired" | "superseded" | "revoked" | "not-yet-valid";

export interface SignedMessage {
  messageId: string;
  checkCode: string;
  fingerprint: string;
  issuerId: string;
  keyId: string;
  title: string;
  text: string;
  lang: Lang;
  validFrom: string;
  validUntil: string;
  supersedes?: string;
  supersededBy?: string;
  revoked?: { at: string; reason: string };
  signedAt: string;
  seq: number;
}

// ---------------------------------------------------------------------------
// Fact-checks, queue, social

export type Rating = "false" | "misleading" | "missing-context" | "true";

export interface FactCheck {
  id: string;
  claim: string;
  variants: { lang: Lang; text: string }[];
  rating: Rating;
  summary: Partial<Record<Lang, string>> & { en: string };
  /** label: the verdict in the outlet's own words, kept beside Tabbat's rating. */
  source: { name: string; url?: string; label?: string };
  publishedAt: string;
  reviewerId: string;
  /** With the two-person rule: who proposed it. reviewerId is the different person who approved it. */
  proposedBy?: string;
  /** seed: invented demo data. public: a real outlet's published check. queue: approved by a Tabbat reviewer. */
  origin: "seed" | "public" | "queue";
  queueItemId?: string;
  /** Languages whose summary is an AI draft no native speaker has checked. The answer card says so. */
  draftLangs?: Lang[];
}

export interface TriageFeatures {
  logistics: number;
  urgency: number;
  claimsIssuer: number;
  hasDate: number;
  hasLink: number;
  channelReach: number;
  spread: number;
  /** Added with the two-stage ranker (12 Dec 2026). Items saved earlier lack them; they count as 0. */
  keyword?: number;
  stayAway?: number;
  threat?: number;
  scam?: number;
  fakeMethod?: number;
  rule?: number;
  officialForm?: number;
  denial?: number;
  question?: number;
  asAnnounced?: number;
}

export interface DebunkDraft {
  claim: string;
  evidence: { label: string; checkCode?: string; text: string }[];
  rating: Rating;
  reply: Partial<Record<Lang, string>>;
  summaryEn: string;
  generator: "tabbat-model" | "claude" | "template";
  createdAt: string;
}

export interface QueueItem {
  id: string;
  ticket: string;
  /** Message text with phone numbers, emails and handles redacted. */
  text: string;
  lang: Lang;
  channels: Channel[];
  createdAt: string;
  lastSeenAt: string;
  copies: number;
  sightings: string[];
  region?: string;
  claimedIssuer?: string;
  score: number;
  features: TriageFeatures;
  reasons: string[];
  status: "open" | "resolved" | "dismissed";
  resolution?: { factCheckId?: string; reviewerId: string; at: string; note?: string; proposedBy?: string };
  draft?: DebunkDraft;
  /** With the two-person rule: a verdict one person proposed, waiting for a different approver. */
  proposal?: VerdictProposal;
  xPostIds: string[];
}

export interface XPost {
  id: string;
  author: string;
  handle: string;
  text: string;
  createdAt: string;
  replyTo?: string;
  bot?: boolean;
  synthetic: true;
  likes: number;
  reposts: number;
}

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  ref?: string;
  detail?: string;
  /** With the two-person rule: the person who proposed what `actor` approved. */
  proposer?: string;
}

/** A verdict waiting for a second person (see two-person.ts). */
export interface VerdictProposal {
  by: string;
  at: string;
  claim: string;
  rating: Rating;
  summary: Partial<Record<Lang, string>> & { en: string };
  reply?: string;
  sourceName?: string;
}

// ---------------------------------------------------------------------------
// Verification result

export type Outcome = "verified" | "altered" | "outdated" | "factcheck" | "unverified";

export interface TraceStep {
  layer: 1 | 2 | 3;
  step: string;
  result: string;
  ms: number;
}

export interface PublicMessage {
  messageId: string;
  checkCode: string;
  issuer: { id: string; name: string; shortName: string };
  title: string;
  text: string;
  validFrom: string;
  validUntil: string;
  signedAt: string;
  status: MessageStatus;
  seq: number;
}

export interface VerifyResult {
  outcome: Outcome;
  lang: Lang;
  /** How the answer language was chosen. `certain: false` means the app should offer a choice. */
  detected: { lang: Lang; confidence: number; certain: boolean; chosen: boolean };
  headline: string;
  body: string;
  /** Plain one-line answer for SMS / USSD / X. */
  short: string;
  checkCode?: string;
  message?: PublicMessage;
  current?: PublicMessage;
  outdatedReason?: "expired" | "superseded" | "revoked" | "not-yet-valid";
  diff?: DiffOp[];
  similarity?: number;
  factCheck?: { id: string; claim: string; rating: Rating; summary: string; source: { name: string; url?: string; label?: string }; publishedAt: string; score: number; draftTranslation?: boolean };
  ticket?: string;
  claimedIssuer?: string;
  triage?: { score: number; reasons: string[] };
  /**
   * Only with "unverified" after claim matching: current signed notices on the
   * same topic (related-notice.ts). Context, not a verdict about the message.
   */
  context?: { topic: string; score: number; notices: PublicMessage[] };
  trace: TraceStep[];
  disclaimer: string;
}
