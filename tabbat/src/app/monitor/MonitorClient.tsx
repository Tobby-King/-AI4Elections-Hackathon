"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { SignIn, useSession } from "@/components/SignIn";
import { PLATFORM, SpreadGraph } from "@/components/SpreadGraph";
import { CountUp, Empty, Segmented, Sheet, Switch, api, spotlight, timeAgo, useToast } from "@/components/ui";
import type * as M from "@/lib/monitor";
import { LANG_NAMES, LANGS, type Lang } from "@/lib/types";

type Overview = ReturnType<typeof M.overview>;
type Detail = ReturnType<typeof M.rumourDetail>;
type Summary = Overview["rumours"][number];
type Draft = M.Draft;
type ActionId = M.ActionId;

const SEV_LABEL: Record<M.Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
const OUTCOME: Record<string, { label: string; cls: string }> = {
  altered: { label: "Altered official notice", cls: "pill-red" },
  outdated: { label: "Old notice reshared", cls: "pill-orange" },
  factcheck: { label: "Known false claim", cls: "pill-indigo" },
  unverified: { label: "Unconfirmed claim", cls: "" },
  verified: { label: "Genuine notice", cls: "pill-green" },
};
const STATUS: Record<string, string> = { new: "New", reviewing: "In review", actioned: "Handled", dismissed: "Dismissed" };
const ACTION_ICON: Record<ActionId, IconName> = { "share-factcheck": "repost", debunk: "seal", "reply-x": "reply", statement: "doc", correction: "pen", "report-platform": "shield", "alert-inec": "bell", monitor: "eye", custom: "sparkles" };
const APPROVE_LABEL: Partial<Record<ActionId, string>> = { debunk: "Approve & publish fact-check", "reply-x": "Approve & post replies", "share-factcheck": "Approve & share" };
const QUICK = ["Shorter", "More formal", "Warmer, less official", "Add where to check", "Write it in Pidgin", "Write it in Hausa", "Simpler words"];

