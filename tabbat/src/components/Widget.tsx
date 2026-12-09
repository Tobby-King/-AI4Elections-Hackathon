"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { spotlight } from "./ui";
import type { ResolvedWidget } from "@/lib/insights";

const reduceMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Counts up from zero on mount, then tweens between values on live updates (respects Reduce Motion). */
function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  const raf = useRef(0);
  useEffect(() => {
    if (reduceMotion()) { from.current = value; setN(value); return; }
    const a = from.current;
    const start = performance.now();
    const dur = Math.min(1100, 420 + Math.abs(value - a) * 10);
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - k, 3)));
      from.current = v;
      setN(v);
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);
  return <>{new Intl.NumberFormat("en-NG").format(n)}</>;
}

const fmt = (n: number) => new Intl.NumberFormat("en-NG").format(n);
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}%` : "");
const viewKey = (w: ResolvedWidget) => JSON.stringify([w.kind, w.dataset, w.groupBy, w.outcome, w.channel, w.lang]);

// Outcomes are status: icon + label, never colour alone. Other bars use one hue for magnitude.
const OUTCOME_ICON: Record<string, { icon: IconName; tile: string }> = {
  verified: { icon: "seal", tile: "var(--lime)" },
  altered: { icon: "warning", tile: "var(--red)" },
  outdated: { icon: "clock", tile: "var(--orange)" },
  factcheck: { icon: "search", tile: "var(--label)" },
  unverified: { icon: "tray", tile: "var(--gray)" },
};

// Each dataset gets its own icon; every dataset shares the one accent.
const ACCENT: Record<string, { icon: IconName; c: string }> = {
  checks: { icon: "bubble", c: "var(--lime)" },
  queue: { icon: "tray", c: "var(--lime)" },
  registry: { icon: "seal", c: "var(--lime)" },
  factchecks: { icon: "search", c: "var(--lime)" },
  trends: { icon: "flame", c: "var(--lime)" },
  chain: { icon: "chain", c: "var(--lime)" },
  evaluation: { icon: "chart", c: "var(--lime)" },
  connections: { icon: "link", c: "var(--lime)" },
};
const accentOf = (w: ResolvedWidget) => ACCENT[w.dataset] ?? { icon: "chart" as IconName, c: "var(--lime)" };

// First value seen per view in this browser session, so live tiles can show a real change (never an invented trend).
const firstSeen = new Map<string, { v: number; at: number }>();
function useSessionDelta(key: string, value: number | null | undefined) {
  const [base, setBase] = useState<{ v: number; at: number } | null>(() => firstSeen.get(key) ?? null);
  useEffect(() => {
    if (typeof value !== "number") return;
    const seen = firstSeen.get(key);
    if (seen) { setBase(seen); return; }
    const b = { v: value, at: Date.now() };
    firstSeen.set(key, b);
    setBase(b);
  }, [key, value]);
  if (!base || typeof value !== "number") return null;
  return { delta: value - base.v, at: base.at };
}
const clock = (t: number) => new Date(t).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });

/** Column width of each chart: neighbours pair up as 7+5 then 5+7; heatmaps and unpaired charts take the full row. */
function chartSpans(kinds: string[]): ("full" | "wide" | "slim")[] {
  const out: ("full" | "wide" | "slim")[] = [];
  let row = 0;
  for (let i = 0; i < kinds.length; ) {
    if (kinds[i] === "matrix" || i + 1 >= kinds.length || kinds[i + 1] === "matrix") { out.push("full"); i += 1; }
    else { out.push(...(row % 2 ? (["slim", "wide"] as const) : (["wide", "slim"] as const))); i += 2; row += 1; }
  }
  return out;
}

/** Subtitle text the dashboard already says once (or that repeats the title). Filters, dates and "Synthetic" test notes stay. */
const SHARED = new Set(["All time", "includes synthetic demo traffic", "groups under 5 hidden", "Open, waiting for a person", "Public registry of signed messages", "Published verdicts in the archive", "Unverified messages sent to fact-checkers", "Where Tabbat answers, and its own model"]);
const ownNote = (s: string) => s.split(" · ").filter((x) => !SHARED.has(x)).join(" · ");

/** Lays out widgets as a bento: headline numbers first (the lead one is the lime tile), then charts of mixed widths. */
export function WidgetGrid<T extends ResolvedWidget>({ widgets, action, brief }: { brief?: boolean; widgets: T[]; action: (w: T, index: number) => React.ReactNode }) {
  const kpis = widgets.map((w, i) => ({ w, i })).filter((x) => x.w.kind === "kpi");
  const rest = widgets.map((w, i) => ({ w, i })).filter((x) => x.w.kind !== "kpi");
  const spans = chartSpans(rest.map((x) => x.w.kind));
  // Rendered widgets get a fresh id on every refresh; key by the view itself so live updates tween instead of remounting.
  return (
    <div className="wg-grid">
      {kpis.length > 0 && (
        <div className="kpi-row wg-kpis stagger" data-cols={Math.min(kpis.length, 4)}>
          {kpis.map(({ w, i }) => <Widget key={viewKey(w)} w={w} action={action(w, i)} brief={brief} />)}
        </div>
      )}
      {rest.length > 0 && (
        <div className="chart-grid wg-charts stagger">
          {rest.map(({ w, i }, j) => (
            <div key={viewKey(w)} className={`wg-cell is-${spans[j]}`}><Widget w={w} action={action(w, i)} brief={brief} full={spans[j] === "full"} /></div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Widget({ w: given, action, full, animate = false, brief = false }: { brief?: boolean; w: ResolvedWidget; action?: React.ReactNode; full?: boolean; animate?: boolean }) {
  const w = brief ? { ...given, subtitle: ownNote(given.subtitle) } : given;
  const a = accentOf(w);
  const style = { ["--wa" as string]: a.c };
  const cls = `panel widget wg wg-${w.kind} spotlight${full ? " w-full" : ""}${animate ? " w-animate" : ""}`;
  if (w.kind === "kpi") return <KpiTile w={w} action={action} cls={cls} style={style} icon={a.icon} />;

  const showTotal = w.kind === "bar" && !w.suppressed && (w.total ?? 0) > 0;
  return (
    <section className={cls} style={style} aria-label={w.title} onPointerMove={spotlight}>
      <div className="panel-head wg-head">
        <span className="wg-icon" aria-hidden><Icon name={a.icon} size={17} stroke={2} /></span>
        <div className="wg-head-text">
          <h2 className="panel-title wg-title">{w.title}</h2>
          {w.subtitle && <p className="panel-sub wg-sub">{w.subtitle}</p>}
        </div>
        {showTotal && (
          <div className="wg-total">
            {/* Screen readers get the final number, not the count-up. */}
            <span className="sr-only">Total {fmt(w.total!)}</span>
            <span className="wg-total-label" aria-hidden>Total</span>
            <span className="wg-total-value" aria-hidden><CountUp value={w.total!} /></span>
          </div>
        )}
        {action && <div className="wg-action">{action}</div>}
      </div>
      <Body w={w} />
    </section>
  );
}

function KpiTile({ w, action, cls, style, icon }: { w: ResolvedWidget; action?: React.ReactNode; cls: string; style: React.CSSProperties; icon: IconName }) {
  const hidden = w.value === null || w.value === undefined;
  const d = useSessionDelta(viewKey(w), w.value);
  return (
    <section className={cls} style={style} aria-label={w.title} onPointerMove={spotlight}>
      <div className="wg-kpi-top">
        <span className="wg-icon" aria-hidden><Icon name={icon} size={17} stroke={2} /></span>
        {action && <div className="wg-action">{action}</div>}
      </div>
      <h2 className="kpi-label wg-kpi-label">{w.title}</h2>
      <div className="kpi-value wg-kpi-value">
        {hidden ? (
          <span className="wg-kpi-hidden" title="Fewer than 5. Small counts are hidden to protect people's privacy.">&lt;5</span>
        ) : (
          <span key={w.value} className="wg-bump"><CountUp value={w.value!} /></span>
        )}
      </div>
      <div className="kpi-foot wg-kpi-foot">
        {d && d.delta !== 0 && (
          <span className={`wg-delta ${d.delta > 0 ? "is-up" : "is-down"}`} title={`Change since you opened this view at ${clock(d.at)}`}>
            <Icon name="arrowUp" size={12} stroke={2.6} style={d.delta < 0 ? { transform: "rotate(180deg)" } : undefined} />
            {d.delta > 0 ? "+" : "−"}{fmt(Math.abs(d.delta))}
            <span className="wg-delta-since">since {clock(d.at)}</span>
          </span>
        )}
        {w.subtitle && <span className="wg-kpi-sub">{w.subtitle}</span>}
      </div>
      <span className="wg-kpi-mark" aria-hidden><Icon name={icon} size={150} stroke={1.4} /></span>
    </section>
  );
}

function Body({ w }: { w: ResolvedWidget }) {
  if (w.kind === "bar" && w.rows) {
    const total = w.rows.reduce((a, r) => a + (r.value ?? 0), 0);
    const max = Math.max(1, ...w.rows.map((r) => r.value ?? 0));
    if (!total && !w.suppressed) return <Empty />;
    const isOutcome = w.groupBy[0] === "outcome";
    const shares = isOutcome && !w.suppressed && total > 0 ? w.rows.filter((r) => (r.value ?? 0) > 0) : [];
    return (
      <div className="wg-bars">
        {shares.length > 0 && (
          <div className="wg-share" aria-hidden>
            {shares.map((r, i) => (
              <span key={r.key} style={{ flexGrow: r.value ?? 0, background: OUTCOME_ICON[r.key]?.tile ?? "var(--wa)", ["--i" as string]: i }} />
            ))}
          </div>
        )}
        <div role="table" aria-label={w.title}>
          {w.rows.map((r, ri) => {
            const o = isOutcome ? OUTCOME_ICON[r.key] : undefined;
            const v = r.value;
            const width = v === null ? 0 : (v / max) * 100;
            return (
              <div key={r.key} className={`hbar wg-bar${v === null ? " is-hidden" : v === 0 ? " is-zero" : ""}`} role="row" style={{ ["--i" as string]: ri, ["--bc" as string]: o?.tile ?? "var(--wa)" }}
                data-tip={v === null ? `${r.label}: hidden` : w.suppressed ? `${r.label}: ${fmt(v)}` : `${r.label}: ${fmt(v)} (${pct(v, total)})`}>
                <span className="hbar-label" role="rowheader">
                  {o ? <span className="mini-icon wg-mini" style={{ background: o.tile, color: r.key === "verified" ? "var(--on-lime)" : undefined }}><Icon name={o.icon} size={13} stroke={2.3} /></span> : <span className="wg-dot" aria-hidden />}
                  <span className="wg-bar-name">{r.label}</span>
                </span>
                <span className="hbar-track wg-track" aria-hidden>
                  {v === null ? <span className="wg-fill-hidden" /> : v > 0 && <span className="hbar-fill wg-fill" style={{ width: `${width}%` }} />}
                </span>
                <span className="hbar-val wg-val" role="cell">{v === null ? "Hidden" : fmt(v)}{v !== null && total > 0 && !w.suppressed && <small>{pct(v, total)}</small>}</span>
              </div>
            );
          })}
        </div>
        {w.suppressed && <p className="wg-note"><Icon name="lock" size={13} stroke={2.2} />Some numbers hidden, so no percentages.</p>}
      </div>
    );
  }

  if (w.kind === "matrix" && w.matrix) {
    const max = Math.max(1, ...w.matrix.cells.flat().map((v) => v ?? 0));
    if (!w.total) return <Empty />;
    return (
      <div className="matrix-wrap wg-matrix-wrap">
        <table className="matrix wg-matrix">
          <thead>
            <tr><th scope="col" />{w.matrix.cols.map((c) => <th key={c.key} scope="col">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {w.matrix.rows.map((r, i) => (
              <tr key={r.key} style={{ ["--i" as string]: i }}>
                <th scope="row">{r.label}</th>
                {w.matrix!.cells[i].map((v, j) => (
                  <td key={j} title={`${r.label} · ${w.matrix!.cols[j].label}: ${v === null ? "hidden" : fmt(v)}`}
                    className={v === null ? "is-hidden" : v ? (v / max > 0.55 ? "is-hot" : undefined) : "is-zero"}
                    style={v ? { background: `color-mix(in srgb, var(--lime) ${Math.round(v / max > 0.55 ? 58 + (v / max) * 42 : 10 + (v / max) * 40)}%, transparent)` } : undefined}>
                    {v === null ? "Hidden" : v ? fmt(v) : "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="wg-legend" aria-hidden><span>Fewer</span><i /><span>More</span></div>
        <p className="wg-note"><Icon name="lock" size={13} stroke={2.2} />Under 5 hidden.</p>
      </div>
    );
  }

  if (w.kind === "list") {
    if (!w.items?.length) return <Empty icon="flame" text="Nothing spreading now." />;
    return (
      <ol className="wg-list">
        {w.items.map((it, i) => (
          <li key={i} className="kv wg-li" style={{ ["--i" as string]: i }}>
            <span className="wg-rank">{i + 1}</span>
            <span className="wg-li-main">
              <span className="wg-li-title">{it.title}</span>
              <span className="wg-li-detail">{it.detail}</span>
            </span>
            {it.badge && <span className="pill pill-red mono wg-li-badge"><Icon name="flame" size={12} stroke={2.2} />{it.badge}</span>}
          </li>
        ))}
      </ol>
    );
  }

  if (w.kind === "stats") {
    if (!w.stats?.length) return <p className="subhead secondary" style={{ margin: 0 }}>No evaluation yet. Run <span className="kbd">npm run eval</span>.</p>;
    return (
      <div className="stat-grid wg-stats">
        {w.stats.map((s, i) => (
          <div key={s.label} className="stat-cell wg-stat" style={{ ["--i" as string]: i }}>
            <div className="kpi-label wg-stat-label">{s.label}</div>
            <div className="kpi-value wg-stat-value">{s.value}</div>
            {s.foot && <div className="footnote secondary">{s.foot}</div>}
          </div>
        ))}
      </div>
    );
  }

  if (w.kind === "status") {
    return (
      <div className="wg-status">
        {(w.statuses ?? []).map((s, i) => (
          <div className={`kv wg-st${s.ok ? " is-ok" : ""}`} key={s.label} style={{ ["--i" as string]: i }}>
            <span className="wg-st-label">
              <span className="wg-st-dot" aria-hidden />
              <Icon name={s.ok ? "check" : "xmark"} size={15} stroke={2.4} style={{ color: s.ok ? "var(--green-text)" : "var(--label-3)" }} />
              {s.label}
            </span>
            <span className="wg-st-note">{s.note}</span>
          </div>
        ))}
      </div>
    );
  }
  return <Empty />;
}

function Empty({ icon = "chart", text = "No data yet." }: { icon?: IconName; text?: string }) {
  return (
    <div className="wg-empty">
      <span className="wg-empty-icon" aria-hidden><Icon name={icon} size={20} stroke={1.9} /></span>
      <p>{text}</p>
    </div>
  );
}
