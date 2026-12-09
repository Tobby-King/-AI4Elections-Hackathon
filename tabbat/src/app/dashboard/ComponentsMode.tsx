"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { WidgetGrid, Widget } from "@/components/Widget";
import { Sheet, api, useToast } from "@/components/ui";
import type { ResolvedWidget, WidgetPlan } from "@/lib/insights";
import { LANG_NAMES, LANGS } from "@/lib/types";
import { loadPins, planKey, savePins } from "./pins";

const REFRESH_MS = 30_000;

// The same catalogue the AI plans from, chosen by hand.
const DATASETS: { id: WidgetPlan["dataset"]; label: string; icon: IconName; dims: { id: string; label: string }[] }[] = [
  { id: "checks", label: "Messages checked", icon: "bubble", dims: [{ id: "outcome", label: "Answer" }, { id: "channel", label: "Channel" }, { id: "lang", label: "Language" }] },
  { id: "queue", label: "Review queue", icon: "tray", dims: [{ id: "risk", label: "Risk" }, { id: "region", label: "State" }, { id: "lang", label: "Language" }, { id: "channel", label: "Channel" }, { id: "status", label: "Status" }] },
  { id: "registry", label: "Signed notices", icon: "seal", dims: [{ id: "status", label: "Status" }, { id: "issuer", label: "Issuer" }] },
  { id: "factchecks", label: "Published fact-checks", icon: "search", dims: [{ id: "rating", label: "Rating" }, { id: "origin", label: "Source" }] },
  { id: "trends", label: "Claims spreading now", icon: "flame", dims: [] },
  { id: "chain", label: "Registry integrity", icon: "chain", dims: [] },
  { id: "evaluation", label: "Measured performance", icon: "chart", dims: [] },
  { id: "connections", label: "Connections", icon: "link", dims: [] },
];
const OUTCOMES = [["any", "Any answer"], ["verified", "Verified"], ["altered", "Altered"], ["outdated", "Outdated"], ["factcheck", "Fact-checked"], ["unverified", "To fact-checkers"]];
const CHANNELS = [["any", "Any channel"], ["web", "Web chat"], ["whatsapp", "WhatsApp"], ["telegram", "Telegram"], ["sms", "SMS"], ["ussd", "USSD"], ["x", "X"]];

