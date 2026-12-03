"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { api, spotlight, timeAgo, useToast } from "@/components/ui";
import type { XPost } from "@/lib/types";

const COLORS = ["#ff9500", "#5856d6", "#ff2d55", "#34c759", "#007aff", "#af52de", "#30b0c7"];
function color(handle: string) {
  let h = 0;
  for (const c of handle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

function compact(n: number) {
  if (n < 1000) return String(n);
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, "")}K`;
}

/** Display-only: Tabbat's public replies start with a verdict emoji. */
type Proof = { key: string; label: string; icon: IconName; foot: string };
function proofOf(text: string): Proof {
  const t = text.trimStart();
  if (t.startsWith("✅")) return { key: "ok", label: "Signed & verified", icon: "seal", foot: "Signature matches the public registry" };
  if (t.startsWith("⛔") || t.startsWith("❌")) return { key: "bad", label: "Altered copy", icon: "warning", foot: "Compared word by word with the signed notice" };
  if (t.startsWith("⚠")) return { key: "warn", label: "Outdated notice", icon: "clock", foot: "A newer signed notice replaces it" };
  if (t.startsWith("🔎")) return { key: "info", label: "Published fact-check", icon: "search", foot: "Source and date from a published fact-check" };
  if (t.startsWith("⏳")) return { key: "wait", label: "Sent to fact-checkers", icon: "tray", foot: "A person reviews before any verdict is posted" };
  return { key: "help", label: "How to ask Tabbat", icon: "sparkles", foot: "Answers only with proof" };
}
function stripLead(text: string) {
  return text.replace(/^\s*(✅|⛔|❌|⚠️|⚠|🔎|⏳)\s*/u, "");
}

function Avatar({ p }: { p: XPost }) {
  if (p.bot) return <span className="soc-av soc-av-bot" aria-hidden><TabbatMark size={22} color="#FFFFFF" accent="#a7f3d0" /></span>;
  const c = color(p.handle);
  return <span className="soc-av" style={{ background: `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 55%, #000))` }} aria-hidden>{p.author[0]}</span>;
}