const nf = (n: number) => new Intl.NumberFormat("en-NG", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
const ago = (iso: string) => { const t = timeAgo(iso); return t === "now" ? "just now" : /\d[mh]$/.test(t) ? `${t} ago` : t; };

/** Smooth area sparkline of posts over time. */
function Spark({ data }: { data: number[] }) {
  const id = useId().replace(/:/g, "");
  const W = 84, H = 26;
  const max = Math.max(1, ...data);
  const n = Math.max(1, data.length - 1);
  const pts = data.map((v, i) => [(i / n) * W, H - 3 - (v / max) * (H - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="mon-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <defs>
        <linearGradient id={`mg${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".38" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient>
      </defs>
      {pts.length > 1 && <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#mg${id})`} />}
      {pts.length > 1 && <path d={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" className="mon-spark-line" pathLength={100} />}
      {last && <circle cx={last[0]} cy={last[1]} r="2.4" fill="currentColor" className="mon-spark-dot" />}
    </svg>
  );
}

function PlatformChips({ list }: { list: M.SourceKind[] }) {
  return (
    <span className="mon-plats">
      {list.map((p) => <span key={p} className="mon-plat" style={{ ["--pc" as string]: PLATFORM[p].color }} title={PLATFORM[p].name}>{PLATFORM[p].glyph}</span>)}
    </span>
  );
}

function Avatar({ src, name, size = 36 }: { src?: string; name?: string; size?: number }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? <img className="mon-av" src={src} alt="" width={size} height={size} onError={() => setBad(true)} /> : <span className="mon-av mon-av-x" style={{ width: size, height: size }}>{(name ?? "?").slice(0, 1).toUpperCase()}</span>;
}

/** Decorative radar used for the empty, signed-out and idle states. */
function Radar({ size = 220, blips = true }: { size?: number; blips?: boolean }) {
  return (
    <div className="mon-radar" style={{ width: size, height: size }} aria-hidden>
      <i className="mon-radar-sweep" />
      {blips && <><b style={{ left: "68%", top: "30%" }} /><b className="hot" style={{ left: "30%", top: "62%", animationDelay: "1.1s" }} /><b style={{ left: "58%", top: "74%", animationDelay: "2.2s" }} /></>}
    </div>
  );
}

function Hero({ live, children }: { live?: boolean; children?: React.ReactNode }) {
  return (
    <header className="tile mon-hero">
      <div className="mon-hero-text">
        <div className="tile-label mon-eyebrow"><b>00</b> Monitoring{live !== undefined && <span className={`mon-live${live ? " on" : ""}`} title={live ? "Receiving live updates" : "Reconnecting…"}><i />{live ? "Live" : "Connecting"}</span>}</div>
        <h1 className="display">Situation <span className="grad-text">room</span></h1>
        <p className="callout secondary">False claims about your campaign or topic, found across news, X, Telegram and the web, ranked by harm. AI recommends; people decide.</p>
      </div>
      {children}
    </header>
  );
}

export function MonitorClient() {
  const { info, session, refresh, signOut, loading } = useSession("reviewer");
  const [wl, setWl] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [live, setLive] = useState(false);
  const [running, setRunning] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [editing, setEditing] = useState<M.Watchlist | "new" | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<{ id: string; title: string; body: string; rumourId: string; severity: string } | null>(null);
  const toast = useToast();
  const showToast = toast.show;
  const sessionId = session?.id;
  const selRef = useRef(sel);
  selRef.current = sel;

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setData(await api<Overview>(`/api/monitor${wl ? `?watchlist=${wl}` : ""}`));
    } catch {
      /* signed out */
    }
  }, [session, wl]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      setDetail(await api<Detail>(`/api/monitor/rumours/${id}`));
    } catch (e) {
      showToast((e as Error).message, "warning");
    }
  }, [showToast]);
  // The live connection stays open; it calls the latest loaders through refs.
  const loadRef = useRef(load);
  loadRef.current = load;
  const loadDetailRef = useRef(loadDetail);
  loadDetailRef.current = loadDetail;

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("rumour");
    if (q) setSel(q);
  }, []);
  useEffect(() => {
    if (sel) void loadDetail(sel);
    else setDetail(null);
    // On a phone the detail replaces the list: bring it into view.
    if (window.matchMedia("(max-width: 999px)").matches) requestAnimationFrame(() => {
      const el = document.querySelector(".mon-split");
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64 });
    });
  }, [sel, loadDetail]);
  // Pick the top rumour when nothing is selected.
  useEffect(() => {
    if (!sel && data?.rumours.length && window.matchMedia("(min-width: 1000px)").matches) setSel(data.rumours[0].id);
  }, [data, sel]);

  // Live updates over Server-Sent Events, with a slow poll as a safety net.
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pending = new Set<string>();
    const refreshSoon = (rumours: string[] = []) => {
      rumours.forEach((r) => pending.add(r));
      clearTimeout(timer);
      timer = setTimeout(() => {
        void loadRef.current();
        const cur = selRef.current;
        if (cur && pending.has(cur)) void loadDetailRef.current(cur);
        const ids = [...pending];
        pending.clear();
        if (ids.length) {
          setFresh(new Set(ids));
          setTimeout(() => setFresh(new Set()), 2600);
        }
      }, 350);
    };
    const es = new EventSource("/api/monitor/stream");
    es.addEventListener("ready", () => setLive(true));
    es.onerror = () => setLive(false);
    es.addEventListener("findings", (e) => refreshSoon((JSON.parse((e as MessageEvent).data) as { rumours: string[] }).rumours));
    es.addEventListener("rumour", (e) => refreshSoon([(JSON.parse((e as MessageEvent).data) as { rumourId: string }).rumourId]));
    es.addEventListener("watchlists", () => refreshSoon());
    es.addEventListener("run", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { status: string; detail?: string };
      setRunning(d.status === "started");
      if (d.status === "finished") refreshSoon();
    });
    es.addEventListener("alert", (e) => {
      const a = JSON.parse((e as MessageEvent).data) as { alertId: string; rumourId: string; severity: string; title: string; body: string };
      setBanner({ id: a.alertId, title: a.title, body: a.body, rumourId: a.rumourId, severity: a.severity });
      window.dispatchEvent(new Event("tabbat:alerts"));
      try {
        if ("Notification" in window && Notification.permission === "granted" && (document.hidden || a.severity === "critical")) {
          const n = new Notification(a.title, { body: a.body.slice(0, 180), tag: a.alertId, icon: "/icon.svg" });
          n.onclick = () => { window.focus(); setSel(a.rumourId); };
        }
      } catch {
        /* notifications unavailable */
      }
      refreshSoon([a.rumourId]);
    });
    const poll = setInterval(() => void loadRef.current(), 60_000);
    return () => {
      es.close();
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runNow() {
    setRunning(true);
    try {
      await api("/api/monitor/run", { json: { watchlistId: wl ?? undefined } });
      toast.show("Searching now. New posts appear here as they arrive.", "search");
    } catch (e) {
      setRunning(false);
      toast.show((e as Error).message, "warning");
    }
  }

  if (loading)
    return (
      <div className="mon">
        <Hero />
        <div className="mon-kpis" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="tile mon-kpi"><div className="skeleton" style={{ width: "50%" }} /><div className="skeleton" style={{ width: 54, height: 34, marginTop: 14 }} /></div>)}</div>
      </div>
    );
  if (!session)
    return (
      <div className="mon">
        <Hero><Radar size={240} /></Hero>
        <div className="mon-gate">
          <SignIn role="reviewer" info={info!} onDone={refresh} />
          <aside className="mon-gate-art">
            <ul className="mon-gate-list stagger">
              <li className="tile tile-lime"><em className="tile-label">01 Watch</em><span><Icon name="radar" size={16} stroke={2} /></span><div><strong>Always watching</strong>News sites, X, Telegram and the open web, searched every few minutes.</div></li>
              <li className="tile"><em className="tile-label">02 Trace</em><span><Icon name="graph" size={16} stroke={2} /></span><div><strong>See how it spread</strong>A replayable map of every post, copy and cross-post.</div></li>
              <li className="tile"><em className="tile-label">03 Respond</em><span><Icon name="sparkles" size={16} stroke={2} /></span><div><strong>Respond with evidence</strong>AI drafts the reply; a person approves every word.</div></li>
            </ul>
          </aside>
        </div>
      </div>
    );

  const k = data?.kpis;
  const selectedWl = data?.watchlists.find((w) => w.id === wl);
  const sampleOnly = data?.watchlists.length ? (selectedWl ? selectedWl.sample : data.watchlists.every((w) => w.sample)) : false;
  const tiles: [key: string, label: string, v: number | undefined, icon: IconName, foot: string][] = [
    ["critical", "Critical", k?.critical, "warning", k ? (k.critical ? "Act on these first" : "All clear") : ""],
    ["high", "High", k?.high, "flame", k ? (k.high ? "Needs a response" : "None open") : ""],
    ["posts", "Posts today", k?.postsToday, "search", k ? (k.notTracked ? `${k.notTracked} opinion posts skipped` : "Last 24 hours") : ""],
    ["platforms", "Platforms", k?.platforms, "graph", "Reporting today"],
  ];

  return (
    <div className="mon">
      <div className="mon-top">
      <Hero live={live}>
        <div className="mon-cmd" role="toolbar" aria-label="Monitoring actions">
          <button className="mon-iconbtn mon-bell" onClick={() => setAlertsOpen(true)} aria-label={`Alerts${data?.unread ? `, ${data.unread} unread` : ""}`}>
            <Icon name="bell" size={18} stroke={2} />{data?.unread ? <span className="mon-count" key={data.unread}>{data.unread}</span> : null}
          </button>
          <button className={`btn btn-gray btn-sm mon-run${running ? " is-running" : ""}`} onClick={runNow} disabled={running}>{running ? <span className="mon-spin" /> : <Icon name="refresh" size={16} stroke={2.2} />}{running ? "Searching…" : "Search now"}</button>
          <button className="btn btn-filled btn-sm" onClick={() => setEditing("new")}><Icon name="plus" size={16} stroke={2.4} />Watchlist</button>
          <span className="mon-cmd-sep" aria-hidden />
          <button className="btn btn-plain btn-sm mon-signout" onClick={signOut}><Icon name="logout" size={15} stroke={2} /><span className="mon-signout-t">Sign Out</span></button>
        </div>
      </Hero>
      <LeadTile n={k?.rumours} dismissed={data?.dismissed} rumours={data?.rumours ?? []} />
      </div>

      {banner && (
        <div className={`mon-banner sev-${banner.severity}`} role="alert">
          <span className="mon-banner-i"><Icon name="warning" size={18} stroke={2.2} /></span>
          <div className="row-main"><strong>{banner.title}</strong><div className="footnote secondary">{banner.body}</div></div>
          <button className="btn btn-sm btn-destructive" onClick={() => { setSel(banner.rumourId); setBanner(null); void api("/api/monitor/alerts", { json: { ids: [banner.id] } }).then(() => { void load(); window.dispatchEvent(new Event("tabbat:alerts")); }); }}>Open</button>
          <button className="btn btn-plain btn-sm btn-icon" onClick={() => setBanner(null)} aria-label="Dismiss alert"><Icon name="xmark" size={16} /></button>
        </div>
      )}

      <div className="mon-kpis stagger">
        {tiles.map(([key, label, v, icon, foot], i) => (
          <div key={key} className={`tile mon-kpi spotlight k-${key}${key === "critical" && v ? " hot" : ""}`} onPointerMove={spotlight}>
            <div className="mon-kpi-top"><span className="tile-label mon-kpi-label"><b>{`0${i + 2}`}</b> {label}</span><span className="mon-kpi-icon"><Icon name={icon} size={16} stroke={2.1} /></span></div>
            <div className="mon-kpi-value">{v === undefined ? <span className="skeleton" style={{ display: "block", width: 54, height: 34 }} /> : <CountUp value={v} />}</div>
            <div className="mon-kpi-foot">{foot || " "}</div>
          </div>
        ))}
      </div>

      <div className="mon-ctl">
      <div className="tile mon-bar">
        <div className="tile-label mon-bar-label"><b>06</b> Watchlists</div>
        <div className="mon-wls" role="tablist" aria-label="Watchlists">
          <button role="tab" aria-selected={!wl} className={`mon-wl${!wl ? " on" : ""}`} onClick={() => { setWl(null); setSel(null); }}><Icon name="globe" size={14} stroke={2.2} />All watchlists</button>
          {data?.watchlists.map((w) => (
            <button key={w.id} role="tab" aria-selected={wl === w.id} className={`mon-wl${wl === w.id ? " on" : ""}${w.active ? "" : " paused"}`} onClick={() => { setWl(w.id); setSel(null); }}>
              <Icon name={w.kind === "campaign" ? "person" : "list"} size={14} stroke={2.2} />{w.name}
              {w.critical > 0 && <span className="mon-wl-crit">{w.critical}</span>}
              {!w.active && <span className="caption tertiary">paused</span>}
            </button>
          ))}
          {!data && [0, 1].map((i) => <span key={i} className="skeleton mon-wl-skel" />)}
        </div>
        {selectedWl && <button className="btn btn-gray btn-sm" onClick={() => setEditing(selectedWl)}><Icon name="gear" size={15} />Edit</button>}
      </div>

      {data && <SourcesStrip s={data.sources} notTracked={k?.notTracked ?? 0} lastRun={data.lastRun} running={running} />}
      </div>
      {sampleOnly && <p className="mon-sample"><Icon name="info" size={15} stroke={2.2} />Sample data: the candidate, accounts, channels and outlets shown are fictional. Add a watchlist to monitor real sources.</p>}

      <div className="mon-split">
        <section aria-label="Rumours" className="mon-list">
          <div className="mon-list-head">
            <span className="tile-label"><b>08</b> Ranked by harm</span>
            {data && <span className="caption tertiary tabular">{data.rumours.length} open</span>}
          </div>
          {!data && [0, 1, 2, 3].map((i) => <div key={i} className="card mon-card-skel" aria-hidden><div className="skeleton" style={{ width: "38%" }} /><div className="skeleton" style={{ width: "92%", marginTop: 14 }} /><div className="skeleton" style={{ width: "70%", marginTop: 8 }} /><div className="skeleton" style={{ width: "55%", marginTop: 16 }} /></div>)}
          {data && data.rumours.length === 0 && (
            <div className="card mon-empty">
              <Radar size={150} blips={false} />
              <p className="headline">No rumours found</p>
              <p className="subhead secondary">Tabbat searches every few minutes. Anything matching your watchlists appears here, ranked by harm.</p>
            </div>
          )}
          <div className="mon-cards stagger">
            {data?.rumours.map((r) => (
              <RumourCard key={r.id} r={r} on={sel === r.id} fresh={fresh.has(r.id)} onClick={() => setSel(r.id)} />
            ))}
          </div>
        </section>
        <section aria-label="Rumour detail" className={`mon-detail${sel ? " open" : ""}`}>
          {detail && detail.rumour.id === sel ? (
            <RumourDetail key={detail.rumour.id} d={detail} onBack={() => setSel(null)} onChanged={() => { void load(); void loadDetail(detail.rumour.id); }} toast={toast.show} />
          ) : sel ? (
            <div className="card mon-d mon-d-skel" aria-busy="true" aria-label="Loading rumour">
              <div className="mon-d-skel-head"><div className="skeleton mon-d-skel-ring" /><div style={{ flex: 1 }}><div className="skeleton" style={{ width: "40%" }} /><div className="skeleton" style={{ width: "90%", height: 22, marginTop: 12 }} /><div className="skeleton" style={{ width: "65%", height: 22, marginTop: 8 }} /></div></div>
              <div className="skeleton" style={{ width: 320, maxWidth: "100%", height: 38, marginTop: 22 }} />
              <div className="mon-d-skel-graph"><Radar size={180} /><span className="caption">Mapping how it spread…</span></div>
            </div>
          ) : (
            <div className="card mon-empty">
              <Radar size={150} blips={false} />
              <p className="headline">Select a rumour</p>
              <p className="subhead secondary">See how it spread, who is carrying it, and what to do about it.</p>
            </div>
          )}
        </section>
      </div>

      <AlertsSheet open={alertsOpen} onClose={() => setAlertsOpen(false)} alerts={data?.alerts ?? []} onOpen={(id) => { setSel(id); setAlertsOpen(false); }} onRead={async () => { await api("/api/monitor/alerts", { json: { ids: "all" } }); await load(); window.dispatchEvent(new Event("tabbat:alerts")); }} channels={data?.sources.alerts} />
      {editing && <WatchlistSheet w={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(w, deleted) => { setEditing(null); toast.show(deleted ? "Watchlist deleted" : "Watchlist saved. Searching now."); if (deleted) setWl(null); else setWl(w!.id); void load(); }} />}
      {toast.node}
    </div>
  );
}

