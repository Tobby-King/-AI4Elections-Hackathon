import * as T from "@/lib/tabbat";
import { safeEqual } from "@/lib/crypto";

export const dynamic = "force-dynamic";

/**
 * Telegram bot webhook. Replies inline using the webhook-response method so
 * no bot token is needed on the reply path. Set TELEGRAM_WEBHOOK_SECRET and
 * pass it as secret_token when calling setWebhook.
 */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && !safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response("forbidden", { status: 403 });
  const update = (await req.json().catch(() => null)) as { message?: { chat?: { id?: number }; text?: string; caption?: string } } | null;
  const chatId = update?.message?.chat?.id;
  const text = update?.message?.text ?? update?.message?.caption ?? "";
  if (!chatId) return Response.json({});
  const reply = /^\/start/.test(text) || !text.trim()
    ? "Welcome to Tabbat. Forward me any election message, or send a check code like TB-7K3Q, and I will tell you whether it is official, altered, outdated, already fact-checked, or not yet verified."
    : (await T.verify(text, { channel: "telegram" })).short;
  return Response.json({ method: "sendMessage", chat_id: chatId, text: reply.slice(0, 4000) });
}
