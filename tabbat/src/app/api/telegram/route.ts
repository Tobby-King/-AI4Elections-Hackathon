import * as T from "@/lib/tabbat";
import { safeEqual } from "@/lib/crypto";
import { unsignedAllowed } from "@/lib/callback-auth";
import { body, safeError, whole, takeToken } from "@/lib/http";
import { publicDemo } from "@/lib/llm";
import { problemReply, ticketLine } from "@/lib/channels";
import { isBlank, parseTicket } from "@/lib/message";

export const dynamic = "force-dynamic";

/**
 * Telegram bot webhook. Replies inline using the webhook-response method so
 * no bot token is needed on the reply path. Set TELEGRAM_WEBHOOK_SECRET and
 * pass it as secret_token when calling setWebhook. Telegram then sends it in
 * X-Telegram-Bot-Api-Secret-Token, which is compared in constant time. Without
 * it the webhook stays closed, unless TABBAT_ALLOW_UNSIGNED_CALLBACKS=true on a
 * local copy (never in production). A repeated update is answered with nothing.
 */
let lastIds: number[] = [];

/** The short answer, with a fact-check's link kept at the end. */
async function shortAnswer(text: string): Promise<string> {
  const r = await T.verify(text, { channel: "telegram" });
  return T.withContext(r, T.withSourceLink(r, r.short, 4000), 4000);
}

async function answer(text: string): Promise<string> {
  try {
    const ticket = parseTicket(text);
    return ticket ? ticketLine(ticket, undefined, 4000) : await shortAnswer(text);
  } catch (e) {
    const reply = problemReply(e, text);
    if (reply) return reply;
    throw e;
  }
}

export async function POST(req: Request) {
  // The public demo has no real channels: nothing comes in and no reply goes out.
  if (publicDemo()) return new Response("off in the public demo", { status: 403 });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret && !unsignedAllowed()) return new Response("not set up", { status: 503 });
  if (secret && !safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return new Response("forbidden", { status: 403 });
  let update: { update_id?: number; message?: { chat?: { id?: number }; text?: string; caption?: string } };
  try {
    update = await body(req);
  } catch (e) {
    const { status, message } = safeError(e);
    return Response.json({ error: message }, { status });
  }
  const chatId = update.message?.chat?.id;
  const text = whole(update.message?.text) || whole(update.message?.caption);
  if (typeof chatId !== "number") return Response.json({});
  if (typeof update.update_id === "number") {
    if (lastIds.includes(update.update_id)) return Response.json({});
    lastIds = [...lastIds.slice(-999), update.update_id];
  }
  // One chat cannot flood the queue, and all chats together have a limit. The id is only hashed, in memory.
  if (!takeToken(`telegram|${chatId}`, 20) || !takeToken("all|telegram", 600)) return Response.json({});
  const reply = /^\/start/.test(text) || isBlank(text)
    ? "Welcome to Tabbat. Forward me any election message, or send a check code like TB-7K3Q, and I will tell you whether it is official, altered, outdated, already fact-checked, or not yet verified."
    : await answer(text);
  return Response.json({ method: "sendMessage", chat_id: chatId, text: reply.slice(0, 4000) });
}
