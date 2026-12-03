"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { formatDate } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const req: RequestInit = {
    ...init,
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: init?.json !== undefined ? { "content-type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  };
  const res = await fetch(url, req).catch(() => {
    throw new Error("No connection. Please try again.");
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `request failed (${res.status})`);
  return data;
}

/** Scroll style that respects Reduce Motion. */
export const scrollStyle = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

export function PageHeader({ title, subtitle, eyebrow, children }: { title: string; subtitle?: ReactNode; eyebrow?: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="large-title">{title}</h1>
        {subtitle && <p className="callout secondary">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented-scroll">
      <div className="segmented" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" aria-checked={checked} checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  );
}

export function Sheet({ open, onClose, title, children, action }: { open: boolean; onClose: () => void; title: string; children: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Kept in a ref so a parent redraw (typing in the sheet) never moves the focus.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab" && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>("button, [href], input, textarea, select, summary, [tabindex]")].filter((x) => x.tabIndex >= 0 && !x.matches(":disabled") && x.checkVisibility());
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (!ref.current.contains(document.activeElement)) { first.focus(); e.preventDefault(); }
        else if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => (ref.current?.querySelector<HTMLElement>("input:not(:disabled), textarea:not(:disabled), select:not(:disabled), button.primary-focus") ?? ref.current)?.focus(), 50);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(t);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-grabber" />
        <div className="sheet-head">
          <button className="btn btn-gray btn-sm btn-icon" onClick={onClose} aria-label="Close"><Icon name="xmark" size={16} /></button>
          <h2 className="headline" style={{ textAlign: "center", flex: 1 }}>{title}</h2>
          <div style={{ minWidth: 70, display: "flex", justifyContent: "flex-end" }}>{action}</div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; icon: IconName } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, icon: IconName = "check") => {
    setMsg({ text, icon });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 2600);
  }, []);
  const node = msg ? (
    <div className="toast" role="status" aria-live="polite">
      <Icon name={msg.icon} size={18} style={{ color: msg.icon === "warning" ? "var(--orange)" : "var(--green)" }} />
      {msg.text}
    </div>
  ) : null;
  return { show, node };
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={44} stroke={1.4} />
      <p className="headline" style={{ color: "var(--label)" }}>{title}</p>
      {children && <p className="subhead" style={{ margin: "6px auto 0", maxWidth: "40ch" }}>{children}</p>}
    </div>
  );
}

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
}

export function fmtDate(iso: string, lang: Lang = "en"): string {
  if (lang !== "en") return formatDate(iso, lang);
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
}

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }, []);
  return { copied, copy };
}

/** Fades/slides an element in when it scrolls into view. Pair with className="reveal". */
export function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { el.dataset.in = "true"; return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { el.dataset.in = "true"; io.disconnect(); } }), { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/** Pointer-following glow for cards. Pair with className="spotlight" on a positioned element. */
export function spotlight(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/** Counts a number up smoothly when it changes. Respects reduced motion. */
export function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(target);
  const from = useRef(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(a + (target - a) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Animated number for stat tiles. */
export function CountUp({ value, decimals = 0, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const v = useCountUp(value);
  return <>{v.toLocaleString("en-NG", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>;
}
