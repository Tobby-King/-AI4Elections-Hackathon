import { sendText } from "../whatsapp";
import { onAlert } from "./engine";
import { liveSearchOn } from "./safety";
import { loadMonitor, saveMonitor } from "./store";
import type { Alert } from "./types";

/**
 * Delivers alerts beyond the dashboard. Each channel is optional,
 * and all are off unless MONITOR_LIVE_SEARCH=true:
 *   MONITOR_ALERT_WEBHOOK_URL      POST JSON (Slack/Teams/any automation). Optional MONITOR_ALERT_WEBHOOK_SECRET is sent as a bearer token.
 *   MONITOR_ALERT_TELEGRAM_CHAT_ID with TELEGRAM_BOT_TOKEN  message to a staff group
 *   MONITOR_ALERT_WHATSAPP_TO      comma-separated staff numbers (WhatsApp only delivers free text within 24 hours of their last message; otherwise use an approved template)
 *   TABBAT_PUBLIC_URL              used to link the alert to the dashboard
 */
export function alertChannels() {
  if (!liveSearchOn()) return { webhook: false, telegram: false, whatsapp: false };
  return {
    webhook: Boolean(process.env.MONITOR_ALERT_WEBHOOK_URL),
    telegram: Boolean(process.env.MONITOR_ALERT_TELEGRAM_CHAT_ID && process.env.TELEGRAM_BOT_TOKEN),
    whatsapp: Boolean(process.env.MONITOR_ALERT_WHATSAPP_TO && process.env.WHATSAPP_TOKEN),
  };
}

function link(a: Alert) {
  const base = process.env.TABBAT_PUBLIC_URL?.replace(/\/$/, "");
  return base ? `${base}/monitor?rumour=${a.rumourId}` : `/monitor?rumour=${a.rumourId}`;
}

function text(a: Alert) {
  return `${a.severity === "critical" ? "🚨" : "⚠️"} ${a.title}\n${a.body}\nOpen: ${link(a)}`;
}

async function deliver(id: string): Promise<void> {
  const st = loadMonitor();
  const a = st.alerts.find((x) => x.id === id);
  if (!a) return;
  const ch = alertChannels();
  const jobs: Promise<Alert["deliveries"][number]>[] = [];
  if (ch.webhook) {
    jobs.push(
      fetch(process.env.MONITOR_ALERT_WEBHOOK_URL!, {
        method: "POST",
        headers: { "content-type": "application/json", ...(process.env.MONITOR_ALERT_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.MONITOR_ALERT_WEBHOOK_SECRET}` } : {}) },
        // "text" makes it readable in Slack and Teams incoming webhooks as is.
        body: JSON.stringify({ text: text(a), alert: { id: a.id, severity: a.severity, title: a.title, body: a.body, at: a.at, url: link(a) } }),
        signal: AbortSignal.timeout(8000),
      })
        .then((r) => ({ channel: "webhook" as const, ok: r.ok, detail: r.ok ? undefined : `HTTP ${r.status}` }))
        .catch((e) => ({ channel: "webhook" as const, ok: false, detail: String((e as Error).message).slice(0, 120) })),
    );
  }
  if (ch.telegram) {
    jobs.push(
      fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: process.env.MONITOR_ALERT_TELEGRAM_CHAT_ID, text: text(a), disable_web_page_preview: true }),
        signal: AbortSignal.timeout(8000),
      })
        .then((r) => ({ channel: "telegram" as const, ok: r.ok, detail: r.ok ? undefined : `HTTP ${r.status}` }))
        .catch((e) => ({ channel: "telegram" as const, ok: false, detail: String((e as Error).message).slice(0, 120) })),
    );
  }
  if (ch.whatsapp) {
    for (const to of process.env.MONITOR_ALERT_WHATSAPP_TO!.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10)) {
      jobs.push(
        sendText(to, text(a).slice(0, 4000), "")
          .then(() => ({ channel: "whatsapp" as const, ok: true }))
          .catch((e) => ({ channel: "whatsapp" as const, ok: false, detail: String((e as Error).message).slice(0, 120) })),
      );
    }
  }
  if (!jobs.length) return;
  const results = await Promise.all(jobs);
  a.deliveries.push(...results);
  saveMonitor();
}

let wired = false;
/** Called once by the monitor module so new alerts go out on every configured channel. */
export function wireNotifications() {
  if (wired) return;
  wired = true;
  onAlert((id) => void deliver(id));
}