/** Lime headline tile: how many rumours are open, with one bar per rumour showing its harm score. */
function LeadTile({ n, dismissed, rumours }: { n?: number; dismissed?: number; rumours: Summary[] }) {
  const bars = rumours.slice(0, 16);
  return (
    <div className="tile tile-lime mon-lead">
      <div className="tile-label">01 Rumours tracked</div>
      <div className="tile-num mon-lead-num">{n === undefined ? "–" : <CountUp value={n} />}</div>
      <div className="mon-lead-sub">{dismissed === undefined ? "Loading" : `${dismissed} dismissed`}</div>
      {bars.length > 0 && (
        <>
          <div className="mon-lead-bars" aria-hidden>{bars.map((r) => <i key={r.id} style={{ height: `${Math.max(6, r.score)}%` }} />)}</div>
          <div className="tile-label mon-lead-foot">Harm score, highest first</div>
        </>
      )}
    </div>
  );
}

function SourcesStrip({ s, notTracked, lastRun, running }: { s: Overview["sources"]; notTracked: number; lastRun: Overview["lastRun"]; running: boolean }) {
  const items: [string, boolean, string, IconName][] = [
    ["News outlets", s.news.ready, s.news.note, "doc"],
    ["X search", s.x.ready, s.x.note, "at"],
    ["Telegram", s.telegram.ready, s.telegram.note, "bubble"],
    ["Browser", s.browser.ready, s.browser.note, "globe"],
  ];
  return (
    <div className="tile mon-sources">
      <span className={`tile-label mon-sources-k${running ? " on" : ""}`}><b>07</b> Sensors<Icon name="radar" size={15} stroke={2} /></span>
      <div className="mon-sources-list">
        {items.map(([n, ok, note]) => <span key={n} className={`mon-src${ok ? " ok" : ""}`} title={note}><i />{n}</span>)}
      </div>
      <span className="mon-src-note">
        {notTracked ? <span>{notTracked} opinion or ordinary posts not tracked</span> : null}
        <span className="mon-src-time"><Icon name="clock" size={13} stroke={2.2} />{running ? "Searching now…" : lastRun ? `Last search ${ago(lastRun.at)}` : "Not searched yet"}</span>
      </span>
    </div>
  );
}

