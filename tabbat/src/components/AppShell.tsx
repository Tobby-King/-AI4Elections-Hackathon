"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, TabbatMark, type IconName } from "./Icon";
import { Segmented, Sheet } from "./ui";

interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: IconName;
  tint: string;
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "For voters",
    items: [
      { href: "/", label: "Home", short: "Home", icon: "globe", tint: "var(--green)" },
      { href: "/check", label: "Check a Message", short: "Check", icon: "seal", tint: "var(--green)" },
      { href: "/phone", label: "Basic Phone", short: "Phone", icon: "phone", tint: "var(--teal)" },
      { href: "/social", label: "Social Feed", short: "Social", icon: "at", tint: "var(--tint)" },
    ],
  },
  {
    title: "For teams",
    items: [
      { href: "/monitor", label: "Monitoring", short: "Monitor", icon: "radar", tint: "var(--red)" },
      { href: "/review", label: "Fact-Checkers", short: "Review", icon: "tray", tint: "var(--indigo)" },
      { href: "/issuer", label: "Issuers", short: "Issuers", icon: "pen", tint: "var(--orange)" },
      { href: "/staff", label: "Staff Accounts", short: "Staff", icon: "shield", tint: "var(--gray)" },
    ],
  },
  {
    title: "Public record",
    items: [
      { href: "/ai", label: "Ask Tabbat", short: "Ask", icon: "sparkles", tint: "var(--tint)" },
      { href: "/dashboard", label: "Dashboard", short: "Dashboard", icon: "chart", tint: "var(--tint)" },
      { href: "/registry", label: "Registry", short: "Registry", icon: "chain", tint: "var(--gray)" },
      { href: "/transparency", label: "Transparency", short: "Transparency", icon: "doc", tint: "var(--gray)" },
    ],
  },
];

const ALL = SECTIONS.flatMap((s) => s.items);
const TABS = ["/", "/check", "/phone", "/social"];

function HomeStoreBadges() {
  return (
    <div className="navbar-download" role="img" aria-label="Download Tabbat. Coming soon on the Apple App Store and Google Play.">
      <span className="navbar-download-copy"><strong>Download</strong><small>Coming soon</small></span>
      <span className="navbar-download-platforms" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.12c.02 2.18 1.91 2.91 1.93 2.92-.02.05-.3 1.04-.99 2.06-.6.9-1.22 1.8-2.2 1.82-.96.02-1.27-.58-2.37-.58s-1.46.56-2.37.6c-.95.04-1.68-.97-2.29-1.87-1.25-1.82-2.2-5.15-.92-7.4a3.55 3.55 0 0 1 2.99-1.82c.93-.02 1.8.63 2.37.63.57 0 1.64-.78 2.77-.66.47.02 1.8.19 2.66 1.44-.07.04-1.59.93-1.58 2.86ZM14.55 6.63a3.47 3.47 0 0 0 .79-2.48 3.54 3.54 0 0 0-2.28 1.17 3.27 3.27 0 0 0-.81 2.4 2.92 2.92 0 0 0 2.3-1.09Z" /></svg>
        <span className="navbar-download-divider">|</span>
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 2.2c-.25.27-.4.68-.4 1.2v17.2c0 .52.15.93.4 1.2l9.1-9.8L3.4 2.2Zm1.25-.8L14.2 11l2.6-2.8-10.7-6.1a1.45 1.45 0 0 0-1.45-.7Zm11.25 10.8 2.4 2.6 2.1-1.2a1.8 1.8 0 0 0 0-3.2l-2-1.1-2.5 2.9Zm-1.7 1.8-9.6 8.6a1.4 1.4 0 0 0 1.5-.2l10.7-6.1-2.6-2.3Z" /></svg>
      </span>
    </div>
  );
}

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

/** Unread monitoring alerts, for staff who are signed in. Stops quietly for everyone else. */
function useMonitorUnread(path: string) {
  const [n, setN] = useState<{ count: number; critical: number } | null>(null);
  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        // Ask who is signed in first, so visitors never get a 401 error in the console.
        const who = (await (await fetch("/api/session", { cache: "no-store" })).json()) as { session: { role: string } | null };
        if (who.session?.role !== "reviewer") return setN(null);
        const r = await fetch("/api/monitor/alerts", { cache: "no-store" });
        if (r.status === 401) return setN(null);
        if (r.ok) setN(((await r.json()) as { unread: { count: number; critical: number } }).unread);
      } catch {
        /* offline */
      }
      if (!stop) t = setTimeout(tick, 30_000);
    };
    void tick();
    const again = () => void tick();
    window.addEventListener("tabbat:alerts", again);
    return () => {
      stop = true;
      clearTimeout(t);
      window.removeEventListener("tabbat:alerts", again);
    };
  }, [path]);
  return n;
}

type Display = { theme: "system" | "light" | "dark"; text: "standard" | "large" | "xlarge"; contrast: "standard" | "more" };

