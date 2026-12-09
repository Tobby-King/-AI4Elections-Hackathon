"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { api, timeAgo, useToast } from "@/components/ui";
import { extractCheckCode, isBareCheckCode } from "@/lib/normalize";
import type { XPost } from "@/lib/types";

function compact(n: number) {
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, "")}K`;
}

/** Display-only: Tabbat's public replies start with a verdict emoji. */
type Proof = { key: string; label: string; icon: IconName };
function proofOf(text: string): Proof {
  const t = text.trimStart();
  if (t.startsWith("✅")) return { key: "ok", label: "Signed & verified", icon: "seal" };
  if (t.startsWith("⛔") || t.startsWith("❌")) return { key: "bad", label: "Altered copy", icon: "warning" };
  if (t.startsWith("⚠")) return { key: "warn", label: "Outdated notice", icon: "clock" };
  if (t.startsWith("🔎")) return { key: "info", label: "Published fact-check", icon: "search" };
  if (t.startsWith("⏳")) return { key: "wait", label: "Sent to fact-checkers", icon: "tray" };
  return { key: "help", label: "How to ask", icon: "sparkles" };
}
function stripLead(text: string) {
  return text.replace(/^\s*(✅|⛔|❌|⚠️|⚠|🔎|⏳)\s*/u, "");
}

/**
 * A check code proves only its own notice. When the person asking added a code,
 * or the post checked is only a code, say what the answer is really about.
 * `chain` is the posts above Tabbat's reply, nearest first.
 */
export function codeNotes(chain: Pick<XPost, "text" | "bot">[]): { askedCode?: string; bareCode?: boolean } {
  const [ask, ...rest] = chain;
  if (!ask) return {};
  const start = chain[chain.length - 1];
  // A new post with only a code asks about that code. A reply with only a code asks about the post above.
  const askOnly = (x: (typeof chain)[number], own: boolean) => mentionOnly(x.text).length < 15 && !(own && isBareCheckCode(mentionOnly(x.text)));
  const checked = rest.find((x) => !x.bot && !(/@TabbatCheck\b/i.test(x.text) && askOnly(x, x === start))) ?? (askOnly(ask, true) ? undefined : ask);
  if (!checked) return {};
  if (isBareCheckCode(mentionOnly(checked.text))) return { bareCode: true };
  const code = extractCheckCode(ask.text);
  return code && checked !== ask && extractCheckCode(checked.text) !== code ? { askedCode: code } : {};
}
const mentionOnly = (t: string) => t.replace(/@TabbatCheck\b/gi, " ").replace(/\b(?:is this (?:true|real|fake)|true or false|check this|abeg check|confirm)\b\??/gi, " ").trim();

function Avatar({ p }: { p: XPost }) {
  if (p.bot) return <span className="soc-av soc-av-bot" aria-hidden><TabbatMark size={22} color="var(--on-lime)" accent="var(--on-lime)" /></span>;
  return <span className="soc-av" aria-hidden>{p.author[0]}</span>;
}

function Post({ p, chain = [], closed, onCheck, onReply, checking, isReply, hasNext, liked, reposted, onLike, onRepost, replyCount, delay }: {
  p: XPost; chain?: XPost[]; closed: boolean; onCheck?: () => void; onReply?: () => void; checking?: boolean; isReply?: boolean; hasNext?: boolean;
  liked: boolean; reposted: boolean; onLike: () => void; onRepost: () => void; replyCount?: number; delay?: number;
}) {
  const name = p.author.replace(/\s*\((synthetic|test account)\)\s*$/i, "");
  const tag = /\(test account\)/i.test(p.author) ? "Test account" : /\(synthetic\)/i.test(p.author) ? "Synthetic" : null;
  const [open, setOpen] = useState(false);
  const long = p.text.length > 100;
  const proof = p.bot ? proofOf(p.text) : null;
  const note = p.bot && proof?.key !== "help" ? codeNotes(chain) : {};
  const { askedCode, bareCode } = note;
  const code = p.bot ? /\bTB-[A-Z0-9]{4}\b/.exec(p.text)?.[0] : undefined;
  const ticket = p.bot ? /\(([A-Z]{1,4}-[A-Z0-9-]{3,})\)/.exec(p.text)?.[1] : undefined;
  return (
    <article
      className={`soc-post${isReply ? " is-reply" : ""}${hasNext ? " has-next" : ""}${p.bot ? " is-bot" : ""}`}
      aria-label={`Post by ${p.author}`}
      style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}
    >
      <div className="soc-rail"><Avatar p={p} /></div>
      <div className="soc-body">
        <div className="soc-head">
          <strong className="soc-name">{name}</strong>
          {p.bot && <Icon name="seal" size={16} className="soc-seal" label="Tabbat test account" />}
          {tag && <span className={`soc-tag${p.bot ? " bot" : ""}`}>{tag}</span>}
          <span className="soc-handle">@{p.handle} · {timeAgo(p.createdAt)}</span>
        </div>

        {proof ? (
          <div className={`soc-proof soc-proof-${proof.key}`}>
            <div className="soc-proof-head">
              <span className="soc-proof-icon"><Icon name={proof.icon} size={16} stroke={2.2} /></span>
              <span className="soc-proof-label">{bareCode && proof.key === "ok" ? "Code found" : proof.label}</span>
              {code && <span className="soc-proof-code mono">{code}</span>}
              {!code && ticket && <span className="soc-proof-code mono">{ticket}</span>}
            </div>
            <p className="soc-proof-text">{stripLead(p.text)}</p>
            {askedCode && <p className="soc-proof-note">Checked the post above, not code {askedCode}. A code proves only the original notice.</p>}
            {bareCode && <p className="soc-proof-note">A code proves only the original notice. Compare the text.</p>}
          </div>
        ) : (
          <>
            <p className="soc-text">{long && !open ? `${p.text.slice(0, 75).replace(/\s+\S*$/, "")}…` : p.text}</p>
            {long && <button type="button" className="soc-more" aria-expanded={open} onClick={() => setOpen((x) => !x)}>{open ? "Less" : "More"}</button>}
          </>
        )}

        <div className="soc-actions">
          <button type="button" className="soc-act soc-act-reply" data-reply={p.id} onClick={onReply} disabled={closed} aria-label={`Reply to ${p.author}`}>
            <span className="soc-act-ic"><Icon name="reply" size={17} /></span>
            {replyCount ? <span className="tabular">{compact(replyCount)}</span> : null}
          </button>
          <button type="button" className={`soc-act soc-act-repost${reposted ? " on" : ""}`} onClick={onRepost} aria-pressed={reposted} aria-label={`Repost, ${compact(p.reposts + (reposted ? 1 : 0))} reposts`}>
            <span className="soc-act-ic"><Icon name="repost" size={17} /></span>
            <span className="tabular" key={String(reposted)}>{compact(p.reposts + (reposted ? 1 : 0))}</span>
          </button>
          <button type="button" className={`soc-act soc-act-like${liked ? " on" : ""}`} onClick={onLike} aria-pressed={liked} aria-label={`Like, ${compact(p.likes + (liked ? 1 : 0))} likes`}>
            <span className="soc-act-ic">
              <Icon name="heart" size={17} />
              <i className="soc-burst" aria-hidden />
            </span>
            <span className="tabular" key={String(liked)}>{compact(p.likes + (liked ? 1 : 0))}</span>
          </button>
          {onCheck && (
            <button className="soc-ask" aria-label={`Ask Tabbat about the post by ${p.author}`} onClick={onCheck} disabled={checking || closed}>
              {checking ? <span className="soc-spin" /> : <Icon name="at" size={15} stroke={2.2} />}
              Ask Tabbat
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function SkeletonPost() {
  return (
    <div className="soc-post soc-skel" aria-hidden>
      <div className="soc-rail"><span className="soc-av skeleton" /></div>
      <div className="soc-body" style={{ display: "grid", gap: 9, paddingTop: 4 }}>
        <span className="skeleton" style={{ width: "42%", height: 12 }} />
        <span className="skeleton" style={{ width: "96%", height: 12 }} />
        <span className="skeleton" style={{ width: "78%", height: 12 }} />
        <span className="skeleton" style={{ width: "50%", height: 12, marginTop: 6 }} />
      </div>
    </div>
  );
}

const MAX = 280;

const RULES: [IconName, string, string][] = [
  ["seal", "Signed proof", "A signed notice, or the changed words of an altered one."],
  ["search", "Published fact-check", "With its source and date."],
  ["tray", "Or a review ticket", "Without proof, the post goes to fact-checkers. Never “false”, never “fake”."],
  ["people", "Human-approved debunks", "AI drafts; a person edits and approves before anything posts."],
];

export function SocialClient() {
  const [posts, setPosts] = useState<XPost[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  /** Public demo: the server refuses posts. Null until we know, so nothing is offered that may fail. */
  const [demo, setDemo] = useState<boolean | null>(null);
  const closed = demo !== false;
  const [draft, setDraft] = useState("");
  const [checking] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [posting, setPosting] = useState(false);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [reposted, setReposted] = useState<Record<string, boolean>>({});

  function closeReply() {
    const id = replying;
    setReplying(null);
    setTimeout(() => document.querySelector<HTMLElement>(`[data-reply="${id}"]`)?.focus(), 10);
  }

  function openReply(id: string, prefill = "") {
    setReplying(id);
    setReplyText(prefill);
    setTimeout(() => document.getElementById(`reply-${id}`)?.focus(), 30);
  }

  async function sendReply(id: string) {
    if (closed || sending || !replyText.trim()) return;
    setSending(true);
    try {
      const r = await api<{ reply?: XPost }>("/api/x", { json: { text: replyText, replyTo: id } });
      closeReply();
      setReplyText("");
      await load();
      if (r.reply) toast.show("Tabbat replied in the thread");
    } catch (e) {
      toast.show((e as Error).message, "warning");
    } finally {
      setSending(false);
    }
  }
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setPosts(await api<XPost[]>("/api/x"));
      setLoaded(true);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let gone = false;
    const ask = () => api<{ publicDemo: boolean }>("/api/session").then((s) => { if (!gone) setDemo(s.publicDemo); }).catch(() => { if (!gone) t = setTimeout(ask, 8000); });
    void ask();
    return () => { gone = true; clearTimeout(t); };
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  const roots = posts.filter((p) => !p.replyTo).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const replies = (id: string): XPost[] => posts.filter((p) => p.replyTo === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const thread = (id: string): XPost[] => replies(id).flatMap((r) => [r, ...thread(r.id)]);
  const above = (p: XPost): XPost[] => { const q = posts.find((x) => x.id === p.replyTo); return q ? [q, ...above(q)] : []; };
  const botCount = posts.filter((p) => p.bot).length;

  async function post() {
    if (closed || posting || !draft.trim()) return;
    setPosting(true);
    try {
      const r = await api<{ reply?: XPost }>("/api/x", { json: { text: draft } });
      setDraft("");
      await load();
      if (r.reply) toast.show("Tabbat replied to your post");
    } catch (e) {
      toast.show((e as Error).message, "warning");
    } finally {
      setPosting(false);
    }
  }

  function mention() {
    setDraft((d) => (/@TabbatCheck\b/i.test(d) ? d : `@TabbatCheck ${d}`.slice(0, MAX)));
    setTimeout(() => document.getElementById("new-post")?.focus(), 10);
  }

  const replyCode = extractCheckCode(replyText);
  const left = MAX - draft.length;
  const ring = Math.min(1, draft.length / MAX);
  const C = 2 * Math.PI * 10;

  const likeP = (id: string) => () => setLiked((x) => ({ ...x, [id]: !x[id] }));
  const repostP = (id: string) => () => setReposted((x) => ({ ...x, [id]: !x[id] }));

  return (
    <>
      <div className="bento soc-bento">
        <header className="tile soc-hero dot-grid">
          <h1 className="display soc-h1">Ask <span className="grad-text">@TabbatCheck</span></h1>
          <p className="soc-notice"><Icon name="info" size={16} />Simulated feed. Every post is synthetic.</p>
        </header>
        <section className="soc-main" aria-label="Feed">
          <div className="soc-feed tile">
            <form className="soc-compose" onSubmit={(e) => { e.preventDefault(); post(); }}>
              <div className="soc-rail"><span className="soc-av soc-av-me" aria-hidden>D</span></div>
              <div className="soc-compose-main">
                {demo ? <p className="soc-notice soc-closed" role="status"><Icon name="lock" size={16} />Public demo: posting and asking are off.</p> : <>
                <label htmlFor="new-post" className="sr-only">New synthetic post</label>
                <textarea id="new-post" className="soc-compose-input" rows={2} placeholder="Write a synthetic post" disabled={closed} maxLength={MAX} value={draft} onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); post(); } }} />
                </>}
                <div className="soc-compose-bar">
                  <button type="button" className="soc-chip" onClick={mention} disabled={closed}><Icon name="at" size={14} stroke={2.2} />Mention</button>
                  <span className="spacer" />
                  {draft.length > 0 && <span className={`soc-ring${left <= 20 ? " warn" : ""}${left <= 0 ? " full" : ""}`}>
                    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
                      <circle cx="13" cy="13" r="10" className="soc-ring-bg" />
                      <circle cx="13" cy="13" r="10" className="soc-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - ring)} />
                    </svg>
                    <span className="footnote tertiary tabular soc-left">{left}</span>
                  </span>}
                  <button className="btn btn-filled btn-sm soc-post-btn" disabled={closed || !draft.trim() || posting}>{posting ? <span className="soc-spin light" /> : null}Post</button>
                </div>
              </div>
            </form>

            {offline && <p className="soc-offline" role="status"><Icon name="warning" size={16} />No connection. Trying again.</p>}
            {!loaded && <><SkeletonPost /><SkeletonPost /><SkeletonPost /></>}
            {loaded && roots.length === 0 && (
              <div className="soc-empty">
                <span className="soc-empty-ic"><Icon name="at" size={26} /></span>
                <p className="headline">No posts yet</p>
                {demo === false && <p className="subhead secondary">Write the first one above.</p>}
              </div>
            )}
            {roots.map((p, i) => {
              const th = thread(p.id);
              return (
                <div key={p.id} className="soc-thread">
                  <Post p={p} closed={closed} onCheck={p.bot ? undefined : () => openReply(p.id, "@TabbatCheck is this true?")} onReply={() => openReply(p.id)} checking={checking === p.id}
                    hasNext={th.length > 0} liked={!!liked[p.id]} reposted={!!reposted[p.id]} onLike={likeP(p.id)} onRepost={repostP(p.id)} replyCount={replies(p.id).length} delay={Math.min(i, 6) * 60} />
                  {th.map((r, j) => (
                    <Post key={r.id} p={r} closed={closed} chain={above(r)} isReply hasNext={j < th.length - 1} onReply={() => openReply(r.id)} liked={!!liked[r.id]} reposted={!!reposted[r.id]} onLike={likeP(r.id)} onRepost={repostP(r.id)} replyCount={replies(r.id).length} />
                  ))}
                  {replying && (replying === p.id || th.some((r) => r.id === replying)) && (
                    <form className="soc-replybox" onSubmit={(e) => { e.preventDefault(); sendReply(replying); }}>
                      <label htmlFor={`reply-${replying}`} className="sr-only">Reply</label>
                      <span className="soc-av soc-av-me sm" aria-hidden>D</span>
                      <input id={`reply-${replying}`} className="input" maxLength={MAX} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Reply…" aria-describedby={replyCode ? "reply-code" : undefined} onKeyDown={(e) => { if (e.key === "Escape") closeReply(); }} />
                      <div className="soc-replybox-btns">
                        <button type="button" className="btn btn-plain btn-sm" onClick={closeReply}>Cancel</button>
                        <button className="btn btn-filled btn-sm" disabled={!replyText.trim() || sending}>{sending ? <span className="soc-spin light" /> : "Reply"}</button>
                      </div>
                      {replyCode && (
                        <p id="reply-code" className="soc-codehint" role="status">
                          <Icon name="info" size={15} />
                          <span>A code proves only the original notice. @TabbatCheck checks the post above. <a href={`/check?text=${replyCode}`}>Check code {replyCode}</a></span>
                        </p>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="soc-side">
          <div className="tile tile-lime soc-stats">
            <div><div className="tile-num">{loaded ? botCount : "–"}</div><span>Tabbat replies</span></div>
            <div><div className="tile-num">{loaded ? posts.length : "–"}</div><span>Posts</span></div>
          </div>

          <div className="tile soc-rules">
            <h2>Tabbat replies with</h2>
            <ul>
              {RULES.map(([i, t]) => <li key={t}><Icon name={i} size={17} stroke={2} />{t}</li>)}
            </ul>
            <details className="soc-how">
              <summary>More <Icon name="chevron" size={14} /></summary>
              {!demo && <p>Reply to any post with “@TabbatCheck is this true?”</p>}
              <dl>{RULES.map(([, t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
              <p>Trend alerts follow claims, never accounts. Tabbat does not profile who posts. It does not touch any live platform during the hackathon.</p>
            </details>
          </div>
        </aside>
      </div>
      {toast.node}
    </>
  );
}
