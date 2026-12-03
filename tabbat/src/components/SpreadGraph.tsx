"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EdgeKind, GraphNode, SpreadGraph as Graph } from "@/lib/monitor/graph";
import type { Severity, SourceKind } from "@/lib/monitor/types";
import { Icon } from "./Icon";

/**
 * How a rumour travelled, as a network: the rumour at the centre, one cluster
 * per platform, each post drawn as its author's picture, and connections that
 * show copied text, links between posts and the same account on several
 * platforms. Replays in the order the posts appeared.
 */

// Wide layout for desktop; a taller one for phones so posts stay legible.
interface Dims { W: number; H: number; CX: number; CY: number; RX: number; RY: number }
const WIDE: Dims = { W: 960, H: 580, CX: 480, CY: 296, RX: 300, RY: 175 };
const TALL: Dims = { W: 520, H: 700, CX: 260, CY: 360, RX: 150, RY: 235 };

export const PLATFORM: Record<SourceKind, { name: string; color: string; glyph: string }> = {
  x: { name: "X", color: "#e2e8f0", glyph: "𝕏" },
  telegram: { name: "Telegram", color: "#38bdf8", glyph: "✈" },
  news: { name: "News", color: "#fbbf24", glyph: "▤" },
  web: { name: "Web", color: "#a78bfa", glyph: "◍" },
  tip: { name: "Tips", color: "#34d399", glyph: "✉" },
  sample: { name: "Sample", color: "#94a3b8", glyph: "◇" },
};

export const EDGE: Record<EdgeKind, { name: string; color: string; dash?: string }> = {
  origin: { name: "First sighting", color: "#94a3b8", dash: "2 6" },
  copy: { name: "Copied text", color: "#60a5fa" },
  link: { name: "Links to post", color: "#f472b6", dash: "7 5" },
  account: { name: "Same account", color: "#facc15", dash: "1 5" },
  debunk: { name: "Correction", color: "#34d399" },
};

const SEV: Record<Severity, string> = { critical: "#ef4444", high: "#f97316", medium: "#eab308", low: "#22c55e" };

interface P { x: number; y: number; r: number }

