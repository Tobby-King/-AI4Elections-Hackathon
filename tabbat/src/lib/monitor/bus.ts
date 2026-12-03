import { EventEmitter } from "node:events";

/** Live updates for the monitoring dashboard (sent over Server-Sent Events). */
export type MonitorEvent =
  | { type: "findings"; watchlistId: string; added: number; rumours: string[] }
  | { type: "rumour"; rumourId: string; watchlistId: string }
  | { type: "alert"; alertId: string; rumourId: string; severity: string; title: string; body: string }
  | { type: "run"; status: "started" | "finished"; detail?: string }
  | { type: "watchlists" };

const g = globalThis as unknown as { __tabbatMonitorBus?: EventEmitter };
const bus = (g.__tabbatMonitorBus ??= new EventEmitter().setMaxListeners(200));

export function publish(e: MonitorEvent) {
  bus.emit("event", e);
}

export function subscribe(fn: (e: MonitorEvent) => void): () => void {
  bus.on("event", fn);
  return () => bus.off("event", fn);
}
