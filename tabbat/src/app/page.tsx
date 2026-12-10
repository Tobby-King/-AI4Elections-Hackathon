import Link from "next/link";
import { Icon, TabbatMark, type IconName } from "@/components/Icon";
import { messageStatus } from "@/lib/registry";
import * as T from "@/lib/tabbat";

export const dynamic = "force-dynamic";

const STEPS: { icon: IconName; t: string; s: string }[] = [
  { icon: "copy", t: "Paste", s: "Any message you got" },
  { icon: "search", t: "Compare", s: "With notices INEC signed" },
  { icon: "lock", t: "Verify", s: "Signatures checked on your device" },
];

const ANSWERS: { icon: IconName; t: string; c: string }[] = [
  { icon: "seal", t: "Official", c: "var(--green-text)" },
  { icon: "warning", t: "Altered", c: "var(--red-text)" },
  { icon: "clock", t: "Outdated", c: "var(--orange-text)" },
  { icon: "search", t: "Fact-checked", c: "var(--indigo-text)" },
  { icon: "tray", t: "In review", c: "var(--label-2)" },
];

const WAYS: { href: string; icon: IconName; t: string }[] = [
  { href: "/phone", icon: "phone", t: "Basic phone" },
  { href: "/social", icon: "at", t: "Social media" },
  { href: "/ai", icon: "sparkles", t: "Ask Tabbat" },
  { href: "/registry", icon: "chain", t: "Registry" },
];

function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="currentColor">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

function PlayLogo() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="currentColor">
      <path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z" />
    </svg>
  );
}

/* The apps are not in the stores yet, so the badges say so instead of linking nowhere. */
function StoreBadge({ store }: { store: "apple" | "google" }) {
  const apple = store === "apple";
  return (
    <span className="home-store" role="img" aria-label={`${apple ? "App Store" : "Google Play"}: coming soon`}>
      {apple ? <AppleLogo /> : <PlayLogo />}
      <span className="home-store-text">
        <small>{apple ? "Coming soon to the" : "Coming soon on"}</small>
        <strong>{apple ? "App Store" : "Google Play"}</strong>
      </span>
    </span>
  );
}

export default function Home() {
  const idx = T.index();
  const chain = T.chainReport();
  const inForce = [...idx.messages.values()].filter((m) => messageStatus(m, idx) === "current").length;

  return (
    <div className="home">
      <section className="home-hero">
        <span className="home-logo" aria-hidden><TabbatMark size={46} color="#0b0f00" accent="#4e6e00" /></span>
        <h1 className="display home-h1">Did INEC really send this?</h1>
        <p className="home-lede secondary">Check any election message before you forward it.</p>
        <Link href="/check" className="btn btn-filled btn-lg home-cta">Check a message</Link>
        <div className="home-stores" id="apps">
          <StoreBadge store="apple" />
          <StoreBadge store="google" />
        </div>
      </section>

      <Link href="/registry" className="card card-pad card-hover home-status">
        <span className="home-status-head" style={{ color: chain.ok ? "var(--green)" : "var(--red)" }}>
          <Icon name={chain.ok ? "seal" : "warning"} size={20} />
          {chain.ok ? "Signed list intact" : "Signed list broken"}
        </span>
        <span className="tertiary">{inForce} notices in force · {chain.checked} entries checked</span>
        <Icon name="chevron" size={16} style={{ color: "var(--label-3)" }} />
      </Link>

      <div className="home-steps">
        {STEPS.map((s, i) => (
          <div key={s.t} className="card card-pad home-step">
            <span className="home-step-icon"><Icon name={s.icon} size={22} /></span>
            <h2 className="home-step-title">{i + 1}. {s.t}</h2>
            <p className="tertiary">{s.s}</p>
          </div>
        ))}
      </div>

      <section aria-labelledby="answers" className="home-center">
        <h2 id="answers" className="section-title">Answers you can get</h2>
        <div className="home-chips">
          {ANSWERS.map((a) => (
            <span key={a.t} className="home-chip" style={{ color: a.c }}><Icon name={a.icon} size={16} />{a.t}</span>
          ))}
        </div>
      </section>

      <div className="home-ways">
        {WAYS.map((w) => (
          <Link key={w.href} href={w.href} className="card card-hover home-way">
            <Icon name={w.icon} size={20} />{w.t}
          </Link>
        ))}
      </div>

      <p className="home-foot tertiary">Demo with invented data. Not an INEC service.</p>
    </div>
  );
}
