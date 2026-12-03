"use client";

import { ModeSwitch } from "@/components/ModeSwitch";
import { ComponentsMode } from "./ComponentsMode";

export function DashboardClient() {
  return (
    <div className="dash-page">
      <header className="tile dash-hero dot-grid">
        <div className="dash-hero-copy">
          <div className="tile-label"><b>00</b> Dashboard · Public analytics</div>
          <h1 className="large-title dash-title">The election signal, <span className="grad-text">live</span>.</h1>
          <p className="callout secondary">Your own views, built from live, aggregated data. Every number is computed on the server; nothing is guessed.</p>
        </div>
        <ModeSwitch on={false} />
      </header>
      <ComponentsMode />
    </div>
  );
}
