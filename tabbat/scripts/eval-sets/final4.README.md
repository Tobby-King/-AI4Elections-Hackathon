# Fourth sealed test set (final4)

Checks whether a voter message is matched to the right fact-check, or to none, with many near-miss distractors. It was made to test the high-precision setting chosen on 11 December 2026.

**AI-drafted, synthetic, not reviewed by native speakers.** No message came from a real voter.

## How it was written
- It was written blind on 11 December 2026 by a separate AI writer. That writer could read only (1) the archive's 53 ids, claims, ratings and English summaries and (2) `final3.README.md` for the labelling rules. It could not open the matching code, the tests or any other set, and it could not run anything in the project. Labels were written with the texts.
- An overlap check compared normalised text without the matcher. It found 2 lines identical to existing text: `final4-pcm-001`, identical to a `dev3` line, and `final4-pcm-002`, identical to an archive variant. The team lead re-worded those 2 lines by hand before sealing and kept their labels. After that, no line equals any other set's line or any archive text.
- It was sealed (SHA-256 below) in a commit **before any of the precision changes** to the matcher. The matcher must not be run on it until tuning is finished. Then it is run once, with `npx tsx scripts/eval-final.mts --set=final4`.

## What is in it
- **Size:** 320 messages, 64 per language: English, Pidgin, Hausa, Yorùbá and Igbo. The Yorùbá lines are 32 with tone marks and 32 without, written separately.
- **Should match (190, 38 per language):** every one of the 53 fact-checks is covered 3 or 4 times. Kinds: `direct` 20, `reworded` 50, `chat` 50 and `noisy` 70. The noisy lines split into `typo` 25, `code-switched` 25 and `short` 20.
- **Should match nothing (130, 40.6%):**
  - `hard-negative` 115:
    - near misses on the same topic but with the wrong detail: `near-miss-date` 15, `near-miss-place` 10, `near-miss-number` 15 and `near-miss-issuer` 10;
    - `denial` 15, `question` 15, `doubt` 10, `polarity-flip` 15 and `other-subject` 10.
  - `not-in-archive` 10.
  - `daily-chat` 5.
- **Ambiguous lines:** none is marked ambiguous. These are the writer's least certain labels:
  - `en/ha/ig-043`: a state collation centre, used as a near miss for `fc-collation-abuja`.
  - `en/pcm/ig-047` and `yo-024`: a state commission moving or cancelling a council poll.
  - `yo-050`: a very short line.
  - The 2019 postponement lines (`en/ha/ig-039`, `yo-020`): a near miss on the year.
- **Not included:** no denials or polarity flips of `fc-pvc-fee`. Such a line would assert `fc-pvc-free-true`.

## Development set
`dev4.jsonl` uses the same recipe and was written by a different AI writer run. It has 250 lines, minus 9 that were dropped because they equal archive text, another set or `final4`, leaving 241. It is for tuning and is not sealed. Its SHA-256 at creation is `fe2fa5f6e9f68af268f3357ecb6319c73dec89b82f21ea9bb4f236450f524eb5`.

SHA-256 of `final4.jsonl`: `d3da700f63ac6fe57f6bf4ff52bf84e7d42c21b28219c8d2827ca49e4c314d89` (also in `final4.meta.json`).
