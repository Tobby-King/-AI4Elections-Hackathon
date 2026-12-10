# Final sealed test set

This set checks whether a voter message is matched to the right fact-check, or to none.

**The text and labels are AI-drafted. No native speaker has reviewed them.** All messages are synthetic. None came from real voters. The languages may contain mistakes, so treat scores as a guide, not proof.

## What is in it
- 300 messages: 288 in the main count and 12 unclear cases.
- Six groups of 50, with 48 of each in the main count: English, Pidgin, Hausa, Yoruba with accents, Yoruba without accents, and Igbo.
- Main count: 144 messages have a correct fact-check and 144 have none.
- Each of the 8 fact-checks has 18 messages in the main count, 3 in each group.
- Messages with no match are denials, questions, similar but different claims, genuine-style notices, election news and daily chat.

All counts are in `final.meta.json`, written by the program that built the set.

## How labels were chosen
- A match needs the same subject, action, place and time as the fact-check. All required parts must be there. For example, the bus claim needs a ride, a BVN and a PVC number.
- A denial or a question has no match, even when it names the rumour.
- Debatable cases have `"ambiguous": true`. Their label is only a best guess. **Leave them out of the main count.**

## Fields
- `id`, `lang`, `text`
- `expect`: the fact-check id, or `null` for none
- `kind`: one of the 7 categories also used in `validation.jsonl`
- `detail`: the finer type
- `accents`: for Yoruba only, `true` or `false`. Report these two groups separately.
- `ambiguous`: only present when true

## Rules for use
The writer read only the fact-checks, plus the field names and category counts of `validation.jsonl`. The writer did not read the matching code, other sets' messages or test results, and did not run the matcher on this set.

This makes the set blind to the method, but it was still written from the same fact-checks the app uses.

Run it once, at the end. Do not change the matcher because of its results. Report misses and wrong matches by group. The file's SHA-256 is in `final.meta.json`. If the file's hash differs, the file has changed.