function RumourCard({ r, on, fresh, onClick }: { r: Summary; on: boolean; fresh: boolean; onClick: () => void }) {
  return (
    <button className={`mon-card spotlight sev-${r.severity}${on ? " on" : ""}${fresh ? " fresh" : ""}`} onClick={onClick} onPointerMove={spotlight} aria-current={on}>
      <div className="mon-card-top">
        <span className={`mon-sev sev-${r.severity}`}><i />{SEV_LABEL[r.severity]}</span>
        <span className={`pill ${OUTCOME[r.outcome]?.cls ?? ""}`}>{OUTCOME[r.outcome]?.label}</span>
        {r.status !== "new" && <span className="pill">{STATUS[r.status]}</span>}
        {fresh && <span className="pill pill-blue pill-live">Updated</span>}
        <span className="caption tertiary mon-card-time">{timeAgo(r.lastSeen)}</span>
      </div>
      <div className="mon-card-body">
        <p className="mon-claim">{r.claim}</p>
        <span className={`mon-score sev-${r.severity}`} style={{ ["--v" as string]: r.score }} aria-label={`Harm score ${r.score} out of 100`}><b>{r.score}</b></span>
      </div>
      <div className="mon-card-meta">
        <PlatformChips list={r.platforms} />
        <span><strong>{nf(r.posts)}</strong> post{r.posts === 1 ? "" : "s"}</span>
        {r.reach > 0 && <span><strong>{nf(r.reach)}</strong> interactions</span>}
        {r.lastHour > 0 && <span className="mon-hot"><Icon name="flame" size={13} stroke={2.2} />{r.lastHour} in the last hour</span>}
        {r.debunks > 0 && <span className="mon-ok"><Icon name="check" size={13} stroke={2.6} />{r.debunks} correction{r.debunks === 1 ? "" : "s"}</span>}
        <span className="mon-card-end">
          <span className="mon-stack" aria-hidden>{r.avatars.map((a) => <img key={a} src={a} alt="" />)}</span>
          <span className={`mon-spark-wrap sev-${r.severity}`}><Spark data={r.timeline} /></span>
        </span>
      </div>
    </button>
  );
}

