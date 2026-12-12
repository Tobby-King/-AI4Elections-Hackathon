# Second altered-notice test: development and sealed splits

Built on 12 Dec 2026 by `npx tsx scripts/altered-sealed-build.mts`, from the code at commit `cb42835`, **before any change to the text rules**. This commit holds only the set, its builder and this file. No code was changed in it.

## Why a new set

The first altered-notice test (`scripts/eval-altered.mts`, report in `docs/altered-notice-test.md`) is **no longer held out**:

- Its changed-message categories were used to fix the code. Caught went from 68.5% to 100% on those very cases, and six categories were added after their faults were known.
- Every one of its 103 false alarms is listed, with full text, in `docs/evaluation-altered.json`. Anyone changing the rules can see them.

So it is now a development set. This set is new, and its sealed split has not been run.

## What is in it

- 17 notices: the 8 signed seed notices (7 English, 1 Hausa) and 9 written for this test only (2 Yoruba, 2 Igbo, 2 Pidgin, 2 English, 1 Hausa). The 9 are in `altered-notices.json` and are signed only into a throwaway registry when scored, never into the demo.
- 5 notices appear **only in the sealed split** (`yo-pvc`, `ig-relocate`, `pcm-hotline`, `en-townhall`, `ha-pvc`). No case from them was available for tuning. `yo-pvc` is signed without tone marks or dots; its harmless cases include the full spelling.
- For the other 12 notices, each case was put in the development split with chance 0.45, else in the sealed split.
- **Harmless** cases (should be called official): lines chat and mail apps add above or below, `Fwd:` prefixes, name and time from a copied chat, quotes, bold/italic/code marks, spaces and line breaks, decorative emoji, capital letters, curly quotes and dashes, invisible characters, compatibility characters (bold maths letters, full-width digits), dates, times, phone numbers and amounts written another way, tone marks, dots and hooked letters left out or typed, the right check-code line, and two or three of these together.
- **Tampered** cases (must never be called official): dates, times, places, plain numbers, names, meaning words, phone numbers, links and amounts changed; "not" added or removed (in each language); days of the week changed; digits drawn with letters (O for 0); and any of these hidden under one or two harmless changes.
- Not in either group on purpose: crossed-out text, letters from another script that look the same (Cyrillic а), cancelling or mocking emoji, and words added by a person. The first test covers these as changes.

| Split | Harmless | Tampered | File | SHA-256 |
|---|---|---|---|---|
| Development | 506 | 363 | `altered-dev.jsonl` | `005d2bf765f94fb86e29418719db4f4f4b69f3a4cd9e50bdc37c278d01a407a9` |
| Sealed | 1103 | 717 | `altered-sealed.jsonl` | `ecfc6977676a0ab184700bffce1ce47fd4ee17acbf3720ec28717ea162cf5336` |

Notices file `altered-notices.json`: `d58834376e3e9b5fd9531b09e3e1b2592dace5934901ed85f2600deb2908286a`. Counts by language and family are in `altered-sealed.meta.json`.

Case text `{CODE}` stands for the notice's check code, filled in when scored (`{code}` for the lower-case form).

## Rules for use

- Tune only on the development split and the first test.
- The sealed split is scored once, at the end, for the old code and the new code, by `scripts/eval-altered-sealed.mts --split=sealed`. The script checks the SHA-256 against `altered-sealed.meta.json` and counts the runs.
- Do not change the rules because of the sealed results. Report them as they are.

## Limits

- The writer of the set (an AI agent) had read `src/lib/normalize.ts` before writing it, so the set is not blind to the method. The 5 sealed-only notices and the one-time run are the guard against this.
- The cases are made by a program, so most of the sealed split comes from the same generators as the development split. A good development score says less about kinds of forwarding not listed above.
- Cases from one notice are not independent, so the true intervals are wider than the Wilson intervals reported.
- The Yoruba, Igbo, Pidgin and Hausa notices written for this test have not been checked by native speakers.