function useDisplay(): [Display, (d: Partial<Display>) => void] {
  const [d, setD] = useState<Display>({ theme: "system", text: "standard", contrast: "standard" });
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem("tabbat.display") || "{}");
      setD((x) => ({ ...x, ...p }));
    } catch {
      /* storage unavailable */
    }
  }, []);
  const update = (patch: Partial<Display>) => {
    const next = { ...d, ...patch };
    setD(next);
    const el = document.documentElement;
    if (next.theme === "system") delete el.dataset.theme;
    else el.dataset.theme = next.theme;
    if (next.text === "standard") delete el.dataset.text;
    else el.dataset.text = next.text;
    el.dataset.contrast = next.contrast;
    try {
      localStorage.setItem("tabbat.display", JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };
  return [d, update];
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  const [more, setMore] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [display, setDisplay] = useDisplay();
  const current = ALL.find((i) => isActive(path, i.href));
  const unread = useMonitorUnread(path);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setMore(false), [path]);

  const toggleTheme = () => {
    const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDisplay({ theme: dark ? "light" : "dark" });
  };

  if (path === "/ai" || path.startsWith("/ai/")) return <>{children}</>;

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <Link href="/" className="brand" aria-label="Tabbat home">
          <span className="brand-logo"><TabbatMark size={22} color="#0b0f00" accent="#4e6e00" /></span>
          <span className="brand-name">Tabbat</span>
        </Link>
        {SECTIONS.map((s) => (
          <div key={s.title}>
            <div className="side-section">{s.title}</div>
            {s.items.map((i) => (
              <Link key={i.href} href={i.href} className="side-link" aria-current={isActive(path, i.href) ? "page" : undefined}>
                <Icon name={i.icon} size={21} />
                {i.label}
                {i.href === "/monitor" && unread && unread.count > 0 && (
                  <span className={`side-badge${unread.critical ? " critical" : ""}`} role="img" aria-label={`${unread.count} unread alert${unread.count === 1 ? "" : "s"}`}>{unread.count > 99 ? "99+" : unread.count}</span>
                )}
              </Link>
            ))}
          </div>
        ))}
        <div className="side-foot">
          <button className="side-link row-button" aria-label="Display and accessibility" onClick={() => setDisplayOpen(true)}>
            <Icon name="textSize" size={21} />
            Display
          </button>
        </div>
      </nav>

      <div className="main">
        <header className="navbar" data-scrolled={scrolled} data-home={path === "/"}>
          <div className="navbar-inner">
            <Link href="/" className="navbar-mobile-brand" aria-label="Tabbat home">
              <span className="brand-logo" style={{ width: 32, height: 32, borderRadius: 10 }}><TabbatMark size={19} color="#0b0f00" accent="#4e6e00" /></span>
              <span className="brand-name" style={{ color: "var(--label)", fontSize: "1.15rem" }}>Tabbat</span>
            </Link>
            <span className="navbar-title" aria-hidden>{current?.label}</span>
            {path === "/" && <HomeStoreBadges />}
            <div className="navbar-actions">
              <button className="btn btn-gray btn-sm btn-icon" onClick={toggleTheme} aria-label="Toggle light or dark mode">
                <Icon name="moon" size={17} />
              </button>
              <button className="btn btn-gray btn-sm btn-icon" onClick={() => setDisplayOpen(true)} aria-label="Display and accessibility settings">
                <Icon name="textSize" size={17} />
              </button>
            </div>
          </div>
        </header>
        <main id="content" className="page" tabIndex={-1}>{children}</main>
      </div>

      <nav className="tabbar" aria-label="Tabs">
        {TABS.map((href) => {
          const i = ALL.find((x) => x.href === href)!;
          return (
            <Link key={href} href={href} className="tab" aria-current={isActive(path, href) ? "page" : undefined}>
              <Icon name={i.icon} size={24} />
              {i.short}
            </Link>
          );
        })}
        <button className="tab" aria-current={!TABS.some((h) => isActive(path, h)) ? "page" : undefined} onClick={() => setMore(true)} aria-haspopup="dialog">
          <Icon name="ellipsis" size={24} />
          More
        </button>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title="More">
        <div className="list">
          {ALL.filter((i) => !TABS.includes(i.href)).map((i) => (
            <Link key={i.href} href={i.href} className="row with-icon row-button" style={{ color: "var(--label)" }}>
              <span className="icon-tile" style={{ background: i.tint }}><Icon name={i.icon} size={18} /></span>
              <span className="row-main row-title">{i.label}</span>
              <Icon name="chevron" size={16} style={{ color: "var(--label-3)" }} />
            </Link>
          ))}
          <button className="row with-icon row-button" onClick={() => { setMore(false); setDisplayOpen(true); }}>
            <span className="icon-tile" style={{ background: "var(--tint)" }}><Icon name="textSize" size={18} /></span>
            <span className="row-main row-title">Display &amp; Accessibility</span>
            <Icon name="chevron" size={16} style={{ color: "var(--label-3)" }} />
          </button>
        </div>
      </Sheet>

      <Sheet open={displayOpen} onClose={() => setDisplayOpen(false)} title="Display & Accessibility">
        <div className="section-title">Appearance</div>
        <div className="list inset" style={{ padding: 12 }}>
          <Segmented label="Appearance" value={display.theme} onChange={(theme) => setDisplay({ theme })} options={[{ value: "system", label: "Automatic" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
        </div>
        <div className="section-title">Text size</div>
        <div className="list inset" style={{ padding: 12 }}>
          <Segmented label="Text size" value={display.text} onChange={(text) => setDisplay({ text })} options={[{ value: "standard", label: "Standard" }, { value: "large", label: "Large" }, { value: "xlarge", label: "Extra large" }]} />
        </div>
        <div className="section-title">Contrast</div>
        <div className="list">
          <div className="row">
            <span className="row-main row-title">Increase contrast</span>
            <SwitchInline checked={display.contrast === "more"} onChange={(v) => setDisplay({ contrast: v ? "more" : "standard" })} />
          </div>
        </div>
        <p className="section-foot">Also follows your device settings.</p>
      </Sheet>
    </div>
  );
}

function SwitchInline({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label="Increase contrast" />
      <span />
    </label>
  );
}
