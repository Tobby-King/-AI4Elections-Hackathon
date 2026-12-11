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
      { href: "/onboard", label: "Become an Issuer", short: "Onboard", icon: "key", tint: "var(--orange)" },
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
        <aside className="demo-strip" aria-label="Demo notice">Demo. Made-up data, dates too. Not INEC. Do not share private details.</aside>
        <header className="navbar" data-scrolled={scrolled} data-home={path === "/"}>
          <div className="navbar-inner">
            <Link href="/" className="navbar-mobile-brand" aria-label="Tabbat home">
              <span className="brand-logo" style={{ width: 32, height: 32, borderRadius: 10 }}><TabbatMark size={19} color="#0b0f00" accent="#4e6e00" /></span>
              <span className="brand-name" style={{ color: "var(--label)", fontSize: "1.15rem" }}>Tabbat</span>
            </Link>
            <span className="navbar-title" aria-hidden>{current?.label}</span>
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
