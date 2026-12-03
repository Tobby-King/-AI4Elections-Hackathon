"use client";

import { ModeSwitch } from "@/components/ModeSwitch";
import { ComponentsMode } from "./ComponentsMode";

export function DashboardClient() {
  return (
    <div className="dash-page">
      <header className="tile dash-hero dot-grid">
        <div className="dash-hero-copy">
          <h1 className="large-title dash-title">Live <span className="grad-text">numbers</span></h1>
        </div>
        <ModeSwitch on={false} />
      </header>
      <ComponentsMode />
    </div>
  );
}