function Post({ p, onCheck, onReply, checking, isReply, hasNext, liked, reposted, onLike, onRepost, replyCount, delay }: {
  p: XPost; onCheck?: () => void; onReply?: () => void; checking?: boolean; isReply?: boolean; hasNext?: boolean;
  liked: boolean; reposted: boolean; onLike: () => void; onRepost: () => void; replyCount?: number; delay?: number;
}) {
  const name = p.author.replace(/\s*\((synthetic|test account)\)\s*$/i, "");
  const tag = /\(test account\)/i.test(p.author) ? "Test account" : /\(synthetic\)/i.test(p.author) ? "Synthetic" : null;
  const proof = p.bot ? proofOf(p.text) : null;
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
              <span className="soc-proof-label">{proof.label}</span>
              {code && <span className="soc-proof-code mono">{code}</span>}
              {!code && ticket && <span className="soc-proof-code mono">{ticket}</span>}
            </div>
            <p className="soc-proof-text">{stripLead(p.text)}</p>
            <div className="soc-proof-foot">
              <span className="soc-proof-why"><Icon name={proof.key === "wait" ? "people" : "chain"} size={14} />{proof.foot}</span>
              <span className="spacer" />
              <span className="soc-proof-brand"><TabbatMark size={12} accent="var(--brand-2)" />Tabbat proof</span>
            </div>
          </div>
        ) : (
          <p className="soc-text">{p.text}</p>
        )}

        <div className="soc-actions">
          <button type="button" className="soc-act soc-act-reply" onClick={onReply} aria-label={`Reply to ${p.author}`}>
            <span className="soc-act-ic"><Icon name="reply" size={17} /></span>
            <span className="tabular">{replyCount ? compact(replyCount) : "Reply"}</span>
          </button>
          <button type="button" className={`soc-act soc-act-repost${reposted ? " on" : ""}`} onClick={onRepost} aria-pressed={reposted} aria-label={`Repost, ${p.reposts + (reposted ? 1 : 0)} reposts`}>
            <span className="soc-act-ic"><Icon name="repost" size={17} /></span>
            <span className="tabular" key={String(reposted)}>{compact(p.reposts + (reposted ? 1 : 0))}</span>
          </button>
          <button type="button" className={`soc-act soc-act-like${liked ? " on" : ""}`} onClick={onLike} aria-pressed={liked} aria-label={`Like, ${p.likes + (liked ? 1 : 0)} likes`}>
            <span className="soc-act-ic">
              <Icon name="heart" size={17} />
              <i className="soc-burst" aria-hidden />
            </span>
            <span className="tabular" key={String(liked)}>{compact(p.likes + (liked ? 1 : 0))}</span>
          </button>
          {onCheck && (
            <button className="soc-ask" onClick={onCheck} disabled={checking}>
              {checking ? <span className="soc-spin" /> : <Icon name="at" size={15} stroke={2.2} />}
              Ask @TabbatCheck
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

export function SocialClient() {
  const [posts, setPosts] = useState<XPost[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [checking] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [posting, setPosting] = useState(false);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [reposted, setReposted] = useState<Record<string, boolean>>({});

  function openReply(id: string, prefill = "") {
    setReplying(id);
    setReplyText(prefill);
    setTimeout(() => document.getElementById(`reply-${id}`)?.focus(), 30);
  }

  async function sendReply(id: string) {
    if (!replyText.trim()) return;
    setSending(true);
    try {
      const r = await api<{ reply?: XPost }>("/api/x", { json: { text: replyText, replyTo: id } });
      setReplying(null);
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
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  const roots = posts.filter((p) => !p.replyTo).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const replies = (id: string): XPost[] => posts.filter((p) => p.replyTo === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const thread = (id: string): XPost[] => replies(id).flatMap((r) => [r, ...thread(r.id)]);
  const botCount = posts.filter((p) => p.bot).length;

  async function post() {
    if (!draft.trim()) return;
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

  const left = MAX - draft.length;
  const ring = Math.min(1, draft.length / MAX);
  const C = 2 * Math.PI * 10;

  const likeP = (id: string) => () => setLiked((x) => ({ ...x, [id]: !x[id] }));
  const repostP = (id: string) => () => setReposted((x) => ({ ...x, [id]: !x[id] }));

  return (
    <>
      <header className="page-header soc-hero">
        <div>
          <div className="eyebrow">Social Feed · Simulated X</div>
          <h1 className="large-title">Ask <span className="grad-text">@TabbatCheck</span> right in the thread.</h1>
          <p className="callout secondary">A simulated X feed. Reply to any post with @TabbatCheck, like you would ask Grok. Tabbat answers in the thread only with proof, otherwise it says the post has gone to fact-checkers.</p>
        </div>
        <div className="soc-hero-stats">
          <div className="soc-mini"><span className="soc-mini-v tabular">{loaded ? posts.length : "–"}</span><span className="soc-mini-l">Posts</span></div>
          <div className="soc-mini"><span className="soc-mini-v tabular grad-text">{loaded ? botCount : "–"}</span><span className="soc-mini-l">Proof replies</span></div>
          <span className="pill pill-green pill-live">Live · 8s</span>
        </div>
      </header>

      <div className="split soc-split">
        <section className="soc-main" aria-label="Feed">
          <div className="soc-notice">
            <Icon name="info" size={18} />
            <span>Simulated feed and test account. Every post here is synthetic and labelled; Tabbat does not touch any live platform during the hackathon.</span>
          </div>

          <div className="soc-feed card">
            <form className="soc-compose" onSubmit={(e) => { e.preventDefault(); post(); }}>
              <div className="soc-rail"><span className="soc-av soc-av-me" aria-hidden>D</span></div>
              <div className="soc-compose-main">
                <label htmlFor="new-post" className="sr-only">New synthetic post</label>
                <textarea id="new-post" className="soc-compose-input" rows={2} placeholder="Write a synthetic post… or mention @TabbatCheck with a message to check" maxLength={MAX} value={draft} onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); post(); } }} />
                <div className="soc-compose-bar">
                  <button type="button" className="soc-chip" onClick={mention}><Icon name="at" size={14} stroke={2.2} />Mention<span className="soc-chip-x"> TabbatCheck</span></button>
                  <span className="spacer" />
                  {draft.length > 0 && <span className={`soc-ring${left <= 20 ? " warn" : ""}${left <= 0 ? " full" : ""}`}>
                    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
                      <circle cx="13" cy="13" r="10" className="soc-ring-bg" />
                      <circle cx="13" cy="13" r="10" className="soc-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - ring)} />
                    </svg>
                    <span className="footnote tertiary tabular soc-left">{left}</span>
                  </span>}
                  <button className="btn btn-filled btn-sm soc-post-btn" disabled={!draft.trim() || posting}>{posting ? <span className="soc-spin light" /> : null}Post</button>
                </div>
              </div>
            </form>

            {!loaded && <><SkeletonPost /><SkeletonPost /><SkeletonPost /></>}
            {loaded && roots.length === 0 && (
              <div className="soc-empty">
                <span className="soc-empty-ic"><Icon name="at" size={26} /></span>
                <p className="headline">No posts yet</p>
                <p className="subhead secondary">Write the first synthetic post above, or mention @TabbatCheck with a message to check.</p>
              </div>
            )}
            {roots.map((p, i) => {
              const th = thread(p.id);
              return (
                <div key={p.id} className="soc-thread">
                  <Post p={p} onCheck={p.bot ? undefined : () => openReply(p.id, "@TabbatCheck is this true?")} onReply={() => openReply(p.id)} checking={checking === p.id}
                    hasNext={th.length > 0} liked={!!liked[p.id]} reposted={!!reposted[p.id]} onLike={likeP(p.id)} onRepost={repostP(p.id)} replyCount={replies(p.id).length} delay={Math.min(i, 6) * 60} />
                  {th.map((r, j) => (
                    <Post key={r.id} p={r} isReply hasNext={j < th.length - 1} onReply={() => openReply(r.id)} liked={!!liked[r.id]} reposted={!!reposted[r.id]} onLike={likeP(r.id)} onRepost={repostP(r.id)} replyCount={replies(r.id).length} />
                  ))}
                  {replying && (replying === p.id || th.some((r) => r.id === replying)) && (
                    <form className="soc-replybox" onSubmit={(e) => { e.preventDefault(); sendReply(replying); }}>
                      <label htmlFor={`reply-${replying}`} className="sr-only">Reply</label>
                      <span className="soc-av soc-av-me sm" aria-hidden>D</span>
                      <input id={`reply-${replying}`} className="input" maxLength={MAX} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Reply… mention @TabbatCheck to ask Tabbat" />
                      <div className="soc-replybox-btns">
                        <button type="button" className="btn btn-plain btn-sm" onClick={() => setReplying(null)}>Cancel</button>
                        <button className="btn btn-filled btn-sm" disabled={!replyText.trim() || sending}>{sending ? <span className="soc-spin light" /> : "Reply"}</button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="soc-side">
          <div className="soc-howto card card-grad">
            <div className="eyebrow">How to ask</div>
            <div className="soc-howto-demo">
              <div className="soc-howto-q"><span className="soc-av soc-av-me sm" aria-hidden>D</span><span><b className="grad-text">@TabbatCheck</b> is this true?</span></div>
              <div className="soc-howto-a"><span className="soc-av soc-av-bot sm" aria-hidden><TabbatMark size={14} color="#fff" accent="#a7f3d0" /></span><span>Replies in the thread with a signature, a published fact-check, or a fact-checker ticket.</span></div>
            </div>
          </div>

          <div>
            <div className="section-title" style={{ marginTop: 0 }}>One rule for public replies</div>
            <div className="soc-rules stagger">
              {([
                ["seal", "green", "Signed proof", "A signed notice, or the changed words of an altered one."],
                ["search", "indigo", "Published fact-check", "With its source and date."],
                ["tray", "gray", "Otherwise: sent to fact-checkers", "Never “false”, never “fake”."],
                ["people", "orange", "Approved debunks", "AI drafts; a person edits and approves before anything posts."],
              ] as [IconName, string, string, string][]).map(([i, c, t, s]) => (
                <div className="soc-rule card spotlight" key={t} onPointerMove={spotlight} style={{ ["--rc" as string]: `var(--${c})` }}>
                  <span className="soc-rule-ic"><Icon name={i} size={17} stroke={2} /></span>
                  <div className="row-main"><div className="soc-rule-t">{t}</div><div className="row-sub">{s}</div></div>
                </div>
              ))}
            </div>
            <p className="section-foot">Trend alerts follow claims, never accounts. Tabbat does not profile who posts.</p>
          </div>
        </aside>
      </div>
      {toast.node}
    </>
  );
}
