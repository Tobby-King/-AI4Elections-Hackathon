// Warm Tabbat's model in the background so the first question is fast.
import { warmPlanner } from "./lib/insights";

if (process.env.TABBAT_LLM_URL) void warmPlanner().catch(() => undefined);

// Monitoring: scheduled searches and live sample posts (off with MONITOR_SCHEDULER=off).
void import("./lib/monitor").then((m) => m.startMonitorScheduler()).catch(() => undefined);
