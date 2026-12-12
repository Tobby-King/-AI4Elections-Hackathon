# Sealed triage set (triage-sealed)

Tests the **reading order** of Tabbat's harm triage: how many messages a reviewer must read to find 50%, 80% and 90% of the harmful ones. It is not a claim-matching set.

- 440 synthetic messages, 88 each in English, Pidgin, Hausa, Yorùbá and Igbo, incl. chat style, typos and code-switching, and 30 near-duplicate bursts (15 harmful, 15 harmless). 123 are labelled harmful.
- **AI-drafted, not reviewed by native speakers.** Labels follow `triage-labelling-guide.md` and were written blind: the writer read only that guide, not the triage code, its keyword lists or the keyword baseline.
- Frozen on 12 Dec 2026, 11:42 WAT, on commit 52d4efa, **before any change to triage**. The person changing triage has not read it.
- SHA-256 `15c6de1da68a22d931b25282dbf84bd7c2f509f2d7d0c0b0ce5bf8619c0c0833` (also in `triage-sealed.meta.json`).

## Rules
Tune only on `triage-dev.jsonl` (280 messages, written separately by another blind writer under the same guide). Score this set once, with `npx tsx scripts/eval-triage.mts --final`, which checks the hash and records each run in `docs/evaluation-triage.json`. Other scripts refuse it (`scripts/sealed.ts`).
