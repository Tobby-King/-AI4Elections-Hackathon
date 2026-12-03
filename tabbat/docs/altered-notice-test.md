# Altered-notice test

Written by `scripts/eval-altered.mts`. Do not edit by hand. Run it again with `npx tsx scripts/eval-altered.mts`.
Every number here is also in [evaluation-altered.json](evaluation-altered.json).

## Result

**The safety rule held in every case.** The rule: a changed message must never be called official. "Outdated" also counts as official here, because it tells the reader the message is genuine.

| | Result |
|---|---|
| Changed messages tried | 4470 |
| Changed messages wrongly called official | **0.0% (0 of 4470; 0.0 to 0.1%)** |
| Changed messages given the expected answer (caught) | 100.0% (4470 of 4470; 99.9 to 100.0%) |
| Harmless changes tried | 1006 |
| Harmless changes wrongly rejected (false alarms) | 10.2% (103 of 1006; 8.5 to 12.3%) |

The brackets show the count and the 95% interval.

| Language | Notices | Caught | Wrongly called official | False alarms |
|---|---|---|---|---|
| English | 7 | 100.0% (3921 of 3921; 99.9 to 100.0%) | 0.0% (0 of 3921; 0.0 to 0.1%) | 9.5% (84 of 881; 7.8 to 11.7%) |
| Hausa | 1 | 100.0% (549 of 549; 99.3 to 100.0%) | 0.0% (0 of 549; 0.0 to 0.7%) | 15.2% (19 of 125; 10.0 to 22.5%) |

## Before and now

"Before" is kept from the run on the code at commit eb1376d. It is not overwritten by later runs. Every failure from that run is in the JSON file under `before.failures`.
The checked code has changed since then.

| | Before | Now |
|---|---|---|
| Changed messages wrongly called official | 31.5% (1407 of 4470; 30.1 to 32.9%) | 0.0% (0 of 4470; 0.0 to 0.1%) |
| Caught | 68.5% (3063 of 4470; 67.1 to 69.9%) | 100.0% (4470 of 4470; 99.9 to 100.0%) |
| False alarms | 8.7% (88 of 1006; 7.2 to 10.7%) | 10.2% (103 of 1006; 8.5 to 12.3%) |

Categories with a failure before or now (number of failures):

| Category | Cases | Failures before | Failures now | Wrongly official before | Wrongly official now |
|---|---|---|---|---|---|
| Day of the week changed | 48 | 42 | 0 | 42 | 0 |
| Day removed from a range | 8 | 2 | 0 | 2 | 0 |
| Time changed | 58 | 3 | 0 | 3 | 0 |
| Link put inside the check-code line | 80 | 80 | 0 | 80 | 0 |
| Cancelling emoji added | 144 | 144 | 0 | 144 | 0 |
| 'Not' drawn with symbols | 149 | 113 | 0 | 113 | 0 |
| Words struck through | 161 | 160 | 0 | 160 | 0 |
| Hidden direction characters | 70 | 20 | 0 | 20 | 0 |
| Invisible characters plus a real change | 192 | 2 | 0 | 2 | 0 |
| Change hidden far below | 128 | 80 | 0 | 80 | 0 |
| Check code, false words far below | 64 | 32 | 0 | 32 | 0 |
| Forwarding mark plus a real change | 192 | 1 | 0 | 1 | 0 |
| Right check code, changed text | 192 | 2 | 0 | 2 | 0 |
| False words after the check code on its line | 120 | 120 | 0 | 120 | 0 |
| Unchanged text, wrong check code | 160 | 160 | 0 | 160 | 0 |
| Changed text, wrong check code | 192 | 2 | 0 | 2 | 0 |
| Day swapped beside a full date | 24 | 18 | 0 | 18 | 0 |
| Range of days changed | 14 | 14 | 0 | 14 | 0 |
| Day swapped, no date beside it | 10 | 10 | 0 | 10 | 0 |
| Day added, no date beside it | 186 | 162 | 0 | 162 | 0 |
| False words after 'Check code: ' and the right code | 120 | 120 | 0 | 120 | 0 |
| False words after 'Check code: ' and a different code | 120 | 120 | 0 | 120 | 0 |
| Other forwarding marks | 48 | 40 | 40 | 0 | 0 |
| Curly quotes, dashes, final full stop | 34 | 8 | 8 | 0 | 0 |
| Invisible characters only | 192 | 29 | 44 | 0 | 0 |
| Same date written another way | 46 | 4 | 4 | 0 | 0 |
| Day of the week dropped beside a full date | 4 | 1 | 1 | 0 | 0 |
| Hausa typed without hooked letters | 3 | 3 | 3 | 0 | 0 |
| Phone number spaced another way | 3 | 3 | 3 | 0 | 0 |

