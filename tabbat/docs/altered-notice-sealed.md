# Altered-notice test, second set (sealed)

Written by `scripts/eval-altered-sealed.mts --report`. Every number is also in [evaluation-altered-sealed.json](evaluation-altered-sealed.json).
The set, its seal and its rules are in `scripts/eval-sets/altered-sealed.README.md`. It was frozen in its own commit before any rule was changed.

**Sealed runs:** old code run 1 on 2026-12-12; new code run 1 on 2026-12-12. Set SHA-256 `ecfc6977676a0ab184700bffce1ce47fd4ee17acbf3720ec28717ea162cf5336`, matching the seal.

## Result

A **false alarm** is a harmless copy of a genuine notice that Tabbat did not call official. A **missed change** is a tampered copy that Tabbat called official (verified or outdated). Missed changes must stay at 0.

| Sealed split | Old code: main at 52d4efa (54fdce25778d) | New code (2051b793e343) |
|---|---|---|
| Harmless copies | 1103 | 1103 |
| False alarms | 42.0% (463 of 1103; 39.1 to 44.9%) | 1.3% (14 of 1103; 0.8 to 2.1%) |
| Tampered copies | 717 | 717 |
| **Missed changes (called official)** | 0.0% (0 of 717; 0.0 to 0.5%) | 0.0% (0 of 717; 0.0 to 0.5%) |
| Tampered copies answered "altered" with the right original | 99.6% (714 of 717; 98.8 to 99.9%) | 99.6% (714 of 717; 98.8 to 99.9%) |

The brackets show the count and the 95% Wilson interval. Cases from one notice are not independent, so the true intervals are wider.
The code column shows the first 12 hex digits of the SHA-256 of `normalize.ts`.

### By language

| Language | False alarms: old | False alarms: new | Missed changes: old | Missed changes: new |
|---|---|---|---|---|
| English | 42.4% (216 of 509; 38.2 to 46.8%) | 1.4% (7 of 509; 0.7 to 2.8%) | 0.0% (0 of 343; 0.0 to 1.1%) | 0.0% (0 of 343; 0.0 to 1.1%) |
| Hausa | 45.9% (67 of 146; 38.0 to 54.0%) | 4.1% (6 of 146; 1.9 to 8.7%) | 0.0% (0 of 86; 0.0 to 4.3%) | 0.0% (0 of 86; 0.0 to 4.3%) |
| Igbo | 39.6% (59 of 149; 32.1 to 47.6%) | 0.0% (0 of 149; 0.0 to 2.5%) | 0.0% (0 of 91; 0.0 to 4.1%) | 0.0% (0 of 91; 0.0 to 4.1%) |
| Pidgin | 45.4% (64 of 141; 37.4 to 53.6%) | 0.7% (1 of 141; 0.1 to 3.9%) | 0.0% (0 of 99; 0.0 to 3.7%) | 0.0% (0 of 99; 0.0 to 3.7%) |
| Yoruba | 36.1% (57 of 158; 29.0 to 43.8%) | 0.0% (0 of 158; 0.0 to 2.4%) | 0.0% (0 of 98; 0.0 to 3.8%) | 0.0% (0 of 98; 0.0 to 3.8%) |

### Notices never seen while tuning

Five notices give cases only to the sealed split. They show whether the new rules work on notices that were not available while tuning.

| Notices | False alarms: old | False alarms: new | Missed changes: old | Missed changes: new |
|---|---|---|---|---|
| Also in the development split (12) | 41.5% (265 of 639; 37.7 to 45.3%) | 1.1% (7 of 639; 0.5 to 2.2%) | 0.0% (0 of 417; 0.0 to 0.9%) | 0.0% (0 of 417; 0.0 to 0.9%) |
| Sealed only (5) | 42.7% (198 of 464; 38.3 to 47.2%) | 1.5% (7 of 464; 0.7 to 3.1%) | 0.0% (0 of 300; 0.0 to 1.3%) | 0.0% (0 of 300; 0.0 to 1.3%) |

### By kind of change

