# Model / System Card: Tabbat

This card follows the organisers' template, `docs/05_templates/MODEL_CARD.md` at the repository root. Every section of the template is here, in the same order.

> **Prototype with invented data.** Tabbat is not an INEC service, and INEC has not endorsed it. The demo election date, 20 February 2027, is made up and is not the real date.

**About the numbers.** All evaluations were run on 9 December 2026, on commit `8e1d987`. The load test is the exception: it ran on `cd7f94f` (before) and `a8b2dd6` (after). Since then, the code has changed in what the app shows (the transparency page and Ask Tabbat, first in `a1a1eba`), in a code comment in `matcher.ts`, in the report scripts, and in one safety change to the claim check (`8c104c4`). `git diff 8e1d987 -- tabbat/src/lib` lists every change. That change makes the check stricter. A fact-check's doubt flag now comes from its claim only, and laughing signs (😂 😆 💀) count as doubt, like 🤣. It can only hold back answers, never add one. On the development set (validation) it cost 3 true matches (recall 72.5% to 70.6%) and added no wrong ones. We did not re-run the sealed sets, so their recall on today's code may be a little lower than shown. Each report holds the full tables: [evaluation-final2.md](evaluation-final2.md) for claim matching (the clean sealed test), [evaluation-final.md](evaluation-final.md) for the first sealed set, and [evaluation-report.md](evaluation-report.md) for the other parts. If this card and a report disagree, the report is right.

## Summary

**What it does.** Tabbat checks whether an election message was signed by the body it names. If it was not, Tabbat looks for a fact-check that a person already published. If there is none, it gives no verdict and sends the message to a person.

**Model type.** Tabbat is a system of small checking tools, not one large model. Only part 0 below can say "official", and it does that with signatures and exact text, not with machine learning. Parts 2 and 3 are **secondary helpers** for people. Parts 5 and 6 are optional and off unless set up.

| Part | Type | Output | Role |
|---|---|---|---|
| 0. Signature check | Ed25519 signatures on a hash-chained public list. Ed25519 is a standard digital signature method. A hash chain links each entry to the one before, so a change breaks the chain | Official, outdated, withdrawn, or not signed | **Main check.** The only part that can say "official" |
| 1. Altered-notice check | MinHash (128 values, 32 bands) on 5-letter pieces, then an exact overlap check and a word-by-word comparison | Closest signed notice and the words that differ, at score 0.5 or more | Main check for edited copies |
| 2. Claim matcher | TF-IDF on letters and words, then a strict check of subject, action, place and time. TF-IDF scores words by how rare and frequent they are | A published fact-check, or no answer | **Secondary helper.** Finds few claims |
| 3. Triage | Logistic regression on 7 features, with a rule floor of 0.8 | Reading order and reasons for fact-checkers | **Secondary helper.** A simple keyword list did better on the organisers' claims |
| 4. Language detector | Weighted words and letters | One of five languages, or asks the user | Chooses the reply language |
| 5. Draft writer (optional) | Qwen3-4B through llama.cpp (Docker default), or `claude-opus-5-5`; a fixed template otherwise | A draft that a person must edit and approve | Helper for fact-checkers |
| 6. Dashboard planner | Built-in rules. Claude if connected; Tabbat's own model only with `TABBAT_PLANNER=model`, because it scored below the rules | A chart plan and, with Claude, a short note | Helper for staff |

