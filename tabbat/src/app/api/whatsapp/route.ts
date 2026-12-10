import { readText } from "@/lib/http";
import { publicDemo } from "@/lib/llm";
import { handlePayload, validSignature, verifySubscription } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/** Meta webhook verification handshake. */
export async function GET(req: Request) {
  if (publicDemo()) return new Response("off in the public demo", { status: 403 });
  const challenge = verifySubscription(new URL(req.url).searchParams);
  return challenge ? new Response(challenge, { headers: { "content-type": "text/plain" } }) : new Response("forbidden", { status: 403 });
}

/** Incoming WhatsApp messages. Always answers 200 quickly so Meta does not retry valid deliveries. */
export async function POST(req: Request) {
  // The public demo has no real channels: nothing comes in and no reply goes out.
  if (publicDemo()) return new Response("off in the public demo", { status: 403 });
  let raw: string;
  try {
    raw = await readText(req, 256_000);
  } catch {
    return new Response("too large", { status: 413 });
  }
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"))) return new Response("bad signature", { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  try {
    await handlePayload(payload as Parameters<typeof handlePayload>[0]);
  } catch (e) {
    console.error("whatsapp:", (e as Error).message);
  }
  return Response.json({ ok: true });
}