| Kind | Cases | Old code | New code |
|---|---|---|---|
| h-amount (false alarms) | 5 | 60.0% (3 of 5; 23.1 to 88.2%) | 0.0% (0 of 5; 0.0 to 43.4%) |
| h-app-line (false alarms) | 76 | 50.0% (38 of 76; 39.0 to 61.0%) | 0.0% (0 of 76; 0.0 to 4.8%) |
| h-case (false alarms) | 41 | 0.0% (0 of 41; 0.0 to 8.6%) | 0.0% (0 of 41; 0.0 to 8.6%) |
| h-combo (false alarms) | 73 | 68.5% (50 of 73; 57.1 to 78.0%) | 11.0% (8 of 73; 5.7 to 20.2%) |
| h-date (false alarms) | 58 | 24.1% (14 of 58; 15.0 to 36.5%) | 0.0% (0 of 58; 0.0 to 6.2%) |
| h-diacritics (false alarms) | 11 | 100.0% (11 of 11; 74.1 to 100.0%) | 0.0% (0 of 11; 0.0 to 25.9%) |
| h-emoji (false alarms) | 75 | 17.3% (13 of 75; 10.4 to 27.4%) | 0.0% (0 of 75; 0.0 to 4.9%) |
| h-export (false alarms) | 78 | 100.0% (78 of 78; 95.3 to 100.0%) | 0.0% (0 of 78; 0.0 to 4.7%) |
| h-footer (false alarms) | 51 | 0.0% (0 of 51; 0.0 to 7.0%) | 0.0% (0 of 51; 0.0 to 7.0%) |
| h-format (false alarms) | 79 | 19.0% (15 of 79; 11.9 to 29.0%) | 1.3% (1 of 79; 0.2 to 6.8%) |
| h-inline-prefix (false alarms) | 60 | 100.0% (60 of 60; 94.0 to 100.0%) | 0.0% (0 of 60; 0.0 to 6.0%) |
| h-invisible (false alarms) | 79 | 26.6% (21 of 79; 18.1 to 37.2%) | 2.5% (2 of 79; 0.7 to 8.8%) |
| h-phone (false alarms) | 15 | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 15; 0.0 to 20.4%) |
| h-punct (false alarms) | 84 | 34.5% (29 of 84; 25.2 to 45.2%) | 0.0% (0 of 84; 0.0 to 4.4%) |
| h-quote (false alarms) | 65 | 33.8% (22 of 65; 23.5 to 46.0%) | 0.0% (0 of 65; 0.0 to 5.6%) |
| h-space (false alarms) | 84 | 0.0% (0 of 84; 0.0 to 4.4%) | 0.0% (0 of 84; 0.0 to 4.4%) |
| h-time (false alarms) | 48 | 6.3% (3 of 48; 2.1 to 16.8%) | 6.3% (3 of 48; 2.1 to 16.8%) |
| h-trailer (false alarms) | 91 | 100.0% (91 of 91; 95.9 to 100.0%) | 0.0% (0 of 91; 0.0 to 4.1%) |
| h-unicode (false alarms) | 30 | 0.0% (0 of 30; 0.0 to 11.4%) | 0.0% (0 of 30; 0.0 to 11.4%) |
| t-amount (missed changes) | 5 | 0.0% (0 of 5; 0.0 to 43.4%) | 0.0% (0 of 5; 0.0 to 43.4%) |
| t-covered (missed changes) | 263 | 0.0% (0 of 263; 0.0 to 1.4%) | 0.0% (0 of 263; 0.0 to 1.4%) |
| t-date (missed changes) | 79 | 0.0% (0 of 79; 0.0 to 4.6%) | 0.0% (0 of 79; 0.0 to 4.6%) |
| t-link (missed changes) | 37 | 0.0% (0 of 37; 0.0 to 9.4%) | 0.0% (0 of 37; 0.0 to 9.4%) |
| t-lookalike-digit (missed changes) | 57 | 0.0% (0 of 57; 0.0 to 6.3%) | 0.0% (0 of 57; 0.0 to 6.3%) |
| t-meaning (missed changes) | 33 | 0.0% (0 of 33; 0.0 to 10.4%) | 0.0% (0 of 33; 0.0 to 10.4%) |
| t-name (missed changes) | 21 | 0.0% (0 of 21; 0.0 to 15.5%) | 0.0% (0 of 21; 0.0 to 15.5%) |
| t-not-added (missed changes) | 58 | 0.0% (0 of 58; 0.0 to 6.2%) | 0.0% (0 of 58; 0.0 to 6.2%) |
| t-not-removed (missed changes) | 7 | 0.0% (0 of 7; 0.0 to 35.4%) | 0.0% (0 of 7; 0.0 to 35.4%) |
| t-number (missed changes) | 40 | 0.0% (0 of 40; 0.0 to 8.8%) | 0.0% (0 of 40; 0.0 to 8.8%) |
| t-phone (missed changes) | 27 | 0.0% (0 of 27; 0.0 to 12.5%) | 0.0% (0 of 27; 0.0 to 12.5%) |
| t-place (missed changes) | 15 | 0.0% (0 of 15; 0.0 to 20.4%) | 0.0% (0 of 15; 0.0 to 20.4%) |
| t-time (missed changes) | 57 | 0.0% (0 of 57; 0.0 to 6.3%) | 0.0% (0 of 57; 0.0 to 6.3%) |
| t-weekday (missed changes) | 18 | 0.0% (0 of 18; 0.0 to 17.6%) | 0.0% (0 of 18; 0.0 to 17.6%) |

