/**
 * Live X (Twitter) connector for @TabbatCheck. OFF unless X_LIVE_ENABLED=true.
 *
 * Works like a Grok-style mention bot: someone replies "@TabbatCheck is this
 * true?" under a post; Tabbat checks the post being replied to and answers in
 * the thread. Unlike a chat bot, it only ever posts proof (a signature or a
 * published fact-check) or "sent to fact-checkers". Approved debunks from the
 * fact-checker console are posted under every live post that asked.
 *
 * Hackathon safety: by default it only answers mentions from accounts listed
 * in X_LIVE_ALLOWED_AUTHOR_IDS (the team's test accounts posting labelled
 * synthetic messages). X_LIVE_OPEN=true removes that limit; do not set it
 * during the hackathon.
 *
 * Auth: OAuth 1.0a user context (consumer key/secret + the bot account's
 * access token/secret). Reading mentions needs a paid X API tier.
 */
import { problemReply } from "./channels";
import { createHmac, randomBytes } from "node:crypto";
import { LABELS, fill } from "./i18n";
import { extractCheckCode, isBareCheckCode, looksLikeCheckCode } from "./normalize";
import type { Lang } from "./types";
import { botReplyText, db, verify, BOT_HANDLE } from "./tabbat";

const API = process.env.X_API_BASE ?? "https://api.x.com/2";

export interface XLiveState {
  sinceId?: string;
  lastPollAt?: string;
  lastError?: string;
  handled: string[];
  replies: number;
}

const REQUIRED = ["X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_TOKEN_SECRET", "X_BOT_USER_ID"] as const;