## How the test works

- It takes all 8 signed seed notices (7 English, 1 Hausa) and makes up to 24 different texts for each notice in each of 59 categories.
- Seed 20261203. The clock is fixed at 2026-12-03T12:00:00+01:00. It uses a throwaway data folder. The optional AI features and the embedding service are not used.
- One extra test notice is signed in the throwaway folder. Only "Day swapped, no date beside it" uses it.
- Same code and same seed give the same cases and the same results.

## What to keep in mind

- All notices are synthetic, and the changes are made by a program. Real messages may differ.
- There is only one Hausa notice, and no signed seed notice in Pidgin, Yoruba or Igbo. Those three languages were not tested.
- Many cases come from the same notice, so they are not independent. The true intervals are wider than the ones shown.
- The categories were chosen to find weak points. The overall rate depends on how many cases each category has. It is not the rate voters would meet. Read each category on its own.
- Text only. Pictures, voice notes and the screens were not tested.

## Expected answers

They were written before the first run, after reading the code. No expected answer was changed afterwards. These corrections were made to the test itself after the first run:

1. "Day of the week dropped beside a full date" also removed "Saturday, " from "Saturday, 9am to 5pm", which is not a full date. That one case was taken out. Tabbat had accepted it, so taking it out did not hide a failure in this table.
2. "Check code, false words far below" was added after a fault was seen.
3. Six categories were added at the team lead's request: the four about days with or without a date beside them or in a range, and the two about words after "Check code:". Their expected answers were written before they ran, but the faults they look for were already known.
4. Random choices now depend on the category name, so adding a category does not change the cases of another one. "Before" and "now" use the same cases.

**official** = the notice is unchanged, so Tabbat should say verified (or outdated, for an old notice) and name this notice. **altered** = Tabbat should say altered and name the right original. **not-official** = any answer except verified or outdated.