None of parts 1 to 6 checks a signature. A matched old fact-check is shown without a fresh human check (see [Human oversight](#human-oversight)).

**Version and date.** Version 0.1.0 (`package.json`). Card updated 9 December 2026.

**Authors.** 10x Brains: Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, evaluation and languages). AI tools helped write code, data and documents; see [ai-assistance-disclosure.md](ai-assistance-disclosure.md).

## Intended use

**Primary users.** In this demo: voters who receive election messages, fact-checkers who answer them, and notice issuers who sign their notices. All accounts and notices are invented.

**Intended tasks.**

- Show whether a message matches a notice signed by the body it names.
- Show what changed in an edited copy of a signed notice.
- Point to a fact-check that a person already published.
- Give a ticket and pass the message to a person when there is no answer.
- Help fact-checkers choose what to read first.

**Out-of-scope uses.** Do not use Tabbat to:

- say a message is false without a person deciding;
- declare or predict election results;
- decide who may vote;
- persuade voters, or target them with political messages;
- profile people, campaigners or parties;
- remove or block posts;
- run a real election in its current state;
- detect fake images, sound or video. It reads text only.

## Training and data

Full details: [datasheet.md](datasheet.md). All training and test data listed there is synthetic (invented). The archive is the 8 invented fact-checks. 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission.

| Part | Data | Size | Languages |
|---|---|---|---|
| Triage | `src/lib/triage-data.ts`, trained when the app starts | 60 messages (30 harmful, 30 not) | Mostly English, with some Pidgin and Hausa |
| Claim matcher | Word weights from the fact-check archive and its variants, plus the English claims | 8 invented fact-checks; 26 variants. (35 public fact-checks with 82 variants are prepared but switched off) | English, Pidgin, Hausa; Yorùbá and Igbo for one claim only |
| Altered-notice check | The signed notices in the registry | 8 seed notices | 7 English, 1 Hausa |
| Language detector | Built-in word and letter weights | Not a trained set | Five languages |
| Draft writer and planner | Not trained by us. Their makers describe their own training data. We did not check it | Not known to us | Not known to us |

**Collection method.** Written for the demo by the team, with AI help. No messages were collected from real people or live platforms. The 35 prepared public fact-checks (switched off) were read from the outlets' websites on 8 December 2026 (see the datasheet, section 2a).

**Licences.** Our data is MIT, with the code. The organisers' 300 synthetic claims, used only for testing, are CC BY 4.0 according to their data pack. Neither outlet's terms clearly allow a stored archive, so the public fact-checks are switched off. They load only after an outlet gives written permission, recorded in the code, and the server sets `TABBAT_PUBLIC_FACTCHECKS=on`.

**Known gaps.**

- Yorùbá and Igbo have archive text for only one claim.
- Non-English text was drafted with AI. Native speakers (names withheld) checked the app's wording on 10 December 2026. The test texts were not checked.
- Independent review of the triage labels has not been done. An AI check found no label that looked wrong, but that is not a human review.

## Evaluation

This section gives the main figures and says where the full tables are. Ranges are 95% Wilson ranges.

**Claim matching: second sealed test, run once (the clean result).** Run on 9 December 2026, commit `8e1d987`. 384 scored texts: 192 should match a fact-check and 192 should not (144 of them hard negatives, such as denials, questions and related news). 36 unclear texts were left out. Full tables: [evaluation-final2.md](evaluation-final2.md).

| Slice (language) | n | Precision | Recall | F1 | Notes |
|---|---:|---|---|---|---|
| English | 64 | 100% (5 of 5; 57–100%) | 15.6% (5 of 32; 7–32%) | 27.0% | |
| Nigerian Pidgin | 64 | 100% (11 of 11; 74–100%) | 34.4% (11 of 32; 20–52%) | 51.2% | |
| Hausa | 64 | 100% (5 of 5; 57–100%) | 15.6% (5 of 32; 7–32%) | 27.0% | |
| Yorùbá | 128 | 100% (5 of 5; 57–100%) | 7.8% (5 of 64; 3–17%) | 14.5% | With tone marks 12.5%, without 3.1% (different texts) |
| Igbo | 64 | 100% (4 of 4; 51–100%) | 12.5% (4 of 32; 5–28%) | 22.2% | |
| All | 384 | **100% (30 of 30; 89–100%)** | **15.6% (30 of 192; 11–21%)** | 27.0% | 92.2% of texts got no answer. 0 wrong answers on all 192 texts that should get none |
| Word-overlap baseline | 384 | 48.8% (42 of 86; 39–59%) | 21.9% (42 of 192; 17–28%) | 30.2% | Finds more, but about half its answers are wrong |

By kind of text: word-for-word claims 22 of 48 found, noisy text 8 of 48, **reworded 0 of 48, chat style 0 of 48**. With typos added by a script, recall fell from 15.6% to 2.1%.

**First sealed test.** 288 scored texts (144 should match). Run 2, on the same day and commit: precision 100% (13 of 13; 77–100%), recall 9.0% (13 of 144; 5–15%). By language: English 8.3%, Pidgin 4.2%, Hausa 20.8%, Yorùbá 6.3%, Igbo 8.3%. **Run 2 is not a clean test:** we changed the matcher after run 1's totals were known. Run 1, on 3 December 2026, was clean: recall 7.6% (11 of 144), precision 100%, and no matches at all in Pidgin or Igbo. Full tables: [evaluation-final.md](evaluation-final.md).

**What changed between the runs.** We added hand-written phrasings in each language, tuned on the validation set ([matching-errors.md](matching-errors.md)). On the validation set recall rose from 10 to 116 of 160, but that is not a fair test. The older held-out set stayed at 0 of 160. We also prepared 35 real public fact-checks; they are switched off for licence reasons, and no test set covers them.

Precision means: of the answers given, how many were right. Recall means: of the claims that should be found, how many were found. F1 combines the two.

Precision stayed at 100%, and Pidgin and Igbo are no longer at zero on the sealed sets. But recall is still low in every language, and reworded or chat-style claims are not found at all. **Matching is not good enough for real use.**

**Region, gender and other groups.** Not tested. The data does not record them.

**Test set construction.** An AI agent drafted the first sealed set and its labels on 3 December 2026. Another AI agent wrote the second sealed set; it read only the claims, the English summaries and the first set's README ([datasheet.md](datasheet.md)). Each text was written for one archive claim, or to match none. It includes paraphrases, informal text, mixed languages, text without accents, denials, related claims and unrelated text. Details: [evaluation-final.md](evaluation-final.md) and [datasheet.md](datasheet.md).

**Leakage checks.** Both sealed sets have their file hashes recorded in [datasheet.md](datasheet.md). The second sealed set was run once. The first was run twice; only its first run is clean. None of the second set's 420 texts copies an archive or tuning text exactly. The development set was used for tuning, so its results are not a fair test. The older held-out set is stale: its totals were known before the matcher changed ([evaluation-claims.md](evaluation-claims.md)). The organisers' claims repeat a few sentence patterns, so a random split would be misleading.

**Confidence intervals.** The reports give 95% Wilson ranges. Wilson is a standard way to give a range for a rate from a small sample. With few right answers, the ranges are wide.

**Comparison to baselines.** Matching is compared with word overlap and other simple methods in [evaluation-final2.md](evaluation-final2.md). Word overlap found more claims (21.9% against 15.6%), but only 48.8% of its answers were right; the data does not show a clear difference in recall. Triage is compared with a random queue and a keyword list in [evaluation-report.md](evaluation-report.md), section 4, and [evaluation-claims.md](evaluation-claims.md), Part A.

**Other parts.**

| Part | What was tested | Where | Warning |
|---|---|---|---|
| Altered-notice check | 4,470 scripted edits and 1,006 harmless changes to the seed notices. 0 of 4,470 edits wrongly called official; 103 of 1,006 harmless changes (10.2%) wrongly called altered | [altered-notice-test.md](altered-notice-test.md), [evaluation-report.md](evaluation-report.md) section 2 | The fix was written while seeing these cases. Some punctuation changes are still ignored. Harmless changes are sometimes called altered |
| Text cleaning | 196 cases; 92.3% still matched | [evaluation-report.md](evaluation-report.md), section 1 | Target of 100% not met |
| Triage | Leave-one-out on 60 invented messages; also the organisers' 300 claims (keyword list: 136 reads to find 80% of false claims; Tabbat: 184) | [evaluation-report.md](evaluation-report.md) section 4; [evaluation-claims.md](evaluation-claims.md) Part A | **On the organisers' claims a simple keyword list did better than Tabbat.** Treat triage as a secondary helper |
| Matching on the organisers' claims | 300 claims | [evaluation-claims.md](evaluation-claims.md), Part A | None answered from the archive; all sent to people |
| Language detection | 30 texts | [evaluation-report.md](evaluation-report.md), section 5 | Small set |
| Dashboard planner | 40 development and 12 held-out questions; built-in rules and Qwen3 4B | [evaluation-report.md](evaluation-report.md), section 6 | Qwen3 4B scored below the rules (41.7% vs 58.3% held out), so the rules answer. Claude not measured |
| Draft writer | Not measured | | |

## Error analysis

| Failure mode | Example | Consequence | Who bears it |
|---|---|---|---|
| **False negative:** a reworded rumour is missed | A paraphrase of a known claim gets no answer. On the second sealed test, 0 of 48 reworded and 0 of 48 chat-style claims were found | The voter waits for a person; more work for fact-checkers | Voters and fact-checkers |
| Rumour in a weak language missed | On the second sealed test, Yorùbá recall was 7.8% and Igbo 12.5%. Yorùbá typed without tone marks: 3.1%. (In the first sealed test's clean run, Pidgin and Igbo had none) | Speakers of those languages get fewer quick answers | Yorùbá and Igbo speakers |
| Typo hides a rumour | With scripted typos, recall fell from 15.6% to 2.1% ("Robustness" in evaluation-final2.md) | Fewer quick answers | Voters |
| **False positive:** a genuine notice called altered | A harmless change, such as a different date format, is flagged | The voter may distrust a real notice | Voters and issuers |
| **False positive:** an edited notice called "official" | A full stop after a time, brackets, colons or quote marks changed | The voter may act on a changed notice | Voters |
| Wrong fact-check matched | A denial or a related claim matched to a false claim. None of 192 should-not-match texts matched in the second sealed test (0 of 144 hard negatives), but that does not prove it cannot happen | A true message could look false | Honest speakers and voters |
| Triage ranks a harmful item low | A cash-for-ballot claim scored 0.15 and was not marked "look first" | Harm spreads before a person reads it | Voters |

More examples: [matching-errors.md](matching-errors.md), [evaluation-claims.md](evaluation-claims.md), [altered-notice-test.md](altered-notice-test.md).

**Why reworded claims are missed.** The cause is the strict meaning check, not finding the claim. On the development sets a multilingual model (e5-small) put the right fact-check first for 113 of 160 validation texts and 93 of 160 held-out test texts, but the strict check rejected all 93 test ones. Adding that model to the app changed 0 of 440 answers. Using it without the strict check gave wrong answers (3 of 7 answers on the test set were wrong), so we keep the check. Details: [embedding-experiment.md](embedding-experiment.md).

## Fairness and bias

- **Languages tested:** English, Nigerian Pidgin, Hausa, Yorùbá and Igbo. Results differ widely by language. The number of correct matches is too small to rank languages with confidence.
- **Dialects:** not tested separately. Yorùbá was tested with and without tone marks.
- **Groups:** region, gender, age and disability were not tested.
- **Disparities found:** on the second sealed test, recall ranged from 7.8% (Yorùbá) to 34.4% (Pidgin). Yorùbá without tone marks did worst. In the first sealed test's clean run, Pidgin and Igbo had no correct matches. The archive has much less Yorùbá and Igbo text than English and Pidgin.
- **Mitigations in place:** per-language results are published; translated answers are marked as drafts; when Tabbat is unsure of the language, it asks.
- **Not yet done:** a second native-speaker review of the non-English text (one reviewer per language checked it on 10 December 2026), and testing with voters from different regions and with disabilities. Keyword features in triage favour words the team thought of.

## Uncertainty and abstention

**How confidence is calculated.** The match score is a similarity score. It is **not the chance of being right**. Its calibration, meaning how well the score tracks how often answers are right, is reported in [evaluation-final2.md](evaluation-final2.md), section "Is the score a probability?".

**Threshold.** A fact-check is shown only if the similarity is high enough **and** a strict check agrees on subject, action, place and time. For the altered-notice check, the closest signed notice must score 0.5 or more before differences are shown.

**On low confidence.** Tabbat gives **no verdict**. The voter sees "Not verified, sent to fact-checkers" and gets a ticket. If Tabbat is unsure of the language, it asks the user to choose. Triage scores only set reading order; they never decide anything.

## Human oversight

- **Who reviews:** a signed-in fact-checker edits, approves or dismisses each queued message. A signed-in issuer signs or withdraws notices.
- **Override:** the fact-checker can rewrite the AI draft, change the rating, or dismiss the item. An issuer can withdraw a notice, and the answer changes to "withdrawn".
- **Audit log:** staff actions are logged with the demo account ID. Signed notices are on the public hash-chained list.
- **Limits:** one approval is enough to publish. A matched old fact-check is shown without a fresh review: the person approved the original verdict, not the match. Each staff member signs in with their own account; approvals are logged with their name. See [architecture.md](architecture.md), section 5.

## Ethical and legal considerations

- **Nonpartisan design:** Tabbat follows claims, not people or parties. Monitoring refuses partisan topics with a word list, which can miss names. See [monitoring.md](monitoring.md).
- **Data protection (NDPA 2023):** a Nigeria Data Protection Act 2023 assessment has **not** been done. It is needed before any real messages are used. Current privacy steps are in [safety-and-limitations.md](safety-and-limitations.md), section 3.
- **Electoral-law constraints:** no legal review has been done. Tabbat does not contact INEC, IReV or any live electoral system. Only real issuers can sign real notices, and none does today.
- **Misuse risks:** a stolen key could sign false notices; a wrong fact-check match could make a true message look false; a tired reviewer could accept a poor draft. Draft evidence can be unrelated; the template starts as "missing context" to slow this down.
- **Outside AI:** if switched on, the draft writer receives the claim text and signed notices, and the dashboard planner receives a question and calculated totals.

Full risk register: [safety-and-limitations.md](safety-and-limitations.md), section 2.

**Before any real-world testing**, the conditions in [safety-and-limitations.md](safety-and-limitations.md), section 5, must be met. They include an agreement with INEC or another electoral body to sign notices, native-speaker review, a security audit, ethics approval, an NDPA 2023 assessment and consent from pilot users.

## Maintenance

- **Monitoring:** none in place for model quality. The app has a monitoring page for rumours, not for its own accuracy.
- **Retraining plan:** none on a schedule. Triage retrains from `src/lib/triage-data.ts` each time the app starts. After any change to the matcher, the archive or the text rules, run `npm run eval` and `npm test`. Test a new claim only on data the matcher has not seen.
- **Maintainers:** the 10x Brains team, Jhmeel Mikail and Oluwatobi Olatunji. No one is funded to maintain Tabbat after the hackathon.
- **Contact for issues:** open an issue on the project's public GitHub repository.
