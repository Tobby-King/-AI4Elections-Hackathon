import type { ResolvedWidget, WidgetPlan } from "@/lib/insights";

const PINS_KEY = "tabbat.dashboard.pins";

export function loadPins(): WidgetPlan[] | null {
  try {
    const raw = localStorage.getItem(PINS_KEY);
    return raw ? (JSON.parse(raw) as WidgetPlan[]) : null;
  } catch {
    return null;
  }
}

export function savePins(p: WidgetPlan[]): void {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

export const planKey = (p: WidgetPlan) => JSON.stringify([p.dataset, p.groupBy, p.outcome, p.channel, p.lang]);

export const toPlan = (w: ResolvedWidget): WidgetPlan => ({ kind: w.kind, title: w.title, dataset: w.dataset, groupBy: w.groupBy, outcome: w.outcome, channel: w.channel, lang: w.lang });