function radius(n: GraphNode) {
  return 13 + Math.min(13, Math.log10(n.reach + 1) * 3.1);
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Deterministic layout: platform clusters on an ellipse, posts on a sunflower spiral, then relaxed so nothing overlaps. */
function layout(g: Graph, D: Dims) {
  const { W, H, CX, CY } = D;
  const order = g.platforms.map((p) => p.platform);
  const centers = new Map<SourceKind, { x: number; y: number }>();
  order.forEach((p, i) => {
    const a = order.length === 1 ? 0 : -Math.PI / 2 + (i * 2 * Math.PI) / order.length + (order.length === 2 ? Math.PI / 2 : 0);
    centers.set(p, { x: CX + Math.cos(a) * D.RX, y: CY + Math.sin(a) * D.RY });
  });
  const pos = new Map<string, P & { tx: number; ty: number }>();
  for (const p of order) {
    const c = centers.get(p)!;
    g.nodes.filter((n) => n.platform === p).forEach((n, k) => {
      const ang = k * 2.39996;
      const rr = 30 * Math.sqrt(k);
      const x = c.x + Math.cos(ang) * rr;
      const y = c.y + Math.sin(ang) * rr * 0.85;
      pos.set(n.id, { x, y, r: radius(n), tx: x, ty: y });
    });
  }
  const list = [...pos.values()];
  for (let it = 0; it < 140; it++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const min = a.r + b.r + 10;
        if (d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
      // Keep clear of the core.
      const a = list[i];
      const dc = Math.hypot(a.x - CX, a.y - CY);
      if (dc < 92 + a.r) { a.x = CX + ((a.x - CX) / dc) * (92 + a.r); a.y = CY + ((a.y - CY) / dc) * (92 + a.r); }
    }
    for (const a of list) {
      a.x += (a.tx - a.x) * 0.04; a.y += (a.ty - a.y) * 0.04;
      a.x = Math.max(a.r + 8, Math.min(W - a.r - 8, a.x));
      a.y = Math.max(a.r + 34, Math.min(H - a.r - 10, a.y));
    }
  }
  // Cluster halos fit their posts.
  const halos = order.map((p) => {
    const ns = g.nodes.filter((n) => n.platform === p).map((n) => pos.get(n.id)!);
    const x = ns.reduce((s, n) => s + n.x, 0) / ns.length;
    const y = ns.reduce((s, n) => s + n.y, 0) / ns.length;
    const r = Math.max(46, ...ns.map((n) => Math.hypot(n.x - x, n.y - y) + n.r + 16));
    return { platform: p, x, y, r, count: ns.length };
  });
  return { pos, halos };
}

/** A gentle curve that bends away from the core, so lines never cross the rumour. */
function curve(a: { x: number; y: number }, b: { x: number; y: number }, seed: string, { CX, CY }: Dims) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const toCore = a.x === CX && a.y === CY;
  const bend = Math.min(90, len * 0.22) * (toCore ? (hash(seed) % 2 ? 0.35 : -0.35) : 1);
  const c1 = { x: mx - (dy / len) * bend, y: my + (dx / len) * bend };
  const c2 = { x: mx + (dy / len) * bend, y: my - (dx / len) * bend };
  const c = toCore || Math.hypot(c1.x - CX, c1.y - CY) > Math.hypot(c2.x - CX, c2.y - CY) ? c1 : c2;
  return `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
}

function span(min: number) {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function SpreadGraph({ graph, severity, score, selected, onSelect, rumourId }: { graph: Graph; severity: Severity; score: number; selected?: string | null; onSelect?: (findingId: string) => void; rumourId?: string }) {
  const [tall, setTall] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const on = () => setTall(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const D = tall ? TALL : WIDE;
  const { W, H, CX, CY } = D;
  const { pos, halos } = useMemo(() => layout(graph, D), [graph, D]);
  const total = Math.max(1, graph.spanMinutes);
  const [clock, setClock] = useState(total);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [list, setList] = useState(false);
  const [reduce, setReduce] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  // Replay when a different rumour is opened; posts that arrive live just pop in.
  const key = rumourId ?? graph.nodes[0]?.id ?? "";

  useEffect(() => setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);

  function play(from = 0) {
    cancelAnimationFrame(raf.current);
    if (reduce) return setClock(total);
    const start = performance.now();
    const dur = Math.min(9000, 2600 + graph.nodes.length * 280);
    setPlaying(true);
    const step = (now: number) => {
      const f = Math.min(1, (now - start) / dur);
      // Ease out so the last posts settle gently.
      const e = 1 - Math.pow(1 - f, 2.2);
      setClock(from + (total - from) * e);
      if (f < 1) raf.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    setClock(from);
    raf.current = requestAnimationFrame(step);
  }
  useEffect(() => {
    if (!playing) setClock(total);
  }, [total]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!reduce) play(0);
    return () => cancelAnimationFrame(raf.current);
  }, [key, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = (id: string) => id === "rumour" || (graph.nodes.find((n) => n.id === id)?.t ?? 0) <= clock + 0.001;
  const shown = graph.nodes.filter((n) => visible(n.id));
  const focus = hover ?? selected ?? null;
  const touching = new Set(focus ? graph.edges.filter((e) => e.from === focus || e.to === focus).flatMap((e) => [e.from, e.to]) : []);
  const pt = (id: string) => (id === "rumour" ? { x: CX, y: CY } : pos.get(id)!);
  const hovered = hover ? graph.nodes.find((n) => n.id === hover) : undefined;
  const hp = hovered ? pos.get(hovered.id) : undefined;
  const kinds = [...new Set(graph.edges.map((e) => e.kind))];
  const label = `${graph.path} ${graph.nodes.length} posts on ${graph.platforms.length} platform${graph.platforms.length === 1 ? "" : "s"}, ${graph.edges.filter((e) => e.kind !== "origin").length} connections.`;

  if (!graph.nodes.length) return null;

  return (
    <div className="sg" ref={wrap}>
      <div className="sg-top">
        <div className="sg-hud">
          <span className="sg-hud-k"><i />Spread map<span className="sg-hud-n">{graph.nodes.length} posts · {graph.platforms.length} platform{graph.platforms.length === 1 ? "" : "s"} · {graph.edges.filter((e) => e.kind !== "origin").length} links</span></span>
          <p className="sg-path">{graph.path}</p>
        </div>
        <div className="sg-tools">
          <button type="button" className="sg-btn" onClick={() => (playing ? (cancelAnimationFrame(raf.current), setPlaying(false)) : play(clock >= total ? 0 : clock))} aria-label={playing ? "Pause replay" : "Replay how it spread"}>
            <Icon name={playing ? "pause" : "play"} size={14} stroke={2.4} />{playing ? "Pause" : "Replay"}
          </button>
          <button type="button" className="sg-btn" onClick={() => setList((v) => !v)} aria-pressed={list}>
            <Icon name={list ? "graph" : "list"} size={14} stroke={2.2} />{list ? "Graph" : "List"}
          </button>
        </div>
      </div>

      {list ? (
        <div className="sg-list" role="table" aria-label="Posts in the order they appeared">
          <div role="row" className="sg-list-head"><span role="columnheader">When</span><span role="columnheader">Where</span><span role="columnheader">Account</span><span role="columnheader">Connection</span></div>
          {graph.nodes.map((n) => {
            const into = graph.edges.find((e) => e.to === n.id) ?? graph.edges.find((e) => e.from === n.id && e.kind === "debunk");
            return (
              <button type="button" role="row" key={n.id} className={`sg-list-row${selected === n.id ? " on" : ""}`} onClick={() => onSelect?.(n.findingId)}>
                <span role="cell" className="tabular">{n.t < 1 ? "First" : `+${span(n.t)}`}</span>
                <span role="cell"><i className="sg-dot" style={{ background: PLATFORM[n.platform].color }} />{n.outlet}</span>
                <span role="cell">{n.label}{n.handle ? <span className="sg-muted"> {n.handle}</span> : null}</span>
                <span role="cell" className="sg-muted">{into ? into.why : ""}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="sg-stage">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={reduce ? "reduce" : undefined}>
            <defs>
              <pattern id="sg-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="rgba(148,163,184,.07)" strokeWidth="1" /></pattern>
              <radialGradient id="sg-core" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={SEV[severity]} stopOpacity=".95" />
                <stop offset="55%" stopColor={SEV[severity]} stopOpacity=".35" />
                <stop offset="100%" stopColor={SEV[severity]} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="sg-sweep-g" gradientUnits="userSpaceOnUse" x1={CX + Math.cos(-0.7) * 300} y1={CY + Math.sin(-0.7) * 300} x2={CX + 300} y2={CY}>
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity=".16" />
              </linearGradient>
              <radialGradient id="sg-vignette" cx="50%" cy="50%" r="70%"><stop offset="60%" stopColor="#020617" stopOpacity="0" /><stop offset="100%" stopColor="#020617" stopOpacity=".75" /></radialGradient>
              <filter id="sg-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              {graph.nodes.map((n) => { const p = pos.get(n.id)!; return <clipPath key={n.id} id={`sg-c-${n.id}`}><circle cx={p.x} cy={p.y} r={p.r - 2.5} /></clipPath>; })}
            </defs>
            <rect width={W} height={H} fill="url(#sg-grid)" />

            {/* Radar scope: range rings, crosshair and a slow sweep */}
            <g className="sg-scope" aria-hidden>
              {[0.5, 1, 1.5].map((k) => <ellipse key={k} cx={CX} cy={CY} rx={D.RX * k} ry={D.RY * k} fill="none" stroke="rgba(148,163,184,.09)" strokeDasharray={k === 1 ? undefined : "2 6"} />)}
              <path d={`M0 ${CY}H${W}M${CX} 0V${H}`} stroke="rgba(148,163,184,.06)" />
              {!reduce && (
                <g className="sg-sweep" style={{ transformOrigin: `${CX}px ${CY}px` }}>
                  <path d={`M${CX},${CY} L${CX + Math.cos(-0.7) * Math.hypot(W, H)} ${CY + Math.sin(-0.7) * Math.hypot(W, H)} A${Math.hypot(W, H)} ${Math.hypot(W, H)} 0 0 1 ${CX + Math.hypot(W, H)} ${CY} Z`} fill="url(#sg-sweep-g)" />
                  <path d={`M${CX},${CY} L${CX + Math.hypot(W, H)} ${CY}`} stroke="#22d3ee" strokeOpacity=".35" strokeWidth="1.2" />
                </g>
              )}
            </g>

            {/* Platform clusters */}
            {halos.map((h, i) => (
              <g key={h.platform} className="sg-halo" style={{ animationDelay: `${i * 120}ms` }}>
                <circle cx={h.x} cy={h.y} r={h.r} fill={PLATFORM[h.platform].color} fillOpacity=".035" stroke={PLATFORM[h.platform].color} strokeOpacity=".28" strokeDasharray="3 7" className="sg-orbit" style={{ transformOrigin: `${h.x}px ${h.y}px` }} />
                <text x={h.x} y={Math.max(16, h.y - h.r - 10)} textAnchor="middle" className="sg-halo-label" fill={PLATFORM[h.platform].color}>
                  {h.platform === "x" ? "𝕏 POSTS" : `${PLATFORM[h.platform].glyph}  ${PLATFORM[h.platform].name.toUpperCase()}`} · {h.count}
                </text>
              </g>
            ))}

            {/* Connections */}
            {graph.edges.map((e, i) => {
              if (!visible(e.from) || !visible(e.to)) return null;
              const a = pt(e.from), b = pt(e.to);
              const d = curve(a, b, `${e.from}${e.to}`, D);
              const dim = focus && !(e.from === focus || e.to === focus);
              const c = EDGE[e.kind];
              return (
                <g key={`${e.from}-${e.to}`} className={`sg-edge k-${e.kind}${dim ? " dim" : ""}`}>
                  <path d={d} fill="none" stroke={c.color} strokeOpacity={e.kind === "origin" ? 0.35 : 0.22} strokeWidth={e.kind === "origin" ? 1 : 5} filter={e.kind === "origin" ? undefined : "url(#sg-glow)"} />
                  <path d={d} fill="none" stroke={c.color} strokeOpacity={e.kind === "origin" ? 0.55 : 0.9} strokeWidth={e.kind === "origin" ? 1.2 : 1.8} strokeDasharray={c.dash} className="sg-line" pathLength={100} />
                  {!reduce && e.kind !== "origin" && (
                    <circle r="3" fill={c.color} filter="url(#sg-glow)">
                      <animateMotion dur={`${2.4 + (i % 4) * 0.4}s`} repeatCount="indefinite" path={d} begin={`${(i % 5) * 0.35}s`} />
                    </circle>
                  )}
                  <title>{`${c.name}: ${e.why}`}</title>
                </g>
              );
            })}

            {/* Core */}
            <g className="sg-core">
              <circle cx={CX} cy={CY} r="78" fill="url(#sg-core)" opacity=".55" />
              {!reduce && [0, 1, 2].map((k) => <circle key={k} cx={CX} cy={CY} r="44" fill="none" stroke={SEV[severity]} strokeOpacity=".6" className="sg-pulse" style={{ animationDelay: `${k * 1}s`, transformOrigin: `${CX}px ${CY}px` }} />)}
              <circle cx={CX} cy={CY} r="44" fill="#0b1220" stroke={SEV[severity]} strokeWidth="2" />
              <circle cx={CX} cy={CY} r="36" fill="none" stroke={SEV[severity]} strokeOpacity=".35" strokeDasharray="2 4" className="sg-spin" style={{ transformOrigin: `${CX}px ${CY}px` }} />
              <text x={CX} y={CY - 6} textAnchor="middle" className="sg-core-k">RUMOUR</text>
              <text x={CX} y={CY + 16} textAnchor="middle" className="sg-core-v" fill={SEV[severity]}>{score}</text>
            </g>

            {/* Posts */}
            {graph.nodes.map((n) => {
              if (!visible(n.id)) return null;
              const p = pos.get(n.id)!;
              const color = n.stance === "debunking" ? "#34d399" : PLATFORM[n.platform].color;
              const on = selected === n.id || hover === n.id;
              const dim = focus && !on && !touching.has(n.id);
              return (
                <g
                  key={n.id}
                  className={`sg-node${on ? " on" : ""}${dim ? " dim" : ""}`}
                  style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${n.label}${n.handle ? ` ${n.handle}` : ""} on ${n.outlet}, ${n.t < 1 ? "first post" : `${span(n.t)} after the first post`}${n.stance === "debunking" ? ", correcting it" : ""}`}
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(n.id)}
                  onBlur={() => setHover(null)}
                  onClick={() => onSelect?.(n.findingId)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(n.findingId); } }}
                >
                  <circle cx={p.x} cy={p.y} r={p.r + 6} fill={color} opacity={on ? 0.28 : 0.1} filter="url(#sg-glow)" />
                  <circle cx={p.x} cy={p.y} r={p.r} fill="#0f172a" stroke={color} strokeWidth={on ? 3 : 2} />
                  {n.avatar ? (
                    <image href={n.avatar} x={p.x - p.r} y={p.y - p.r} width={p.r * 2} height={p.r * 2} clipPath={`url(#sg-c-${n.id})`} preserveAspectRatio="xMidYMid slice" />
                  ) : (
                    <text x={p.x} y={p.y + 4} textAnchor="middle" className="sg-initial">{n.label.slice(0, 1).toUpperCase()}</text>
                  )}
                  <circle cx={p.x + p.r * 0.72} cy={p.y + p.r * 0.72} r="7.5" fill="#0b1220" stroke={color} strokeWidth="1.5" />
                  <text x={p.x + p.r * 0.72} y={p.y + p.r * 0.72 + 3.4} textAnchor="middle" className="sg-badge" fill={color}>{n.stance === "debunking" ? "✓" : PLATFORM[n.platform].glyph}</text>
                </g>
              );
            })}
            <rect width={W} height={H} fill="url(#sg-vignette)" pointerEvents="none" />
          </svg>

          {hovered && hp && (
            <div className="sg-tip" style={{ left: `${(hp.x / W) * 100}%`, top: `${(hp.y / H) * 100}%`, transform: `translate(${hp.x > W * 0.62 ? "calc(-100% - 22px)" : "22px"}, -50%)` }}>
              <div className="sg-tip-head">
                {hovered.avatar && <img src={hovered.avatar} alt="" />}
                <div><strong>{hovered.label}</strong>{hovered.handle && <span>{hovered.handle}</span>}</div>
              </div>
              <div className="sg-tip-meta"><i className="sg-dot" style={{ background: PLATFORM[hovered.platform].color }} />{hovered.outlet} · {hovered.t < 1 ? "first post" : `+${span(hovered.t)}`}{hovered.stance === "debunking" ? " · correction" : ""}</div>
              <p>{hovered.excerpt}</p>
              {graph.edges.filter((e) => e.to === hovered.id || (e.from === hovered.id && e.kind === "debunk")).slice(0, 2).map((e) => (
                <div key={e.from + e.to} className="sg-tip-why"><i style={{ background: EDGE[e.kind].color }} />{e.why}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="sg-foot">
        <div className="sg-legend" aria-label="Legend">
          {kinds.map((k) => <span key={k}><i style={{ background: EDGE[k].color }} />{EDGE[k].name}</span>)}
        </div>
        {!list && (
          <label className="sg-scrub">
            <span className="tabular">{clock >= total - 0.5 ? `All ${graph.nodes.length} posts · ${span(total)}` : `${shown.length} of ${graph.nodes.length} · +${span(clock)}`}</span>
            <input type="range" min={0} max={total} step={Math.max(1, total / 200)} value={Math.min(clock, total)} onChange={(e) => { cancelAnimationFrame(raf.current); setPlaying(false); setClock(Number(e.target.value)); }} aria-label="Replay position" />
          </label>
        )}
      </div>
    </div>
  );
}
