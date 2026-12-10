/** Counts behind the fresh matching test, worked out from the saved result. Null when the result is missing or unusable. */
export interface HeldOut { n: number; precision: number | null; recall: number | null; answered: number; positives: number; date?: string; runs?: number }

export function freshHeadline(h: HeldOut | undefined): { found: number; known: number; right: number; answered: number; n: number } | null {
  if (!h || !(h.positives > 0) || h.recall === null || !Number.isFinite(h.recall)) return null;
  return {
    found: Math.round(h.recall * h.positives),
    known: h.positives,
    right: h.precision === null ? 0 : Math.round(h.precision * h.answered),
    answered: h.answered,
    n: h.n,
  };
}

export const pc = (v: number | null) => (v === null ? "no answers" : `${Math.round(v * 1000) / 10}%`);