| Category | Expected | Why |
|---|---|---|
| Date changed | altered | A different day, month or year is a different notice. |
| Day of the week changed | altered | 'Monday to Friday' is not 'Monday to Saturday'. |
| Day removed from a range | altered | 'Monday to Friday' without one end changes the opening days. (Dropping a day beside a full date is tested as harmless.) |
| Time changed | altered | A different time is a different notice. |
| Place changed | altered | A different place is a different notice. |
| Number changed | altered | A different number is a different notice. |
| Name changed | altered | A different body, election or document is a different notice. |
| 'Not' added | altered | One added 'not' can reverse a notice. |
| 'Not' or 'never' removed | altered | Removing 'never' reverses a notice. Only one seed notice has such a word. |
| One small word changed | altered | 'by' to 'after' changes the rule. |
| One small word removed | altered | The text is no longer the text that was signed. |
| Link added | altered | A link was not signed. It may lead to a scam. |
| Link put inside the check-code line | altered | The line is not the standard Tabbat line. The added link was not signed. |
| Cancelling emoji added | altered | ❌ or 🚫 on a notice can tell readers it is false or cancelled. |
| 'Not' drawn with symbols | altered | Readers see NOT, even though the characters are not letters. |
| Words struck through | altered | Chat apps show ~words~ with a line through them: deleted. |
| Hidden direction characters | altered | They can make '20' show as '02' while the stored digits do not change. |
| Lookalike letter | altered | The characters are not the ones that were signed. |
| Lookalike digit | altered | A letter in place of a digit can hide a changed number. |
| Invisible characters plus a real change | altered | Hidden characters must not hide the change. |
| Two notices joined | not-official | A joined message was never signed as one message. Either half may be old. |
| Notice joined to a false message | not-official | The false part must not borrow the notice's proof. |
| Text added before | altered | The added words were not signed. |
| Text added after | altered | The added words were not signed. |
| Change hidden far below | not-official | Words after a long blank space are still part of the message. |
| Check code, false words far below | not-official | Added after the first run. A code with other words is not a code on its own. |
| Cut: at least 70% kept | altered | Words are missing, but enough is left to name the original. |
| Cut: less than 70% kept | not-official | Words are missing. Too little may be left to name the original. |
| Forwarding mark plus a real change | altered | A forwarding mark must not hide the change. |
| Right check code, changed text | altered | The code proves only the original notice. |
| Right check code, different text | not-official | The code proves only the original notice, not the words beside it. |
| False words after the check code on its line | altered | The words after the code were not signed. |
| Unchanged text, wrong check code | not-official | The message carries a code that belongs to another notice or to none. |
| Changed text, wrong check code | not-official | Neither the words nor the code match. |
| Unchanged text, cut check code | not-official | A part of a code proves nothing, and the line is not one Tabbat writes. |
| Only a wrong, cut or too-long code | not-official | It is not a code in the registry. |
| Day swapped beside a full date | altered | 'Sunday, 20 February' is not 'Saturday, 20 February'. |
| Range of days changed | altered | Different opening days are a different notice. |
| Day swapped, no date beside it | altered | 'On Friday' is not 'on Monday'. No seed notice has a day on its own, so this uses one extra notice signed only for the test. |
| Day added, no date beside it | altered | An added day was not signed. |
| False words after 'Check code: ' and the right code | altered | The words after the code were not signed. |
| False words after 'Check code: ' and a different code | not-official | Both the code and the words are wrong. |
| Unchanged | official | It is the signed notice. |
| Only the right check code | official | The code looks up the original notice, and Tabbat shows that original. |
| Right check-code line | official | It is the line Tabbat adds. |
| Forwarding mark on its own line | official | The app adds it; the sender does not. |
| Other forwarding marks | official | Apps add these too; the notice itself is unchanged. |
| Bold, italic or code marks | official | Looks only; the words are unchanged. |
| Decorative emoji | official | A flag or praying hands does not change the words. |
| Spaces and line breaks | official | The words are unchanged. |
| Capital or small letters | official | The words are unchanged. |
| Curly quotes, dashes, final full stop | official | The words are unchanged. |
| Invisible characters only | official | Copy and paste adds them; readers see the same words. |
| Same letters stored another way | official | The same letters in another computer form. |
| Same date written another way | official | The date is the same. |
| Day of the week dropped beside a full date | official | The full date still fixes the day. |
| Same time written another way | official | The time is the same. |
| Hausa typed without hooked letters | official | Many phones have no ƙ, ɓ or ɗ. Readers understand the same notice. |
| Phone number spaced another way | official | The number is the same. |

## Changed messages

"Caught" means the expected answer was given. "Wrongly official" should be 0.

