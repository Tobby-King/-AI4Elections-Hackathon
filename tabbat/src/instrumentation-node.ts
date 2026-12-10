// Refuse to start in production when the private keys could not be encrypted at rest.
import { requireKeyInProduction } from "./lib/key-encryption";
// Warm Tabbat's model in the background so the first question is fast.
import { warmPlanner } from "./lib/insights";

if (process.env.NEXT_PHASE !== "phase-production-build") {
  try {
    requireKeyInProduction();
  } catch (e) {
    console.error(`[tabbat] ${(e as Error).message}`);
    process.exit(1);
  }
}

if (process.env.TABBAT_LLM_URL) void warmPlanner().catch(() => undefined);

// Monitoring: scheduled searches and live sample posts (off with MONITOR_SCHEDULER=off).
void import("./lib/monitor").then((m) => m.startMonitorScheduler()).catch(() => undefined);
