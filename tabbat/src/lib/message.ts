/** Small checks on incoming text, shared by the server and the pages. */

/** Most characters Tabbat reads in one message. Longer text is refused, never cut. */
export const MAX_MESSAGE = 4000;

/** The message is too long to read completely, so no answer can be given. */
export class TooLongError extends Error {
  override name = "TooLongError";
  constructor() {
    super(`This message is too long to check. Please send up to ${MAX_MESSAGE.toLocaleString("en-US")} characters.`);
  }
}

/** The stored data is damaged, so nothing may be confirmed or signed. */
export class DataError extends Error {
  override name = "DataError";
}

/** Error classes can be loaded twice by the bundler, so compare names. */
export const isTooLong = (e: unknown) => e instanceof Error && e.name === "TooLongError";
export const isDataError = (e: unknown) => e instanceof Error && e.name === "DataError";

/** Nothing a person can see: spaces, control, format and filler characters only. */
export function isBlank(s: string): boolean {
  return !/[^\s\p{C}\p{Z}\p{Default_Ignorable_Code_Point}⠀]/u.test(s);
}

const ASK = "status|ticket|tikiti|tikitin|tiketi|tíkẹ́ẹ̀tì|check|my|the|please|pls|abeg|of|for|on|is|no|number|code";
const TICKET = new RegExp(`^[^\\p{L}\\p{N}]*(?:(?:${ASK})[^\\p{L}\\p{N}]+)*TQ[^\\p{L}\\p{N}]{0,3}([0-9A-Z]{4})[^\\p{L}\\p{N}]*$`, "iu");

/** The ticket when the whole text only asks about one ("TQ9HXC", "my ticket TQ 9HXC."), as TQ-XXXX. */
export function parseTicket(raw: string): string | null {
  if (raw.length > 120) return null;
  const s = raw.normalize("NFKC").replace(/\p{Cf}/gu, "").trim();
  const m = s.match(TICKET);
  return m ? `TQ-${m[1].toUpperCase()}` : null;
}

/** In a box that only takes tickets, the four characters alone are enough. */
export function ticketInput(raw: string): string | null {
  return parseTicket(raw) ?? (raw.length <= 120 && /^\s*[0-9A-Z]{4}\s*$/i.test(raw) ? `TQ-${raw.trim().toUpperCase()}` : null);
}
