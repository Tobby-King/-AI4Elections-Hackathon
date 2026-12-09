# Model and system card: Tabbat

## Summary

Tabbat has small checking tools and optional AI writing help. Version 0.1.0; card date 3 December 2026. Team: 10x Brains (Jhmeel Mikail and Oluwatobi Olatunji).

| Part | Type | Output |
|---|---|---|
| 1. Altered-notice check | MinHash (128 values, 32 bands) on 5-letter pieces; exact overlap check; word differences | Closest signed notice and changes, at score 0.5 or more |
| 2. Claim matcher | TF-IDF on letters and words, then a strict check of subject, action, place and time | Published fact-check, or no answer |
| 3. Triage | Logistic regression on 7 features; rule floor of 0.8 | Reading order and reasons |
| 4. Language detector | Weighted words and letters | One of five languages, or asks |
| 5. Draft writer, optional | Qwen3-4B through llama.cpp (Compose default), or `claude-opus-5-5`; template otherwise | Draft for a person |
| 6. Dashboard planner, optional AI | Same choices; built-in rules otherwise | Chart plan and, with Claude, a short note |

None of these checks a signature. Exact signed text does that. An old human verdict can be matched automatically.

## Intended use

Voters, fact-checkers and notice issuers in a demo with invented data.

**Not for:** saying a message is false without a person, declaring results, deciding who may vote, political persuasion, profiling people, removing posts, real elections or spotting fake images, sound or video.

## Training and data

See [datasheet.md](datasheet.md). All listed test and training data is synthetic. The one exception is the archive's 35 public fact-checks: real articles by CDD and DUBAWA, stored as our own short summary with a link.

- The triage model trains when the app starts on 60 messages.
- The matcher learns word weights from the archive: 8 synthetic + 35 public fact-checks, their 43 English claims and 108 variants (26 invented, 82 written by us for the public ones).
- The altered-notice check uses the signed notices in the registry.
- Tabbat did not train the language models or read-aloud voices. Their own training data is described by their makers and was not checked here.
- Independent review of triage labels has not been confirmed.

## Evaluation

Final sealed matching test, run once: 288 scored texts, 144 known claims. 11 right, 0 wrong. 0 of 36 denials matched.

| Slice | n | Precision (95% range) | Recall (95% range) | F1 | Note |
|---|---:|---:|---:|---:|---|
| English | 48 | 100% (44–100%) | 12.5% (4–31%) | 22.2% | Few answers |
| Pidgin | 48 | none | 0% (0–14%) | none | No answers |
| Hausa | 48 | 100% (21–100%) | 4.2% (1–20%) | 8.0% | One answer |
| Yorùbá | 96 | 100% (65–100%) | 14.6% (7–27%) | 25.5% | Few answers |
| Igbo | 48 | none | 0% (0–14%) | none | No answers |
| **All** | 288 | **100% (74–100%)** | **7.6% (4–13%)** | 14.2% | 96.2% no answer |
| Word-overlap baseline | 288 | 41.9% | 12.5% | 19.3% | Finds more, more wrong |

Source: [evaluation-final.md](evaluation-final.md). The older test now finds 0 of 160, but is stale: its totals were known before the matcher changed ([evaluation-claims.md](evaluation-claims.md)). The 116-case development set gives 55.6% recall and 100% precision, but it was used for tuning ([evaluation-report.md](evaluation-report.md)).

| Other part | Result | Warning |
|---|---|---|
| Edited notices | 1,407 wrongly official before; 0 of 4,470 now | Fix written while seeing these cases; punctuation gaps remain |
| Harmless notice changes | 88 wrongly rejected before; 103 of 1,006 now | More false alarms |
| Text cleaning | 93.9% of 196 | Target was 100% |
| Triage | Top 20% all harmful (random 50%); 27 read instead of 48 | Trained and tested by leave-one-out on 60 invented messages |
| Triage on organisers' claims | 184 read to find 80% of false claims; keyword list 136 | **The keyword list wins**; 9 sentence patterns |
| Organisers' claims, matching | 0 of 300 answered | 300 sent to people |
| Language detection | 30 of 30 | Small set |
| Dashboard built-in planner | 58.3% of 12 held-out questions | AI planner not measured |
| Draft writer | Not measured | |

**Leakage checks.** The final test was sealed and run once, and its file hash is recorded. The organisers' data repeats patterns, so a random split would be misleading.

## Error analysis

| Failure | Example | Who bears it |
|---|---|---|
| Reworded rumour missed | 1 of 40 reworded claims found in the final test | Voters wait; fact-checkers do more work |
| Pidgin or Igbo rumour missed | None found in the final test | Speakers of those languages |
| Typo hides a rumour | Recall fell from 7.6% to 2.1% | Voters |
| Genuine notice called altered | 103 of 1,006 harmless changes | Voters and issuers |
| Edit called "official" | A full stop after a time, brackets, colons or quote marks changed | Voters |
| Harmless item ranked high, or harmful item low | Cash-for-ballot claim scored 0.15 and was not marked "look first" | Fact-checkers and voters |

More failures: [matching-errors.md](matching-errors.md), [evaluation-claims.md](evaluation-claims.md). Wrong "official" details: [safety-and-limitations.md](safety-and-limitations.md).

## Fairness and bias

Five languages were tested. Results differ widely, and the number of matches is too small to rank languages with confidence. Non-English test wording has not been reviewed by native speakers. Region, gender, age and disability groups were not tested. Keyword features favour words the team thought of.

## Uncertainty and abstention

The match score is similarity, **not the chance of being right**. On the final test its raw calibration error was 0.100 and its Brier score 0.192 (0.205 for a constant guess).

If the strict check fails, the matcher gives no answer and sends the item to people. Triage scores only set reading order.

## Human oversight

A signed-in fact-checker edits, approves or dismisses. Their demo account ID is logged. One approval is enough. Matched old verdicts are shown without a fresh review.

## Ethical and legal considerations

- Nonpartisan word rules and voting-process topics limit misuse; they can miss names.
- Data-protection work under the Nigeria Data Protection Act 2023 and election-law review have not been done.
- Draft evidence can be wrong or unrelated. The template starts as "missing context", but a tired reviewer could still accept it too fast.
- Optional AI receives claim text and signed notices when drafting. Dashboard questions receive a question and calculated totals.

Risks and steps: [safety-and-limitations.md](safety-and-limitations.md).

## Maintenance

No monitoring, retraining schedule or named maintainer is set. Re-run `npm run eval` after a model or archive change, and use unseen data for a new claim. Report issues in the repository.
