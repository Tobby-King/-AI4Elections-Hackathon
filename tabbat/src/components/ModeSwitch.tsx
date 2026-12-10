"use client";

import Link from "next/link";
import { Icon } from "./Icon";

/**
 * Segmented switch between the Components dashboard (/dashboard) and AI mode (/ai).
 * Both sides are real links, so they prefetch, work without JS and announce the current page.
 */
export function ModeSwitch({ on, onHero = false }: { on: boolean; onHero?: boolean }) {
  return (
    <nav className={`mode-seg${on ? " is-ai" : ""}${onHero ? " on-hero" : ""}`} aria-label="Dashboard view">
      <span className="mode-thumb" aria-hidden />
      <Link href="/dashboard" className="mode-opt" aria-current={on ? undefined : "page"} prefetch>
        <Icon name="chart" size={15} stroke={2.2} />
        <span>Dashboard</span>
      </Link>
      <Link href="/ai" className="mode-opt" aria-current={on ? "page" : undefined} prefetch>
        <Icon name="sparkles" size={15} stroke={2.2} />
        <span>Ask<span className="mode-label-long"> AI</span></span>
      </Link>
    </nav>
  );
}
