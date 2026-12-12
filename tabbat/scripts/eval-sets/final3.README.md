# Third sealed test set (final3)

Checks whether a voter message is matched to the right fact-check, or to none, after the archive grew from 8 to 53 invented fact-checks (11 December 2026).

**AI-drafted, synthetic, not reviewed by native speakers.** No message came from a real voter.

## How it was written
- Written on 11 December 2026 by a separate AI writer that could read only (1) the archive's 53 ids, claims, ratings and English summaries and (2) `final2.README.md` for the labelling rules. It could not open the matching code, the tests, any other set, or run anything in the project. Labels were written with the texts.
- After writing, an overlap check (normalised text, no matcher) found 2 lines identical to lines in `final2.jsonl` (both `direct` positives). The team lead re-worded those 2 lines by hand, keeping their labels, before sealing. 3 archive variants that equalled held-out lines were re-worded in the archive instead. Final check: 0 of 240 lines equal any other set's line or any archive text.
- It was sealed (SHA-256 below) in the first commit of branch `sprint-matching`, on top of `main` at `04e9153`, **before any change to the matcher**. The matcher must not be run on it until tuning is finished; then once, with `npx tsx scripts/eval-final.mts --set=final3`.

## What is in it
- 240 messages, 48 per language: English, Pidgin, Hausa, Yorùbá (24 with tone marks, 24 without, written separately) and Igbo.
- 150 should match a fact-check (30 per language), covering all 53 fact-checks (2 to 4 each). Kinds: `direct` 20, `reworded` 40, `chat` 45, `noisy` 45 (`typo`, `code-switched`, `short`, 15 each).
- 90 should match nothing (18 per language): `hard-negative` 50 (denial, question, doubt, polarity-flip, time-difference, other-subject), `not-in-archive` 25 (plausible rumours no fact-check covers) and `daily-chat`/`true-notice` 15.
- No line is marked ambiguous. All counts are in `final3.meta.json`.

## Development set
`dev3.jsonl` (250 lines, same recipe, written by a different AI writer run) is for tuning. It is not sealed and may be read and run freely. Its SHA-256 at creation: `250445c52c84bf7a2067f2d4b39d92061d48f40f740e649f952a62d963b2e3d5`.

SHA-256 of `final3.jsonl`: `e755a3a97bdaecbec479d42b4faccf460ba3ea93b9731f1f2cf4c0e01bbe7451` (also in `final3.meta.json`).