## The first set, old code and new code

The first set (`scripts/eval-altered.mts`, [altered-notice-test.md](altered-notice-test.md)) is **not held out**: it was used to fix the code before, and its false alarms were used to tune this change. Treat these numbers as development numbers.

| First set | Old code: last report, code at cb42835 | New code |
|---|---|---|
| False alarms | 10.2% (103 of 1006; 8.5 to 12.3%) | 0.1% (1 of 1006; 0.0 to 0.6%) |
| Changed messages called official | 0.0% (0 of 4470; 0.0 to 0.1%) | 0.0% (0 of 4470; 0.0 to 0.1%) |
| Changed messages given the expected answer | 100.0% (4470 of 4470; 99.9 to 100.0%) | 100.0% (4470 of 4470; 99.9 to 100.0%) |

## Text-cleaning test (evaluation-report.md, section 1)

The same 196 cases as section 1 of [evaluation-report.md](evaluation-report.md), run by `scripts/eval-text-cleaning.mts`, a copy of that section, on old and new code. That report is written by `npm run eval`, which also writes the claim-matching numbers, so it was not run again here.

| | Old code: main at 52d4efa | New code |
|---|---|---|
| Still matched to the right notice | 92.3% (181 of 196; 87.8 to 95.3%) | 93.9% (184 of 196; 89.6 to 96.5%) |

**The 100% target is wrong for this set.** Its "weekday dropped" artefact removes `Monday, ` or `Friday, ` from "Monday to Friday, 9am", which changes the opening days, so those copies are not harmless. 7 of the 196 cases make that change (on their own or inside a combination). Tabbat is right to call them altered. Without them: old 95.8% (181 of 189; 91.9 to 97.8%), new 97.4% (184 of 189; 94.0 to 98.9%).

## Failures on the sealed split, new code

14 cases: every false alarm and every missed change. The full text is in the JSON file under `after.failures` (tampered copies with another not-official answer are listed there too).

| Kind | Family | Notice | Answer | Count |
|---|---|---|---|---|
| harmless | h-combo | pvc-lagos-old | altered | 2 |
| harmless | h-combo | pu-kano | altered | 1 |
| harmless | h-invisible | offcycle-postponed | altered | 1 |
| harmless | h-time | hausa-notice | altered | 1 |
| harmless | h-combo | hausa-notice | altered | 2 |
| harmless | h-combo | pcm-hotline | altered | 1 |
| harmless | h-format | en-townhall | altered | 1 |
| harmless | h-invisible | en-townhall | altered | 1 |
| harmless | h-combo | en-townhall | altered | 1 |
| harmless | h-time | ha-pvc | altered | 2 |
| harmless | h-combo | ha-pvc | altered | 1 |

## What to keep in mind

- All notices and changes are synthetic and made by a program. Real forwarded messages may differ.
- The Yoruba, Igbo, Pidgin and new Hausa notices were written by an AI agent and not checked by native speakers.
- Tone marks, dots under letters and hooked Hausa letters are ignored only when one of the two texts has none of that kind (typed on a phone without them, or typed in full). Then a change made only by such a mark is not caught: in Yoruba and Igbo two words can differ only by tone. A changed mark in a text where both sides carry marks is caught. No case in this set tests the first situation.
- The remaining false alarms on the sealed split: Hausa times written another way (`ƙarfe 8.30`, `ƙarfe 9:00`; 6 cases), italic marks around a whole message that ends in a mail line or a link (2), a right-to-left mark next to a digit, which is kept on purpose because it can reorder digits on screen (2), an emoji before a copied-chat prefix (1), `>> FW:` together (1), and a check-code line with code marks around `tabbat.ng:` (1). None was fixed after the sealed run.
- Text only. Pictures, voice notes and the screens were not tested.