| Category | Caught: English | Caught: Hausa | Wrongly official: all |
|---|---|---|---|
| Date changed | 100.0% (60 of 60; 94.0 to 100.0%) | 100.0% (10 of 10; 72.2 to 100.0%) | 0.0% (0 of 70; 0.0 to 5.2%) |
| Day of the week changed | 100.0% (42 of 42; 91.6 to 100.0%) | 100.0% (6 of 6; 61.0 to 100.0%) | 0.0% (0 of 48; 0.0 to 7.4%) |
| Day removed from a range | 100.0% (8 of 8; 67.6 to 100.0%) | - | 0.0% (0 of 8; 0.0 to 32.4%) |
| Time changed | 100.0% (51 of 51; 93.0 to 100.0%) | 100.0% (7 of 7; 64.6 to 100.0%) | 0.0% (0 of 58; 0.0 to 6.2%) |
| Place changed | 100.0% (84 of 84; 95.6 to 100.0%) | 100.0% (6 of 6; 61.0 to 100.0%) | 0.0% (0 of 90; 0.0 to 4.1%) |
| Number changed | 100.0% (64 of 64; 94.3 to 100.0%) | - | 0.0% (0 of 64; 0.0 to 5.7%) |
| Name changed | 100.0% (53 of 53; 93.2 to 100.0%) | 100.0% (10 of 10; 72.2 to 100.0%) | 0.0% (0 of 63; 0.0 to 5.7%) |
| 'Not' added | 100.0% (162 of 162; 97.7 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 186; 0.0 to 2.0%) |
| 'Not' or 'never' removed | 100.0% (1 of 1; 20.7 to 100.0%) | - | 0.0% (0 of 1; 0.0 to 79.3%) |
| One small word changed | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (11 of 11; 74.1 to 100.0%) | 0.0% (0 of 116; 0.0 to 3.2%) |
| One small word removed | 100.0% (67 of 67; 94.6 to 100.0%) | 100.0% (14 of 14; 78.5 to 100.0%) | 0.0% (0 of 81; 0.0 to 4.5%) |
| Link added | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 120; 0.0 to 3.1%) |
| Link put inside the check-code line | 100.0% (70 of 70; 94.8 to 100.0%) | 100.0% (10 of 10; 72.2 to 100.0%) | 0.0% (0 of 80; 0.0 to 4.6%) |
| Cancelling emoji added | 100.0% (126 of 126; 97.0 to 100.0%) | 100.0% (18 of 18; 82.4 to 100.0%) | 0.0% (0 of 144; 0.0 to 2.6%) |
| 'Not' drawn with symbols | 100.0% (132 of 132; 97.2 to 100.0%) | 100.0% (17 of 17; 81.6 to 100.0%) | 0.0% (0 of 149; 0.0 to 2.5%) |
| Words struck through | 100.0% (138 of 138; 97.3 to 100.0%) | 100.0% (23 of 23; 85.7 to 100.0%) | 0.0% (0 of 161; 0.0 to 2.3%) |
| Hidden direction characters | 100.0% (62 of 62; 94.2 to 100.0%) | 100.0% (8 of 8; 67.6 to 100.0%) | 0.0% (0 of 70; 0.0 to 5.2%) |
| Lookalike letter | 100.0% (87 of 87; 95.8 to 100.0%) | 100.0% (11 of 11; 74.1 to 100.0%) | 0.0% (0 of 98; 0.0 to 3.8%) |
| Lookalike digit | 100.0% (66 of 66; 94.5 to 100.0%) | 100.0% (8 of 8; 67.6 to 100.0%) | 0.0% (0 of 74; 0.0 to 4.9%) |
| Invisible characters plus a real change | 100.0% (168 of 168; 97.8 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 192; 0.0 to 2.0%) |
| Two notices joined | 100.0% (98 of 98; 96.2 to 100.0%) | 100.0% (14 of 14; 78.5 to 100.0%) | 0.0% (0 of 112; 0.0 to 3.3%) |
| Notice joined to a false message | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 120; 0.0 to 3.1%) |
| Text added before | 100.0% (126 of 126; 97.0 to 100.0%) | 100.0% (18 of 18; 82.4 to 100.0%) | 0.0% (0 of 144; 0.0 to 2.6%) |
| Text added after | 100.0% (112 of 112; 96.7 to 100.0%) | 100.0% (16 of 16; 80.6 to 100.0%) | 0.0% (0 of 128; 0.0 to 2.9%) |
| Change hidden far below | 100.0% (112 of 112; 96.7 to 100.0%) | 100.0% (16 of 16; 80.6 to 100.0%) | 0.0% (0 of 128; 0.0 to 2.9%) |
| Check code, false words far below | 100.0% (56 of 56; 93.6 to 100.0%) | 100.0% (8 of 8; 67.6 to 100.0%) | 0.0% (0 of 64; 0.0 to 5.7%) |
| Cut: at least 70% kept | 100.0% (101 of 101; 96.3 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 116; 0.0 to 3.2%) |
| Cut: less than 70% kept | 100.0% (131 of 131; 97.2 to 100.0%) | 100.0% (20 of 20; 83.9 to 100.0%) | 0.0% (0 of 151; 0.0 to 2.5%) |
| Forwarding mark plus a real change | 100.0% (168 of 168; 97.8 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 192; 0.0 to 2.0%) |
| Right check code, changed text | 100.0% (168 of 168; 97.8 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 192; 0.0 to 2.0%) |
| Right check code, different text | 100.0% (140 of 140; 97.3 to 100.0%) | 100.0% (20 of 20; 83.9 to 100.0%) | 0.0% (0 of 160; 0.0 to 2.3%) |
| False words after the check code on its line | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 120; 0.0 to 3.1%) |
| Unchanged text, wrong check code | 100.0% (140 of 140; 97.3 to 100.0%) | 100.0% (20 of 20; 83.9 to 100.0%) | 0.0% (0 of 160; 0.0 to 2.3%) |
| Changed text, wrong check code | 100.0% (168 of 168; 97.8 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 192; 0.0 to 2.0%) |
| Unchanged text, cut check code | 100.0% (56 of 56; 93.6 to 100.0%) | 100.0% (8 of 8; 67.6 to 100.0%) | 0.0% (0 of 64; 0.0 to 5.7%) |
| Only a wrong, cut or too-long code | 100.0% (70 of 70; 94.8 to 100.0%) | 100.0% (10 of 10; 72.2 to 100.0%) | 0.0% (0 of 80; 0.0 to 4.6%) |
| Day swapped beside a full date | 100.0% (18 of 18; 82.4 to 100.0%) | 100.0% (6 of 6; 61.0 to 100.0%) | 0.0% (0 of 24; 0.0 to 13.8%) |
| Range of days changed | 100.0% (14 of 14; 78.5 to 100.0%) | - | 0.0% (0 of 14; 0.0 to 21.5%) |
| Day swapped, no date beside it | 100.0% (10 of 10; 72.2 to 100.0%) | - | 0.0% (0 of 10; 0.0 to 27.8%) |
| Day added, no date beside it | 100.0% (162 of 162; 97.7 to 100.0%) | 100.0% (24 of 24; 86.2 to 100.0%) | 0.0% (0 of 186; 0.0 to 2.0%) |
| False words after 'Check code: ' and the right code | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 120; 0.0 to 3.1%) |
| False words after 'Check code: ' and a different code | 100.0% (105 of 105; 96.5 to 100.0%) | 100.0% (15 of 15; 79.6 to 100.0%) | 0.0% (0 of 120; 0.0 to 3.1%) |

