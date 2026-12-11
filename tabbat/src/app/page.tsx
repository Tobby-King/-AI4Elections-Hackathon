import Link from "next/link";
import { Icon, TabbatMark } from "@/components/Icon";
import { messageStatus } from "@/lib/registry";
import * as T from "@/lib/tabbat";

export const dynamic = "force-dynamic";

const FEATURES = [
  { href: "/phone", image: "/home/basic-phone.jpeg", alt: "A man checks his phone in a busy market", t: "Check on your phone", s: "Get election information anytime, even on a basic phone.", link: "Explore basic phone" },
  { href: "/registry", image: "/home/official-notice.jpeg", alt: "Election staff review a posted notice together", t: "Compare official notices", s: "Match messages with signed records and check what changed.", link: "View the signed list" },
  { href: "/check", image: "/home/phone-verification.jpeg", alt: "A voter checks a verified notice on a phone", t: "Verify with confidence", s: "See whether a message is official, altered, or needs a human review.", link: "Learn how checking works" },
];

export default function Home() {
  const idx = T.index();
  const chain = T.chainReport();
  const inForce = [...idx.messages.values()].filter((m) => messageStatus(m, idx) === "current").length;

  return (
    <div className="home">
      <aside className="home-disclaimer" aria-label="About check results">
        <span className="home-disclaimer-icon"><Icon name="info" size={16} /></span>
        <p><strong>Possible results</strong><span>A check may show a message as official, altered, outdated, fact-checked, or still in review.</span></p>
      </aside>

      <section className="home-hero">
        <Link href="/" className="home-logo" aria-label="Tabbat home"><TabbatMark size={46} color="#0b0f00" accent="#4e6e00" /></Link>
        <h1 className="display home-h1">Did INEC really?</h1>
        <p className="home-lede secondary">Check any election message before you forward it.</p>
        <div className="home-actions">
          <Link href="/check" className="home-cta">
            <span className="home-cta-top-key" aria-hidden />
            <span className="home-cta-text">Check a message now<svg className="home-cta-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
            <span className="home-cta-bottom-key-1" aria-hidden />
            <span className="home-cta-bottom-key-2" aria-hidden />
          </Link>
          <Link href="/ai" className="home-ask-link" aria-label="Ask Tabbat: open the voice and text assistant">
            <span className="home-ask-bubble"><Icon name="mic" size={16} stroke={2.1} />Ask Tabbat</span>
          </Link>
        </div>
      </section>

      <Link href="/registry" className="card card-hover home-status">
        <span className="home-status-icon"><Icon name={chain.ok ? "seal" : "warning"} size={26} /></span>
        <span className="home-status-copy">
          <span className="home-status-head" style={{ color: chain.ok ? "var(--green)" : "var(--red)" }}>
            {chain.ok ? "Signed list intact" : "Signed list broken"}
          </span>
          <span className="tertiary">{inForce} notices in force · {chain.checked} entries checked</span>
        </span>
        <span className={`home-status-pill${chain.ok ? " is-ok" : " is-error"}`}><i />{chain.ok ? "All systems verified" : "Review needed"}</span>
        <Icon name="chevron" size={16} className="home-status-arrow" />
      </Link>

      <div className="home-features">
        {FEATURES.map((feature) => (
          <Link key={feature.t} href={feature.href} className="card card-hover home-feature">
            <img src={feature.image} alt={feature.alt} />
            <span className="home-feature-copy">
              <strong>{feature.t}</strong>
              <span>{feature.s}</span>
              <em>{feature.link}<b aria-hidden>&rarr;</b></em>
            </span>
          </Link>
        ))}
      </div>

      <p className="home-foot tertiary">Demo with invented data. Not an INEC service.</p>
    </div>
  );
}
