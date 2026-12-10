import { useEffect, useRef, useState } from "react";
import type { DebunkDraft, Lang, Rating } from "@/lib/types";

// Small pieces the staff pages share, kept apart so they can be tested.

/** The server's reply when nobody is signed in any more. */
export const isSignedOut = (e: unknown) => /^sign in as /i.test(e instanceof Error ? e.message : "");

/** Says when a session has ended by itself, and calls `forget` when a different person signs in or the person signs out. */
export function useSessionEnd(session: { id: string; name: string } | null, loading: boolean, forget: () => void) {
  const last = useRef<{ id: string; name: string } | null>(null);
  const leaving = useRef(false);
  const [ended, setEnded] = useState<string | null>(null);
  const forgetRef = useRef(forget);
  forgetRef.current = forget;
  useEffect(() => {
    if (loading) return;
    if (session) {
      if (last.current && last.current.id !== session.id) forgetRef.current();
      last.current = session;
      leaving.current = false;
      setEnded(null);
    } else if (last.current && leaving.current) {
      forgetRef.current();
      last.current = null;
      leaving.current = false;
    } else if (last.current) setEnded(last.current.name);
  }, [session, loading]);
  return { ended, leave: () => { leaving.current = true; } };
}

export const ENDED = (name: string, unsaved: boolean) => `Your session ended. ${unsaved ? `Your unsaved text is kept in this tab. Sign in as ${name} to go on.` : "Please sign in again."}`;

/** What the fact-checker has on screen for one ticket. */
export interface Form {
  draft: DebunkDraft | null;
  claim: string;
  rating: Rating;
  summary: Partial<Record<Lang, string>>;
  reply: string;
  /** True once the person has changed something. */
  dirty: boolean;
}

export function formOf(d?: DebunkDraft | null): Form {
  if (!d) return { draft: null, claim: "", rating: "false", summary: { en: "" }, reply: "", dirty: false };
  return { draft: d, claim: d.claim, rating: d.rating, summary: { en: d.summaryEn, pcm: d.reply.pcm, ha: d.reply.ha, yo: d.reply.yo, ig: d.reply.ig }, reply: d.reply.en ?? "", dirty: false };
}

/** The ticket on screen: the chosen one, even after it has left the list. Never a different one. */
export function openTicket<T extends { id: string }>(items: T[], sel: string | null, shown: T | null): T | undefined {
  return items.find((i) => i.id === sel) ?? (sel && shown?.id === sel ? shown : undefined);
}