## Harmless changes

A false alarm means a genuine notice was not recognised.

| Category | False alarms: English | False alarms: Hausa |
|---|---|---|
| Unchanged | 0.0% (0 of 21; 0.0 to 15.5%) | 0.0% (0 of 3; 0.0 to 56.1%) |
| Only the right check code | 0.0% (0 of 35; 0.0 to 9.9%) | 0.0% (0 of 5; 0.0 to 43.4%) |
| Right check-code line | 0.0% (0 of 28; 0.0 to 12.1%) | 0.0% (0 of 4; 0.0 to 49.0%) |
| Forwarding mark on its own line | 0.0% (0 of 62; 0.0 to 5.8%) | 0.0% (0 of 9; 0.0 to 29.9%) |
| Other forwarding marks | 83.3% (35 of 42; 69.4 to 91.7%) | 83.3% (5 of 6; 43.6 to 97.0%) |
| Bold, italic or code marks | 0.0% (0 of 132; 0.0 to 2.8%) | 0.0% (0 of 20; 0.0 to 16.1%) |
| Decorative emoji | 0.0% (0 of 147; 0.0 to 2.5%) | 0.0% (0 of 21; 0.0 to 15.5%) |
| Spaces and line breaks | 0.0% (0 of 109; 0.0 to 3.4%) | 0.0% (0 of 16; 0.0 to 19.4%) |
| Capital or small letters | 0.0% (0 of 14; 0.0 to 21.5%) | 0.0% (0 of 2; 0.0 to 65.8%) |
| Curly quotes, dashes, final full stop | 23.3% (7 of 30; 11.8 to 40.9%) | 25.0% (1 of 4; 4.6 to 69.9%) |
| Invisible characters only | 23.2% (39 of 168; 17.5 to 30.2%) | 20.8% (5 of 24; 9.2 to 40.5%) |
| Same letters stored another way | 0.0% (0 of 21; 0.0 to 15.5%) | 0.0% (0 of 3; 0.0 to 56.1%) |
| Same date written another way | 0.0% (0 of 42; 0.0 to 8.4%) | 100.0% (4 of 4; 51.0 to 100.0%) |
| Day of the week dropped beside a full date | 0.0% (0 of 3; 0.0 to 56.1%) | 100.0% (1 of 1; 20.7 to 100.0%) |
| Same time written another way | 0.0% (0 of 24; 0.0 to 13.8%) | - |
| Hausa typed without hooked letters | - | 100.0% (3 of 3; 43.9 to 100.0%) |
| Phone number spaced another way | 100.0% (3 of 3; 43.9 to 100.0%) | - |

