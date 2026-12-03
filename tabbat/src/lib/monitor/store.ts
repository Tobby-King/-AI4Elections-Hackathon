import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { MonitorState } from "./types";

/**
 * Monitoring data is internal (staff drafts, collected posts), so it lives in
 * its own file, never in the public registry state. Kept small: findings are
 * pruned after the retention period.
 */
export function monitorDir(): string {
  return path.join(process.env.TABBAT_DATA_DIR ?? path.join(process.cwd(), "data"), "monitor");
}

const g = globalThis as unknown as { __tabbatMonitor?: { dir: string; state: MonitorState } };

export function loadMonitor(): MonitorState {
  const dir = monitorDir();
  if (g.__tabbatMonitor?.dir === dir) return g.__tabbatMonitor.state;
  mkdirSync(path.join(dir, "shots"), { recursive: true });
  const file = path.join(dir, "monitor.json");
  const state: MonitorState = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as MonitorState)
    : { version: 1, watchlists: [], findings: [], rumours: [], alerts: [], runs: [] };
  g.__tabbatMonitor = { dir, state };
  return state;
}

export function saveMonitor(): void {
  const s = loadMonitor();
  const file = path.join(monitorDir(), "monitor.json");
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(s), { encoding: "utf8", mode: 0o600 });
  renameSync(tmp, file);
}
