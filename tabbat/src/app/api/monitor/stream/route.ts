import { requireRole } from "@/lib/auth";
import { subscribe } from "@/lib/monitor/bus";
import { ensureMonitor } from "@/lib/monitor";

export const dynamic = "force-dynamic";

/** Live updates over Server-Sent Events: new posts, rumour changes, alerts and runs. */
export async function GET(req: Request) {
  try {
    await requireRole("reviewer");
  } catch {
    return new Response("sign in as a fact-checker", { status: 401 });
  }
  await ensureMonitor();
  const enc = new TextEncoder();
  let stop = () => undefined as void;
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          stop();
        }
      };
      send("ready", { at: new Date().toISOString() });
      const off = subscribe((e) => send(e.type, e));
      const ping = setInterval(() => send("ping", { at: Date.now() }), 20_000);
      stop = () => {
        off();
        clearInterval(ping);
      };
      req.signal.addEventListener("abort", () => {
        stop();
        try { controller.close(); } catch { /* closed */ }
      });
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