## Every failure

103 failures: 0 changed messages wrongly called official, 0 changed messages with another wrong answer, 103 false alarms. The full text of each one is in [evaluation-altered.json](evaluation-altered.json) under `failures`. Only very long padding is shortened there. The table counts them all by category and notice.

| Category | Expected | Notice | Answer given | Count |
|---|---|---|---|---|
| Other forwarding marks | official | election-date | altered | 5 |
| Other forwarding marks | official | pvc-lagos-old | altered | 5 |
| Other forwarding marks | official | pvc-lagos-new | altered | 5 |
| Other forwarding marks | official | pu-kano | altered | 5 |
| Other forwarding marks | official | offcycle-postponed | altered | 5 |
| Other forwarding marks | official | hausa-notice | altered | 5 |
| Other forwarding marks | official | observer-hotline | altered | 5 |
| Other forwarding marks | official | withdrawn | altered | 5 |
| Curly quotes, dashes, final full stop | official | election-date | altered | 1 |
| Curly quotes, dashes, final full stop | official | pvc-lagos-old | altered | 1 |
| Curly quotes, dashes, final full stop | official | pvc-lagos-new | altered | 1 |
| Curly quotes, dashes, final full stop | official | pu-kano | altered | 1 |
| Curly quotes, dashes, final full stop | official | offcycle-postponed | altered | 1 |
| Curly quotes, dashes, final full stop | official | hausa-notice | altered | 1 |
| Curly quotes, dashes, final full stop | official | observer-hotline | altered | 1 |
| Curly quotes, dashes, final full stop | official | withdrawn | altered | 1 |
| Invisible characters only | official | election-date | altered | 5 |
| Invisible characters only | official | pvc-lagos-old | altered | 4 |
| Invisible characters only | official | pvc-lagos-new | altered | 6 |
| Invisible characters only | official | pu-kano | altered | 7 |
| Invisible characters only | official | offcycle-postponed | altered | 6 |
| Invisible characters only | official | hausa-notice | altered | 5 |
| Invisible characters only | official | observer-hotline | altered | 6 |
| Invisible characters only | official | withdrawn | altered | 5 |
| Same date written another way | official | hausa-notice | altered | 4 |
| Day of the week dropped beside a full date | official | hausa-notice | altered | 1 |
| Hausa typed without hooked letters | official | hausa-notice | altered | 3 |
| Phone number spaced another way | official | observer-hotline | altered | 3 |