function RumourDetail({ d, onBack, onChanged, toast }: { d: Detail; onBack: () => void; onChanged: () => void; toast: (s: string, i?: IconName) => void }) {
  const r = d.rumour;
  const [tab, setTab] = useState<"spread" | "posts" | "accounts" | "respond">("spread");
  const [focus, setFocus] = useState<string | null>(null);
  const postRefs = useRef(new Map<string, HTMLElement>());
  const multi = d.graph.platforms.length;

  useEffect(() => {
    if (tab === "posts" && focus) postRefs.current.get(focus)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [tab, focus]);

  async function setStatus(status: string, note?: string) {
    try {
      await api(`/api/monitor/rumours/${r.id}`, { json: { status, note } });
      toast(status === "dismissed" ? "Dismissed. It will not alert again." : "Marked as handled.");
      onChanged();
      if (status === "dismissed") onBack();
    } catch (e) {
      toast((e as Error).message, "warning");
    }
  }

  const stats: [string, number, IconName][] = [
    ["Posts", r.posts, "doc"],
    ["Interactions", r.reach, "eye"],
    ["Accounts", r.accounts, "people"],
    ["Last hour", r.lastHour, "flame"],
  ];

  return (
    <div className={`card mon-d sev-${r.severity}`}>
      <button className="btn btn-plain btn-sm mon-back" onClick={onBack}><Icon name="chevron" size={16} style={{ transform: "rotate(180deg)" }} />Rumours</button>
      <div className="mon-d-head">
        <div className={`mon-ring sev-${r.severity}`} style={{ ["--v" as string]: r.score }} aria-label={`Severity ${SEV_LABEL[r.severity]}, ${r.score} out of 100`}><span><CountUp value={r.score} /></span><small>{SEV_LABEL[r.severity]}</small></div>
        <div className="row-main">
          <div className="hstack wrap" style={{ gap: 6, marginBottom: 8 }}>
            <span className={`pill ${OUTCOME[r.outcome]?.cls ?? ""}`}>{OUTCOME[r.outcome]?.label}</span>
            <span className="pill">{STATUS[r.status]}</span>
            <span className="pill">{d.watchlist.name}</span>
            {r.sample && <span className="pill pill-orange">Sample</span>}
          </div>
          <h2 className="title-2 mon-d-claim">{r.claim}</h2>
          <div className="mon-reasons">{r.reasons.map((x) => <span key={x}>{x}</span>)}</div>
        </div>
      </div>

      <div className="mon-d-stats stagger">
        {stats.map(([label, v, icon]) => (
          <div key={label} className={`mon-d-stat${label === "Last hour" && v > 0 ? " hot" : ""}`}>
            <span className="mon-d-stat-k"><Icon name={icon} size={13} stroke={2.2} />{label}</span>
            <span className="mon-d-stat-v tabular">{v >= 10_000 ? nf(v) : <CountUp value={v} />}</span>
          </div>
        ))}
      </div>

      {d.factCheck && (
        <div className="mon-note indigo">
          <Icon name="seal" style={{ color: "var(--indigo)", flex: "none" }} />
          <div className="row-main"><strong className="subhead">Fact-check: rated {d.factCheck.rating.replace("-", " ")}</strong><div className="footnote secondary">{d.factCheck.summary}</div></div>
        </div>
      )}

      <div className="mon-tabs">
        <Segmented label="View" value={tab} onChange={setTab} options={[
          { value: "spread", label: multi > 1 ? `Spread · ${multi} platforms` : "Spread" },
          { value: "posts", label: `Posts · ${d.findings.length}` },
          { value: "accounts", label: `Accounts · ${d.spreaders.length}` },
          { value: "respond", label: "Respond" },
        ]} />
        <div className="hstack" style={{ gap: 6 }}>
          {r.status !== "actioned" && <button className="btn btn-gray btn-sm" onClick={() => setStatus("actioned")}><Icon name="check" size={15} stroke={2.4} />Mark handled</button>}
          <button className="btn btn-plain btn-sm" onClick={() => setStatus("dismissed", "Not a rumour worth action")}>Dismiss</button>
        </div>
      </div>

      <div className="mon-pane" key={tab}>
      {tab === "spread" && (
        <>
          <SpreadGraph rumourId={r.id} graph={d.graph} severity={r.severity} score={r.score} selected={focus} onSelect={(id) => { setFocus(id); setTab("posts"); }} />
          <RecStrip recs={d.recommendations} onPick={() => setTab("respond")} />
        </>
      )}
      {tab === "posts" && (
        <div className="mon-posts stagger">
          {d.findings.map((f) => (
            <article key={f.id} ref={(el) => { if (el) postRefs.current.set(f.id, el); }} className={`mon-post${focus === f.id ? " on" : ""}${f.stance === "debunking" ? " good" : ""}`}>
              <header>
                <Avatar src={f.author?.avatar} name={f.author?.name ?? f.outlet} size={42} />
                <div className="row-main">
                  <div className="mon-post-who">
                    <strong>{f.author?.name ?? f.outlet}</strong>
                    {f.author?.verified && <Icon name="seal" size={14} stroke={2.2} style={{ color: "var(--tint)" }} label="Verified account" />}
                    {f.author?.handle && <span className="secondary">{f.author.handle}</span>}
                    {f.author?.followers ? <span className="tertiary">· {nf(f.author.followers)} followers</span> : null}
                  </div>
                  <div className="mon-post-where">
                    <span className="mon-plat" style={{ ["--pc" as string]: PLATFORM[f.source].color }}>{PLATFORM[f.source].glyph}</span>
                    {f.outlet}{f.major ? " · major outlet" : ""} · {new Date(f.publishedAt).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
                <span className={`pill ${f.stance === "debunking" ? "pill-green" : f.stance === "reporting" ? "pill-blue" : "pill-orange"}`}>{f.stance === "debunking" ? "Correcting it" : f.stance === "reporting" ? "Reporting it" : "Spreading it"}</span>
              </header>
              {f.title && <p className="headline" style={{ margin: "12px 0 0" }}>{f.title}</p>}
              <p className="mon-post-text">{f.text}</p>
              {(f.media?.length || f.shot) && (
                <div className="mon-media">
                  {f.media?.map((m) => <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" className="mon-thumb"><img src={m.url} alt={m.alt ?? "Image in the post"} /><span>{m.kind === "link-preview" ? "Link preview" : "Image"}</span></a>)}
                  {f.shot && <a href={f.shot} target="_blank" rel="noopener noreferrer" className="mon-thumb"><img src={f.shot} alt="Screenshot of the page" /><span>Page capture</span></a>}
                </div>
              )}
              <footer>
                <span className={`pill ${OUTCOME[f.outcome]?.cls ?? ""}`}>{OUTCOME[f.outcome]?.label}{f.checkCode ? ` · ${f.checkCode}` : ""}</span>
                {f.engagement ? <span className="footnote secondary">{nf(f.engagement)} interactions</span> : null}
                {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer" className="btn btn-plain btn-sm" style={{ marginLeft: "auto" }}>Open post<Icon name="external" size={14} stroke={2.2} /></a>}
              </footer>
            </article>
          ))}
        </div>
      )}
      {tab === "accounts" && (
        <div className="mon-accts">
          <p className="footnote secondary mon-privacy"><Icon name="lock" size={14} stroke={2.2} />Public account details as each platform shows them, ordered by reach. Viewing this is recorded in the audit log.</p>
          <div className="list stagger">
            {d.spreaders.map((s) => (
              <div className="row mon-acct" key={(s.handle ?? s.name ?? "") + s.first}>
                <Avatar src={s.avatar} name={s.name} size={42} />
                <div className="row-main">
                  <div className="mon-post-who"><strong>{s.name ?? s.handle}</strong>{s.verified && <Icon name="seal" size={14} stroke={2.2} style={{ color: "var(--tint)" }} label="Verified account" />}{s.handle && <span className="secondary">{s.handle}</span>}</div>
                  <div className="mon-post-where"><PlatformChips list={s.platforms as M.SourceKind[]} />{s.posts} post{s.posts === 1 ? "" : "s"}{s.followers ? ` · ${nf(s.followers)} followers` : ""}{s.reach ? ` · ${nf(s.reach)} interactions` : ""} · first {ago(s.first)}{s.kind ? ` · ${s.kind}` : ""}</div>
                </div>
                <span className={`pill ${s.debunker ? "pill-green" : s.platforms.length > 1 ? "pill-red" : ""}`}>{s.debunker ? "Correcting" : s.platforms.length > 1 ? "Cross-platform" : "Spreading"}</span>
                {s.url && <a className="btn btn-plain btn-sm btn-icon" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.name ?? s.handle} profile`}><Icon name="external" size={16} /></a>}
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === "respond" && <Respond d={d} onChanged={onChanged} toast={toast} />}
      </div>
    </div>
  );
}

function RecStrip({ recs, onPick }: { recs: Detail["recommendations"]; onPick: () => void }) {
  const top = recs.filter((x) => x.recommended);
  if (!top.length) return null;
  return (
    <div className="mon-recstrip">
      <span className="mon-recstrip-k"><Icon name="sparkles" size={15} stroke={2} />Recommended next steps</span>
      {top.map((x) => <button key={x.id} className="chip" onClick={onPick}><Icon name={ACTION_ICON[x.id]} size={14} stroke={2.2} />{x.label}</button>)}
    </div>
  );
}

function Respond({ d, onChanged, toast }: { d: Detail; onChanged: () => void; toast: (s: string, i?: IconName) => void }) {
  const r = d.rumour;
  const first = d.recommendations.find((x) => x.recommended)?.id ?? d.recommendations[0]?.id ?? "custom";
  const [action, setAction] = useState<ActionId>(first);
  const [lang, setLang] = useState<Lang>("en");
  const [tone, setTone] = useState<"neutral" | "formal" | "warm" | "urgent">("neutral");
  const [length, setLength] = useState<"short" | "medium" | "long">("short");
  const [instructions, setInstructions] = useState("");
  const [draft, setDraft] = useState<Draft | null>(() => [...r.drafts].reverse().find((x) => x.status === "draft") ?? null);
  const [title, setTitle] = useState(draft?.title ?? "");
  const [body, setBody] = useState(draft?.body ?? "");
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState<"draft" | "refine" | "approve" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const approved = r.drafts.filter((x) => x.status === "approved");
  const limit = action === "reply-x" ? 280 : 6000;

  const use = (x: Draft) => { setDraft(x); setTitle(x.title ?? ""); setBody(x.body); setAction(x.action); setLang(x.lang); };

  async function run(kind: "draft" | "refine", extra?: string) {
    setBusy(kind);
    setErr(null);
    try {
      const x = await api<Draft>(`/api/monitor/rumours/${r.id}/drafts`, {
        json: { action, lang, tone, length, instructions: kind === "refine" ? extra ?? ask : instructions || undefined, previous: kind === "refine" ? { title, body } : undefined },
      });
      use(x);
      setAsk("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    if (!draft) return;
    setBusy("approve");
    setErr(null);
    try {
      const x = await api<Draft>(`/api/monitor/rumours/${r.id}/drafts/${draft.id}`, { json: { title, body } });
      toast(x.outcomeNote ?? "Approved");
      setDone(x.outcomeNote ?? "Approved");
      setTimeout(() => setDone(null), 4500);
      setDraft(null);
      setBody("");
      setTitle("");
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    const text = `${title ? `${title}\n\n` : ""}${body}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="mon-respond">
      <p className="mon-step"><b>1</b>Choose what to do</p>
      <div className="mon-actions" role="radiogroup" aria-label="Actions">
        {d.recommendations.map((x) => (
          <button key={x.id} role="radio" aria-checked={action === x.id} className={`mon-action${action === x.id ? " on" : ""}`} onClick={() => setAction(x.id)}>
            <span className="mon-action-i"><Icon name={ACTION_ICON[x.id]} size={18} stroke={2} /></span>
            <span className="row-main">
              <span className="mon-action-t">{x.label}{x.recommended && <span className="mon-recbadge">Recommended</span>}</span>
              <span className="mon-action-r">{x.reason}</span>
            </span>
          </button>
        ))}
      </div>

      <p className="mon-step"><b>2</b>Shape the draft</p>
      <div className="mon-opts">
        <label className="mon-field"><span>Language</span>
          <select className="select" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}</select>
        </label>
        <label className="mon-field"><span>Tone</span>
          <select className="select" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}><option value="neutral">Neutral</option><option value="formal">Formal</option><option value="warm">Warm</option><option value="urgent">Urgent</option></select>
        </label>
        <label className="mon-field"><span>Length</span>
          <select className="select" value={length} onChange={(e) => setLength(e.target.value as typeof length)}><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select>
        </label>
      </div>
      <label className="mon-field mon-field-wide"><span>{action === "custom" ? "What should Tabbat draft?" : "Anything to add? (optional)"}</span>
        <textarea className="input" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={action === "custom" ? "e.g. A WhatsApp broadcast for our ward coordinators, in Hausa" : "e.g. Mention that our rally on Saturday is going ahead"} maxLength={1000} />
      </label>
      <button className="btn btn-filled" onClick={() => run("draft")} disabled={busy !== null || (action === "custom" && !instructions.trim())}>
        {busy === "draft" ? <span className="mon-spin" /> : <Icon name="sparkles" size={17} stroke={2} />}{draft ? "Draft again" : "Draft it"}
      </button>

      {draft && (
        <div className="mon-draft">
          <div className="mon-draft-head">
            <p className="mon-step" style={{ margin: 0 }}><b>3</b>Review and approve</p>
            <span className="pill">{draft.generator === "tabbat-model" ? "Tabbat model" : draft.generator === "claude" ? "Claude" : "Template"}</span>
            <span className="pill">{LANG_NAMES[draft.lang]}</span>
          </div>
          {draft.generator === "template" && <p className="footnote secondary" style={{ margin: "0 0 8px" }}>The writing model is not connected, so this is a template built from the evidence. Edit it freely; parts marked [check: …] need a person.</p>}
          {action !== "reply-x" && action !== "share-factcheck" && <input className="input mon-draft-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Title" />}
          <textarea className="input mon-draft-body" rows={action === "reply-x" ? 4 : 10} value={body} onChange={(e) => setBody(e.target.value.slice(0, limit))} aria-label="Draft text" />
          <div className="mon-draft-meta">
            <span className={`footnote ${body.length > limit - 20 ? "red-text" : "tertiary"}`}>{body.length}/{limit}</span>
            {/\[check:/.test(body) && <span className="footnote" style={{ color: "var(--orange-text)" }}><Icon name="warning" size={13} stroke={2.2} /> Has parts to confirm</span>}
          </div>
          <div className="mon-refine">
            <div className="mon-quick">{QUICK.map((q) => <button key={q} className="chip" onClick={() => run("refine", q)} disabled={busy !== null}>{q}</button>)}</div>
            <form className="mon-ask" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) void run("refine"); }}>
              <input className="input" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask for changes, e.g. “mention the official hotline”" aria-label="Ask for changes" />
              <button className="btn btn-tinted" disabled={!ask.trim() || busy !== null}>{busy === "refine" ? <span className="mon-spin" /> : <Icon name="sparkles" size={16} stroke={2} />}Revise</button>
            </form>
          </div>
          {draft.sources.length > 0 && (
            <div className="mon-sources-used"><span className="footnote secondary">Based on:</span>{draft.sources.map((s) => <span key={s.label} className="pill">{s.ref ? <span className="mono">{s.ref}</span> : null} {s.label}</span>)}</div>
          )}
          {err && <div className="mon-note red" role="alert"><Icon name="warning" style={{ color: "var(--red)" }} />{err}</div>}
          <div className="mon-draft-actions">
            <button className="btn btn-gray" onClick={copy}><Icon name={copied ? "check" : "copy"} size={16} stroke={2} />{copied ? "Copied" : "Copy"}</button>
            <button className="btn btn-green" onClick={approve} disabled={busy !== null || !body.trim()}>{busy === "approve" ? <span className="mon-spin" /> : <Icon name="check" size={17} stroke={2.6} />}{APPROVE_LABEL[draft.action] ?? "Approve"}</button>
          </div>
        </div>
      )}
      {done && (
        <div className="mon-success" role="status">
          <span className="mon-success-i"><Icon name="check" size={22} stroke={3} /></span>
          <div className="row-main"><strong>Approved and on its way</strong><div className="footnote secondary">{done}</div></div>
        </div>
      )}
      {!draft && err && <div className="mon-note red" role="alert"><Icon name="warning" style={{ color: "var(--red)" }} />{err}</div>}

      {approved.length > 0 && (
        <>
          <p className="mon-step"><b className="ok"><Icon name="check" size={12} stroke={3} /></b>Done</p>
          <div className="list">
            {approved.reverse().map((x) => (
              <div key={x.id} className="row" style={{ alignItems: "flex-start" }}>
                <Icon name="check" size={18} stroke={2.6} style={{ color: "var(--green)", marginTop: 2 }} />
                <div className="row-main"><strong className="subhead">{d.recommendations.find((y) => y.id === x.action)?.label ?? x.action}</strong><div className="footnote secondary">{x.outcomeNote}</div><div className="footnote tertiary" style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{x.body.slice(0, 220)}{x.body.length > 220 ? "…" : ""}</div></div>
                <span className="caption tertiary">{x.approvedAt ? timeAgo(x.approvedAt) : ""}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function AlertsSheet({ open, onClose, alerts, onOpen, onRead, channels }: { open: boolean; onClose: () => void; alerts: Overview["alerts"]; onOpen: (rumourId: string) => void; onRead: () => Promise<void>; channels?: Overview["sources"]["alerts"] }) {
  const [perm, setPerm] = useState<string>("default");
  useEffect(() => {
    if ("Notification" in window) setPerm(Notification.permission);
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Alerts" action={<button className="btn btn-plain" onClick={() => void onRead()}>Mark all read</button>}>
      <div className="mon-alert-cfg">
        <span className="footnote secondary">Also sent to:</span>
        {channels && Object.entries(channels).map(([k, v]) => <span key={k} className={`mon-src${v ? " ok" : ""}`}><i />{k === "webhook" ? "Webhook" : k === "telegram" ? "Telegram" : "WhatsApp"}</span>)}
        {"Notification" in (typeof window === "undefined" ? {} : window) && perm !== "granted" && (
          <button className="btn btn-tinted btn-sm" onClick={async () => setPerm(await Notification.requestPermission())} disabled={perm === "denied"}>{perm === "denied" ? "Desktop alerts blocked" : "Turn on desktop alerts"}</button>
        )}
        {perm === "granted" && <span className="pill pill-green">Desktop alerts on</span>}
      </div>
      {alerts.length === 0 ? <Empty icon="bell" title="No alerts yet">You are alerted when a rumour reaches each watchlist&rsquo;s alert level.</Empty> : (
        <div className="list stagger mon-alerts">
          {alerts.map((a) => (
            <button key={a.id} className={`row row-button mon-alert${a.read ? "" : " unread"}`} onClick={() => onOpen(a.rumourId)} style={{ alignItems: "flex-start" }}>
              <span className={`mon-alert-i sev-${a.severity}`}><Icon name="warning" size={16} stroke={2.2} /></span>
              <div className="row-main">
                <strong className="subhead">{a.title}</strong>
                <div className="footnote secondary" style={{ marginTop: 2 }}>{a.body}</div>
                <div className="caption tertiary" style={{ marginTop: 4 }}>{timeAgo(a.at)} · {a.deliveries.map((x) => `${x.channel}${x.ok ? "" : " (failed)"}`).join(", ")}</div>
              </div>
              <Icon name="chevron" size={16} style={{ color: "var(--label-3)", marginTop: 4 }} />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function Terms({ value, onChange, placeholder, label }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; label: string }) {
  const [t, setT] = useState("");
  const add = () => {
    const parts = t.split(",").map((x) => x.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...value, ...parts])].slice(0, 20));
    setT("");
  };
  return (
    <div className="mon-terms">
      {value.map((v) => <span key={v} className="chip mon-term">{v}<button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${v}`}><Icon name="xmark" size={12} stroke={2.6} /></button></span>)}
      <input className="input" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} onBlur={add} placeholder={placeholder} aria-label={label} />
    </div>
  );
}

function WatchlistSheet({ w, onClose, onSaved }: { w: M.Watchlist | null; onClose: () => void; onSaved: (w: M.Watchlist | null, deleted?: boolean) => void }) {
  const [name, setName] = useState(w?.name ?? "");
  const [kind, setKind] = useState<"campaign" | "topic">(w?.kind ?? "campaign");
  const [terms, setTerms] = useState<string[]>(w?.terms ?? []);
  const [context, setContext] = useState<string[]>(w?.context ?? []);
  const [news, setNews] = useState(w?.sources.news ?? true);
  const [x, setX] = useState(w?.sources.x ?? true);
  const [tg, setTg] = useState<string[]>(w?.sources.telegram ?? []);
  const [sites, setSites] = useState<string[]>(w?.sources.sites ?? []);
  const [level, setLevel] = useState<M.Severity>(w?.alertLevel ?? "high");
  const [active, setActive] = useState(w?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const valid = useMemo(() => name.trim() && terms.length, [name, terms]);

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const body = { name, kind, terms, context, sources: { news, x, telegram: tg, sites }, alertLevel: level, active };
      const out = await api<M.Watchlist>(w ? `/api/monitor/watchlists/${w.id}` : "/api/monitor/watchlists", { method: w ? "PUT" : "POST", json: body });
      onSaved(out);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!w || !confirm(`Delete “${w.name}” and everything it found?`)) return;
    await api(`/api/monitor/watchlists/${w.id}`, { method: "DELETE" });
    onSaved(null, true);
  }

  return (
    <Sheet open onClose={onClose} title={w ? "Edit watchlist" : "New watchlist"} action={<button className="btn btn-plain" style={{ fontWeight: 600 }} onClick={save} disabled={!valid || busy}>{busy ? "Saving…" : "Save"}</button>}>
      <div className="stack" style={{ gap: 14 }}>
        <label className="mon-field mon-field-wide"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Our governorship campaign" maxLength={80} /></label>
        <Segmented label="Type" value={kind} onChange={setKind} options={[{ value: "campaign", label: "Campaign" }, { value: "topic", label: "Topic" }]} />
        <div className="mon-field mon-field-wide"><span>Search for (names, hashtags, phrases)</span><Terms value={terms} onChange={setTerms} placeholder="Type and press Enter" label="Search terms" /></div>
        <div className="mon-field mon-field-wide"><span>Only if the post also mentions (optional)</span><Terms value={context} onChange={setContext} placeholder="e.g. Kano, governorship" label="Context words" /></div>
        <div className="mon-field mon-field-wide"><span>Sources</span>
          <div className="list">
            <div className="row"><span className="row-main">Major news outlets and Google News</span><Switch checked={news} onChange={setNews} label="News outlets" /></div>
            <div className="row"><span className="row-main">X search <span className="footnote tertiary">(needs X API search access)</span></span><Switch checked={x} onChange={setX} label="X search" /></div>
          </div>
        </div>
        <div className="mon-field mon-field-wide"><span>Public Telegram channels</span><Terms value={tg} onChange={setTg} placeholder="@channel or t.me/channel" label="Telegram channels" /></div>
        <div className="mon-field mon-field-wide"><span>Sites to search in the browser (use {"{q}"} for the search words)</span><Terms value={sites} onChange={setSites} placeholder="https://example.ng/?s={q}" label="Site searches" /></div>
        <div className="mon-field mon-field-wide"><span>Alert me at</span>
          <Segmented label="Alert level" value={level} onChange={setLevel} options={[{ value: "critical", label: "Critical only" }, { value: "high", label: "High and up" }, { value: "medium", label: "Medium and up" }]} />
        </div>
        <div className="row" style={{ padding: "4px 0" }}><span className="row-main">Searching</span><Switch checked={active} onChange={setActive} label="Watchlist active" /></div>
        <p className="footnote secondary" style={{ margin: 0 }}>Tabbat tracks false claims, not critics: opinion posts are never collected. Account details are kept only for posts that carry a rumour, are visible to signed-in staff only, and are deleted after 30 days.</p>
        {err && <div className="mon-note red" role="alert"><Icon name="warning" style={{ color: "var(--red)" }} />{err}</div>}
        {w && <button className="btn btn-destructive" onClick={remove}><Icon name="trash" size={16} />Delete watchlist</button>}
      </div>
    </Sheet>
  );
}