/** "Updated 12s ago", ticking on its own so the widgets don't re-render every second. */
function LiveStamp({ at }: { at: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!at) return <span className="dash-stamp">Connecting…</span>;
  const s = Math.max(0, Math.round((now - at) / 1000));
  return <span className="dash-stamp" aria-live="off">{s < 3 ? "Just now" : s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`}</span>;
}

export function ComponentsMode() {
  const [pins, setPins] = useState<WidgetPlan[]>([]);
  const [defaults, setDefaults] = useState<WidgetPlan[]>([]);
  const [widgets, setWidgets] = useState<ResolvedWidget[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pinsReady, setPinsReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<WidgetPlan>({ kind: "kpi", title: "", dataset: "checks", groupBy: ["outcome"], outcome: "any", channel: "any", lang: "any" });
  const [preview, setPreview] = useState<ResolvedWidget | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const start = () =>
      api<{ defaultPins: WidgetPlan[] }>("/api/insights").then((r) => {
        setDefaults(r.defaultPins);
        setPins(loadPins() ?? r.defaultPins);
        setPinsReady(true);
        setOffline(false);
      }).catch(() => { setOffline(true); t = setTimeout(start, 4000); });
    void start();
    return () => clearTimeout(t);
  }, []);

  const turn = useRef(0);
  const refresh = useCallback(async () => {
    if (!pinsReady) return;
    const mine = ++turn.current;
    setSyncing(true);
    try {
      const next = pins.length ? await api<ResolvedWidget[]>("/api/insights/render", { json: { plans: pins } }) : [];
      if (mine !== turn.current) return; // an older answer must not undo a newer change
      setWidgets(next);
      setLoaded(true);
      setUpdatedAt(Date.now());
      setOffline(false);
    } catch {
      if (mine === turn.current) setOffline(true);
    } finally {
      if (mine === turn.current) setSyncing(false);
    }
  }, [pins, pinsReady]);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    let gone = false;
    setPreview(null);
    setPreviewError(false);
    api<ResolvedWidget[]>("/api/insights/render", { json: { plans: [{ ...draft, title: "" }] } })
      .then((r) => { if (!gone) { setPreview(r[0] ?? null); setPreviewError(!r[0]); } })
      .catch(() => { if (!gone) setPreviewError(true); });
    return () => { gone = true; };
  }, [open, draft]);

  const ds = DATASETS.find((d) => d.id === draft.dataset)!;
  const set = (p: Partial<WidgetPlan>) => setDraft((d) => ({ ...d, ...p }));
  const toggleDim = (id: string) =>
    set({ groupBy: draft.groupBy.includes(id as never) ? draft.groupBy.filter((g) => g !== id) : ([...draft.groupBy, id].slice(-2) as WidgetPlan["groupBy"]) });

  function add() {
    if (!preview) return;
    const p: WidgetPlan = { kind: preview.kind, title: preview.title, dataset: preview.dataset, groupBy: preview.groupBy, outcome: preview.outcome, channel: preview.channel, lang: preview.lang };
    if (pins.some((x) => planKey(x) === planKey(p))) return toast.show("Already on the dashboard");
    const next = [...pins, p];
    setPins(next);
    savePins(next);
    setOpen(false);
    toast.show("Added to the dashboard");
  }
  function remove(i: number) {
    const next = pins.filter((_, j) => j !== i);
    setWidgets((w) => w.filter((_, j) => j !== i));
    setPins(next);
    savePins(next);
  }

  const synthetic = widgets.some((w) => w.subtitle.includes("synthetic demo traffic"));
  const kpiCount = pins.filter((p) => p.kind === "kpi").length || 3;

  return (
    <>
      <div className="dash-toolbar tile">
        <div className="dash-live">
          {offline ? <span className="pill pill-orange" role="status">No connection</span> : <span className="pill pill-green pill-live">Live</span>}
          <LiveStamp at={updatedAt} />
        </div>
        {updatedAt && <span key={updatedAt} className="dash-countdown" style={{ ["--dur" as string]: `${REFRESH_MS}ms` }} aria-hidden><i /></span>}
        <p className="dash-privacy"><Icon name="lock" size={13} stroke={2.2} />{synthetic && "Includes synthetic data. "}Voter counts under 5 are hidden.</p>
        <div className="dash-actions">
          <button className={`btn btn-gray btn-sm btn-icon dash-sync${syncing ? " is-syncing" : ""}`} onClick={() => refresh()} aria-label="Refresh now" title="Refresh now" disabled={!pinsReady}><Icon name="refresh" size={15} stroke={2.2} /></button>
          <button className="btn btn-gray btn-sm" disabled={!defaults.length} onClick={() => { setPins(defaults); savePins(defaults); }}>Reset</button>
          <button className="btn btn-filled btn-sm" disabled={!pinsReady} onClick={() => setOpen(true)}><Icon name="plus" size={16} stroke={2.4} />Add view</button>
        </div>
      </div>

      {!loaded ? (
        <div className="wg-grid" role="status" aria-busy="true" aria-label="Loading views">
          <div className="kpi-row wg-kpis" data-cols={Math.min(kpiCount, 4)}>
            {Array.from({ length: Math.min(kpiCount, 4) }, (_, i) => (
              <div key={i} className="tile dash-skel dash-skel-kpi">
                <span className="skeleton" style={{ width: "48%", height: 12 }} />
                <span className="skeleton" style={{ width: "34%", height: 34 }} />
                <span className="skeleton" style={{ width: "70%", height: 11 }} />
              </div>
            ))}
          </div>
          <div className="chart-grid wg-charts">
            {[0, 1].map((i) => (
              <div key={i} className={`wg-cell tile dash-skel dash-skel-chart ${i ? "is-slim" : "is-wide"}`}>
                <span className="skeleton" style={{ width: "40%", height: 14 }} />
                <span className="skeleton" style={{ width: "28%", height: 11, marginBottom: 8 }} />
                {[82, 54, 66, 30, 45].map((w, j) => <span key={j} className="skeleton" style={{ width: `${w}%`, height: 10 }} />)}
              </div>
            ))}
          </div>
        </div>
      ) : widgets.length === 0 ? (
        <div className="tile dash-empty dot-grid">
          <div className="dash-empty-orb" aria-hidden><Icon name="chart" size={30} stroke={1.8} /></div>
          <p className="title-3" style={{ margin: 0 }}>No views yet</p>
          <p className="subhead secondary" style={{ margin: "8px auto 20px", maxWidth: "38ch" }}>Add one, or pin an AI answer.</p>
          <div className="hstack" style={{ justifyContent: "center", flexWrap: "wrap", gap: 8 }}>
            <button className="btn btn-filled btn-sm" onClick={() => setOpen(true)}><Icon name="plus" size={16} stroke={2.4} />Add view</button>
            {defaults.length > 0 && <button className="btn btn-gray btn-sm" onClick={() => { setPins(defaults); savePins(defaults); }}>Restore defaults</button>}
          </div>
        </div>
      ) : (
        <WidgetGrid brief widgets={widgets} action={(w, i) => (
          <button className="btn btn-plain btn-icon dash-remove" onClick={() => remove(i)} aria-label={`Remove ${w.title}`} title="Remove view"><Icon name="xmark" size={15} stroke={2.2} /></button>
        )} />
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Add view" action={<button className="btn btn-plain" style={{ fontWeight: 600 }} onClick={add} disabled={!preview}>Add</button>}>
        <div className="section-title" style={{ marginTop: 6 }}>Data</div>
        <div className="dash-ds">
          {DATASETS.map((d) => (
            <button key={d.id} type="button" className="dash-ds-opt" onClick={() => set({ dataset: d.id, groupBy: d.dims[0] ? [d.dims[0].id as never] : [], outcome: "any", channel: "any", lang: "any" })} aria-pressed={draft.dataset === d.id}>
              <span className="dash-ds-icon" aria-hidden><Icon name={d.icon} size={16} stroke={2} /></span>
              <span className="dash-ds-text">
                <span className="dash-ds-label">{d.label}</span>
              </span>
              {draft.dataset === d.id && <Icon name="check" size={16} stroke={2.6} className="dash-ds-check" />}
            </button>
          ))}
        </div>
        {ds.dims.length > 0 && (
          <>
            <div className="section-title">Split by (max 2)</div>
            <div className="chips" style={{ flexWrap: "wrap" }}>
              <button className="chip" aria-pressed={draft.groupBy.length === 0} onClick={() => set({ groupBy: [] })}>{draft.groupBy.length === 0 && <Icon name="check" size={14} stroke={2.4} />}Total only</button>
              {ds.dims.map((dm) => {
                const on = draft.groupBy.includes(dm.id as never);
                return <button key={dm.id} className="chip" aria-pressed={on} onClick={() => toggleDim(dm.id)}>{on && <Icon name="check" size={14} stroke={2.4} />}{dm.label}</button>;
              })}
            </div>
          </>
        )}
        {draft.dataset === "checks" && (
          <>
            <div className="section-title">Filter</div>
            <div className="dash-filters">
              <select className="select" aria-label="Answer filter" value={draft.outcome} onChange={(e) => set({ outcome: e.target.value as WidgetPlan["outcome"] })}>{OUTCOMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <select className="select" aria-label="Channel filter" value={draft.channel} onChange={(e) => set({ channel: e.target.value as WidgetPlan["channel"] })}>{CHANNELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <select className="select" aria-label="Language filter" value={draft.lang} onChange={(e) => set({ lang: e.target.value as WidgetPlan["lang"] })}><option value="any">Any language</option>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}</select>
            </div>
          </>
        )}
        <div className="section-title dash-preview-title">Preview</div>
        {preview ? <Widget w={preview} full /> : previewError ? <p className="footnote secondary" role="status">Preview not loaded. Pick the data again or try later.</p> : <div className="tile dash-skel dash-skel-chart"><span className="skeleton" style={{ width: "40%", height: 14 }} /><span className="skeleton" style={{ width: "70%", height: 10 }} /><span className="skeleton" style={{ width: "55%", height: 10 }} /></div>}
      </Sheet>
      {toast.node}
    </>
  );
}