export function xLiveConfig() {
  const missing = REQUIRED.filter((k) => !process.env[k]);
  const allowed = (process.env.X_LIVE_ALLOWED_AUTHOR_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const open = process.env.X_LIVE_OPEN === "true";
  const enabled = process.env.X_LIVE_ENABLED === "true";
  const problems = [...missing.map((m) => `${m} is not set`)];
  if (!open && allowed.length === 0) problems.push("X_LIVE_ALLOWED_AUTHOR_IDS is empty (or set X_LIVE_OPEN=true after the hackathon)");
  if (!process.env.X_POLL_SECRET) problems.push("X_POLL_SECRET is not set");
  return { enabled, ready: enabled && problems.length === 0, problems, allowed, open, botUserId: process.env.X_BOT_USER_ID };
}

function state(): XLiveState {
  const s = db().state as unknown as { xLive?: XLiveState };
  return (s.xLive ??= { handled: [], replies: 0 });
}

// ---------------------------------------------------------------------------
// OAuth 1.0a (RFC 5849), HMAC-SHA1

export function pct(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

export interface OAuthCreds {
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
}

/**
 * Builds the Authorization header. `params` are the query-string (and, for
 * form-encoded bodies, body) parameters; JSON bodies are not signed.
 */
export function oauthHeader(method: string, url: string, params: Record<string, string>, c: OAuthCreds, nonce = randomBytes(16).toString("hex"), timestamp = Math.floor(Date.now() / 1000).toString()): string {
  const oauth: Record<string, string> = {
    oauth_consumer_key: c.consumerKey,
    oauth_nonce: nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: timestamp,
    oauth_token: c.token,
    oauth_version: "1.0",
  };
  const all = { ...params, ...oauth };
  const paramString = Object.keys(all)
    .map((k) => [pct(k), pct(all[k])])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const base = `${method.toUpperCase()}&${pct(url)}&${pct(paramString)}`;
  const key = `${pct(c.consumerSecret)}&${pct(c.tokenSecret)}`;
  const signature = createHmac("sha1", key).update(base).digest("base64");
  return "OAuth " + Object.entries({ ...oauth, oauth_signature: signature }).map(([k, v]) => `${pct(k)}="${pct(v)}"`).join(", ");
}

function creds(): OAuthCreds {
  return { consumerKey: process.env.X_API_KEY!, consumerSecret: process.env.X_API_SECRET!, token: process.env.X_ACCESS_TOKEN!, tokenSecret: process.env.X_ACCESS_TOKEN_SECRET! };
}

async function xRequest<T>(method: "GET" | "POST", path: string, query: Record<string, string> = {}, json?: unknown): Promise<T> {
  const url = `${API}${path}`;
  const qs = new URLSearchParams(query).toString();
  const res = await fetch(qs ? `${url}?${qs}` : url, {
    method,
    headers: { authorization: oauthHeader(method, url, query, creds()), ...(json ? { "content-type": "application/json" } : {}) },
    body: json ? JSON.stringify(json) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`X API ${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/**
 * A check code proves only the original notice. Say so when the checked post is
 * just a code, or when the person asking added a code that was not the thing checked.
 */
export function codeNote(checked: string, ask?: string, lang: Lang = "en"): string {
  if (isBareCheckCode(checked)) return LABELS[lang].xCodeOnly;
  const code = ask ? extractCheckCode(ask) : null;
  return code && extractCheckCode(checked) !== code ? fill(LABELS[lang].xOtherCode, { code }) : "";
}

/** X counts some characters double; stay safely under the limit. */
function fit(text: string, end = ""): string {
  const room = 270 - end.length;
  return (text.length <= room ? text : `${text.slice(0, room - 2)}…`) + end;
}

async function replyTo(tweetId: string, text: string, note = ""): Promise<string> {
  const suffix = process.env.X_LIVE_REPLY_SUFFIX ?? "";
  const r = await xRequest<{ data: { id: string } }>("POST", "/tweets", {}, { text: fit(text, note + suffix), reply: { in_reply_to_tweet_id: tweetId } });
  return r.data.id;
}

// ---------------------------------------------------------------------------
// Polling mentions

interface Tweet {
  id: string;
  text: string;
  /** The whole text of a long post; `text` may be shortened. */
  note_tweet?: { text: string };
  author_id?: string;
  referenced_tweets?: { type: "replied_to" | "quoted" | "retweeted"; id: string }[];
}

export interface PollReport {
  fetched: number;
  answered: number;
  skipped: { id: string; reason: string }[];
}

export async function pollMentions(): Promise<PollReport> {
  const cfg = xLiveConfig();
  if (!cfg.ready) throw new Error(`live X is not ready: ${cfg.problems.join("; ") || "X_LIVE_ENABLED is not true"}`);
  const st = state();
  const report: PollReport = { fetched: 0, answered: 0, skipped: [] };
  try {
    const query: Record<string, string> = {
      max_results: "50",
      expansions: "referenced_tweets.id,author_id",
      "tweet.fields": "text,note_tweet,author_id,referenced_tweets,conversation_id",
    };
    if (st.sinceId) query.since_id = st.sinceId;
    const res = await xRequest<{ data?: Tweet[]; includes?: { tweets?: Tweet[] }; meta?: { newest_id?: string } }>("GET", `/users/${cfg.botUserId}/mentions`, query);
    const mentions = (res.data ?? []).map((t) => (t.note_tweet ? { ...t, text: t.note_tweet.text } : t)).reverse(); // oldest first
    const included = new Map((res.includes?.tweets ?? []).map((t) => [t.id, t.note_tweet ? { ...t, text: t.note_tweet.text } : t]));
    report.fetched = mentions.length;
    for (const m of mentions) {
      if (st.handled.includes(m.id)) continue;
      st.handled.push(m.id);
      if (m.author_id === cfg.botUserId) { report.skipped.push({ id: m.id, reason: "own post" }); continue; }
      if (!cfg.open && !cfg.allowed.includes(m.author_id ?? "")) { report.skipped.push({ id: m.id, reason: "author not on the test allowlist" }); continue; }
      const parentRef = m.referenced_tweets?.find((r) => r.type === "replied_to") ?? m.referenced_tweets?.find((r) => r.type === "quoted");
      const parent = parentRef ? included.get(parentRef.id) : undefined;
      if (parent?.author_id === cfg.botUserId) { report.skipped.push({ id: m.id, reason: "reply to Tabbat itself" }); continue; }
      const strip = (t: string) => t.replace(/@\w+/g, " ").replace(/\b(?:is this (?:true|real|fake)|true or false|check this|abeg check|confirm)\b\??/gi, " ").trim();
      const ownText = strip(m.text);
      const parentText = parent && (isBareCheckCode(strip(parent.text)) ? strip(parent.text) : parent.text);
      const target = parentText ?? (ownText.length >= 15 || isBareCheckCode(ownText) || looksLikeCheckCode(ownText) ? ownText : null);
      const targetId = parent?.id ?? m.id;
      let text: string;
      let note = "";
      if (!target) {
        text = `Reply to an election post with @${BOT_HANDLE} and I will check it against signed official notices and published fact-checks.`;
      } else {
        try {
          const result = await verify(target, { channel: "x", xPostId: `live:${targetId}` });
          note = codeNote(target, parent ? m.text : undefined, result.lang);
          // Leave room for the note and suffix, so a fact-check's link is never cut.
          text = botReplyText(result, "post", 270 - (note + (process.env.X_LIVE_REPLY_SUFFIX ?? "")).length);
        } catch (e) {
          // One post that cannot be checked must not stop the others.
          const reply = problemReply(e, target);
          if (!reply) throw e;
          text = reply;
        }
      }
      await replyTo(m.id, text, note);
      st.replies++;
      report.answered++;
      audit(`x.live.reply`, m.id, target ? "checked" : "help");
    }
    if (res.meta?.newest_id) st.sinceId = res.meta.newest_id;
    if (st.handled.length > 2000) st.handled.splice(0, st.handled.length - 2000);
    st.lastError = undefined;
  } catch (e) {
    st.lastError = (e as Error).message;
    throw e;
  } finally {
    st.lastPollAt = new Date().toISOString();
    db().save();
  }
  return report;
}

/** Posts an approved verdict under each live post that asked. Fire-and-forget from approve(). */
export async function postApprovedToLiveX(tweetIds: string[], text: string, reviewerId: string): Promise<void> {
  if (!xLiveConfig().ready) return;
  for (const id of tweetIds) {
    try {
      await replyTo(id, text);
      audit("x.live.verdict", id, `approved by ${reviewerId}`);
    } catch (e) {
      audit("x.live.error", id, (e as Error).message.slice(0, 200));
    }
  }
  db().save();
}

function audit(action: string, ref: string, detail: string) {
  db().state.audit.push({ at: new Date().toISOString(), actor: "x-live", action, ref, detail });
}

export function xLiveStatus() {
  const cfg = xLiveConfig();
  const st = state();
  return { enabled: cfg.enabled, ready: cfg.ready, problems: cfg.problems, mode: cfg.open ? "open" : `allowlist (${cfg.allowed.length} test accounts)`, lastPollAt: st.lastPollAt, lastError: st.lastError, replies: st.replies };
}
