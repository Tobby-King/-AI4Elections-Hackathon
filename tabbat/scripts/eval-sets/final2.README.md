# Second sealed test set (final2)

This set checks whether a voter message is matched to the right fact-check, or to none. It is a new, harder set, for use after the matcher was changed following its first sealed test.

**The text and labels are AI-drafted. No native speaker has reviewed them.** All messages are synthetic. None came from real voters. The languages may contain mistakes, so treat scores as a guide, not proof.

## What is in it
- 420 messages: 384 in the main count and 36 unclear cases.
- Six groups of 70 (64 main, 6 unclear): English, Pidgin, Hausa, Yoruba with accents, Yoruba without accents, and Igbo. The two Yoruba groups were written separately. One is not a copy of the other with accents removed.
- Main count: 192 messages have a correct fact-check and 192 have none.
- Each of the 8 fact-checks has 24 matching messages in the main count, 4 in each group.
- Of the 192 with no match, 144 are hard ones. Each fact-check has 18 of these, 3 in each group. The other 48 are true notices, election news and daily chat.

All counts are in `final2.meta.json`, written by the program that built the set.

## How labels were chosen
- A match needs the same subject, action, place and time as the fact-check. All required parts must be there. For example, the bus claim needs a ride, a BVN and a PVC number.
- The text-message claim is met by SMS or an online voting app. The machine claim needs both parts: BVAS not used, and results already decided. The party card claim is met when a card is required to vote.
- A denial, doubt, question, joke or quote has no match, even when it names the rumour.
- Debatable cases have `"ambiguous": true`. Their label is only a best guess. **Leave them out of the main count.**

## Fields
- `id`, `lang`, `text`
- `expect`: the fact-check id, or `null` for none
- `kind`: `direct`, `reworded`, `chat`, `noisy`, `hard-negative`, `notice-or-news` or `daily-chat`
- `detail`: the finer type, such as `typo` or `polarity-flip`
- `accents`: for Yoruba only, `true` or `false`. Report these two groups separately.
- `ambiguous`: only present when true

The field names match the first set. The `kind` names were chosen for this set, because the first set's README does not list its own. Do not compare scores by `kind` across sets.

## Rules for use
The writer read only the fact-checks' claims and English summaries and the first set's README. The writer did not read the matching code, other sets' messages or test results, and did not run the matcher on this set.

This makes the set blind to the method, but it was still written from the same fact-checks the app uses.

Run it once, at the end. Do not change the matcher because of its results. Report misses and wrong matches by group.

SHA-256 of `final2.jsonl`: `84ef8708d841230dd6d1cbc1caa1dee67c197c7f0eac771c2c9e90a826e528cd` (also in `final2.meta.json`). If the file's hash differs, the file has changed.
