import { HttpError, requireRole, stillOpen, type Session } from "@/lib/auth";
import { subscribe } from "@/lib/monitor/bus";
import { ensureMonitor } from "@/lib/monitor";

export const dynamic = "force-dynamic";

const MAX_CONNECTED = 50;
let connected = 0;

/** Live updates over Server-Sent Events: new posts, rumour changes, alerts and runs. */
export async function GET(req: Request) {
  let s: Session;
  try {
    s = await requireRole("reviewer");
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 401;
    return new Response(status === 401 ? "sign in as a fact-checker" : "not allowed", { status });
  }
  if (connected >= MAX_CONNECTED) return new Response("too many live connections", { status: 503 });
  connected++;
  try {
    await ensureMonitor();
  } catch {
    connected--;
    return new Response("not available", { status: 503 });
  }
  const enc = new TextEncoder();
  let stop: () => void = () => {
    connected--;
    stop = () => undefined;
  };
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
      const off = subscribe((e) => stillOpen(s) && send(e.type, e));
      const end = () => {
        stop();
        try { controller.close(); } catch { /* closed */ }
      };
      // Signing out, or the session ending, also ends the live updates.
      const ping = setInterval(() => (stillOpen(s) ? send("ping", { at: Date.now() }) : end()), 20_000);
      stop = () => {
        off();
        clearInterval(ping);
        connected--;
        stop = () => undefined;
      };
      req.signal.addEventListener("abort", end);
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
