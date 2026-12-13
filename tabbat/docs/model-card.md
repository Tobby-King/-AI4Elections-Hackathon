# Model / System Card: Tabbat

This card follows the organisers' template, `docs/05_templates/MODEL_CARD.md` at the repository root. Every section of the template is here, in the same order.

> **Prototype with invented data.** Tabbat is not an INEC service, and INEC has not endorsed it. The demo election date, 20 February 2027, is made up and is not the real date.

**About the numbers.** Claim matching was re-measured on 11 and 12 December 2026, and each figure names its commit. The figures come from these sources:

- **What the voter sees** is measured on the fourth sealed set (`final4`), scored once on `ef81fe2`, the shipped setting: [evaluation-final4.md](evaluation-final4.md).
- **Matching accuracy** is measured on the third sealed set (`final3`), scored once on `29fb335`, before the review rule: [evaluation-final3.md](evaluation-final3.md).
- **Re-runs of the older sealed sets** are not clean tests: [evaluation-rerun-2026-12-11.md](evaluation-rerun-2026-12-11.md). The clean reports of those sets are unchanged.
- **Other evaluations** were re-run on the final code ([evaluation-report.md](evaluation-report.md) sections 1 to 5, [evaluation-claims.md](evaluation-claims.md)). The dashboard planner and the load test keep their earlier runs.
- **"Previous run"** means 9 December 2026, commit `8e1d987`.

The 45 new fact-checks, the development sets and `final3`/`final4` were all drafted by AI in the same two days, so the matching figures are upper bounds for that kind of text. If this card and a report disagree, the report is right.

## Summary

**What it does.** Tabbat checks whether an election message was signed by the body it names. If it was not, Tabbat looks for a fact-check that a person already published. If there is none, it gives no verdict and sends the message to a person.

**Model type.** Tabbat is a system of small checking tools, not one large model. Only part 0 below can say "official", and it does that with signatures and exact text, not with machine learning. Parts 2 and 3 are **secondary helpers** for people. Parts 5 and 6 are optional and off unless set up.

| Part | Type | Output | Role |
|---|---|---|---|
| 0. Signature check | Ed25519 signatures on a hash-chained public list. Ed25519 is a standard digital signature method. A hash chain links each entry to the one before, so a change breaks the chain | Official, outdated, withdrawn, or not signed | **Main check.** The only part that can say "official" |
| 1. Altered-notice check | MinHash (128 values, 32 bands) on 5-letter pieces, then an exact overlap check and a word-by-word comparison | Closest signed notice and the words that differ, at score 0.5 or more | Main check for edited copies |
| 2. Claim matcher | TF-IDF on letters and words to find candidates, then a strict check of subject, action, place and time, or (for the 45 newer fact-checks) a word-slot check per claim in five languages. TF-IDF scores words by how rare and frequent they are | A published fact-check, or no answer | **Secondary helper.** Misses about a third of claims on the newest sealed test |
| 3. Triage | Two stages: multilingual cue lists, then logistic regression on 15 named features (no rule floor since 12 Dec) | Reading order and reasons for fact-checkers | On a sealed 5-language set it beats a 7-word English keyword list (188 against 331 reads to find 80% of harmful messages), but that list is about as good as random there (334), so it is a low bar; on the organisers' claims it ties it (137 each) |
| 4. Language detector | Weighted words and letters | One of five languages, or asks the user | Chooses the reply language |
| 5. Draft writer (optional) | Qwen3-4B through llama.cpp (Docker default), or `claude-opus-5-5`; a fixed template otherwise | A draft that a person must edit and approve | Helper for fact-checkers |
| 6. Dashboard planner | Built-in rules. Claude if connected; Tabbat's own model only with `TABBAT_PLANNER=model`, because it scored below the rules | A chart plan and, with Claude, a short note | Helper for staff |

None of parts 1 to 6 checks a signature. A matched old fact-check is shown without a fresh human check (see [Human oversight](#human-oversight)).

**Version and date.** Version 0.1.0 (`package.json`). Card updated 11 December 2026.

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

Full details: [datasheet.md](datasheet.md). All training and test data listed there is synthetic (invented). The archive is 53 invented fact-checks: the first 8, and 45 added on 11 December 2026 (`src/lib/factchecks-synthetic.ts`), labelled "Demo Fact Desk, AI-drafted (synthetic)". 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission.

| Part | Data | Size | Languages |
|---|---|---|---|
| Triage | `scripts/eval-sets/triage-dev.jsonl`, weights fitted by `scripts/tune-triage.mts` and frozen in `src/lib/triage.ts` | 266 messages (76 harmful), ambiguous left out | English, Pidgin, Hausa, Yorùbá, Igbo; AI-drafted, not reviewed by native speakers |
| Claim matcher | Word weights from the fact-check archive and its variants, plus the English claims | 53 invented fact-checks; 296 variants (26 for the first 8, 6 for each of the 45 new ones). (35 public fact-checks with 82 variants are prepared but switched off) | All five languages for the 45 new fact-checks; for the first 8, English, Pidgin, Hausa, and Yorùbá and Igbo for one claim only |
| Altered-notice check | The signed notices in the registry | 8 seed notices | 7 English, 1 Hausa |
| Language detector | Built-in word and letter weights | Not a trained set | Five languages |
| Draft writer and planner | Not trained by us. Their makers describe their own training data. We did not check it | Not known to us | Not known to us |

**Collection method.** Written for the demo by the team, with AI help. No messages were collected from real people or live platforms. The 35 prepared public fact-checks (switched off) were read from the outlets' websites on 8 December 2026 (see the datasheet, section 2a).

**Licences.** Our data is MIT, with the code. The organisers' 300 synthetic claims, used only for testing, are CC BY 4.0 according to their data pack. Neither outlet's terms clearly allow a stored archive, so the public fact-checks are switched off. They load only after an outlet gives written permission, recorded in the code, and the server sets `TABBAT_PUBLIC_FACTCHECKS=on`.

**Known gaps.**

- The 45 new fact-checks and their Pidgin, Hausa, Yorùbá and Igbo text were drafted by AI and have not been reviewed by an editor or a native speaker ([language-review.md](language-review.md)). Two team members can now approve each one in English ([kits/editor-review.md](kits/editor-review.md); two different people, enforced in code). That is not a native-speaker review: an approved entry's other-language summary still shows "Draft translation, not yet reviewed" to voters.
- Among the first 8 fact-checks, Yorùbá and Igbo have archive text for only one claim.
- Non-English text was drafted with AI. Native speakers (names withheld) checked the app's wording and the first 8 fact-checks on 10 December 2026. The test texts and the translations of the 45 AI-drafted fact-checks were not checked; the app marks those translations "Draft translation, not yet reviewed".
- Independent review of the triage labels has not been done. An AI check found no label that looked wrong, but that is not a human review.

## Evaluation

This section gives the main figures and says where the full tables are. Ranges are 95% Wilson ranges.

**Review rule (since `ef81fe2`).** The 45 AI-drafted fact-checks have not been reviewed by any person. The app matches them, but never shows them to the voter as a verdict. The voter gets "Not verified, sent to fact-checkers" and a ticket. A test checks this for every variant of every draft (`tests/unreviewed-drafts.test.ts`).

**What the voter sees: fourth sealed test, run once (shipped setting).** Run on 12 December 2026, commit `ef81fe2`. The set has 320 texts in five languages: 190 should match and 130 (40.6%) should not. The 130 include 50 near misses (right topic, but the wrong date, place, number or body), 15 denials and 15 polarity flips. The set was sealed (`13623fa`) before the precision changes. **The voter was shown 6 verdicts, and all 6 were right: precision 100% (Wilson 95% range 61–100%). No wrong verdict on any of the 320 texts.** Recall was 3.2% (6 of 190, range 1–7%), and 98.1% of texts got no verdict. Six answers cannot show 99% precision. With about 150 answers, a 99% point estimate (1 wrong) has a lower bound of about 96%. The matcher's accuracy on the 45 drafts in this set was not measured. Full tables: [evaluation-final4.md](evaluation-final4.md).

**High-precision setting, chosen on development data only.** Since `ef81fe2`, the matcher uses new general rules:
- doubt, denial and scam-warning phrases in five languages ("e no enter my head", "INEC never said", "ndị wayo");
- contracted negations ("cannot", "don't");
- a "Fact:" opener read as a correction.

The coverage bar stays at 0.50. On dev4, dev3, validation and `test.jsonl` (931 texts), both 0.45 and 0.50 give 0 wrong answers, out of 310 right at 0.50, with 50.3% recall. Before these rules there were 3 wrong answers on the same sets.

**Claim matching: third sealed test, run once (the clean result).** Run on 11 December 2026, commit `29fb335`. 240 texts in five languages (48 each): 150 should match one of the 53 fact-checks and 90 should not (50 hard negatives such as denials, questions and polarity flips). The set was sealed (hash recorded) before any matcher change. Its texts and the tuning set (`dev3`) were written by AI agents, so this is a test on AI-written text, not on real messages. Full tables: [evaluation-final3.md](evaluation-final3.md).

| Slice (language) | n | Precision | Recall | F1 | No answer |
|---|---:|---|---|---|---:|
| English | 48 | 100% (22 of 22; 85–100%) | 73.3% (22 of 30; 56–86%) | 84.6% | 54.2% |
| Nigerian Pidgin | 48 | 100% (26 of 26; 87–100%) | 86.7% (26 of 30; 70–95%) | 92.9% | 45.8% |
| Hausa | 48 | 100% (19 of 19; 83–100%) | 63.3% (19 of 30; 46–78%) | 77.6% | 60.4% |
| Yorùbá | 48 | 94.1% (16 of 17; 73–99%) | 53.3% (16 of 30; 36–70%) | 68.1% | 64.6% |
| Igbo | 48 | 95.0% (19 of 20; 76–99%) | 63.3% (19 of 30; 46–78%) | 76.0% | 58.3% |
| All | 240 | **98.1% (102 of 104; 93–99%)** | **68.0% (102 of 150; 60–75%)** | 80.3% | 56.7% |
| All, previous run (commit `8e1d987`, second sealed set, 384 texts) | 384 | 100% (30 of 30; 89–100%) | 15.6% (30 of 192; 11–21%) | 27.0% | 92.2% |
| Word-overlap baseline | 240 | 84.3% (70 of 83; 75–91%) | 46.7% (70 of 150; 39–55%) | 60.1% | 65.4% |

The previous run is on a different set, so the two rows are not a like-for-like comparison. The 2 wrong answers were both polarity flips (a claim turned the other way, matched to the fact-check about the original claim). 0 of 25 written denials and 0 of 40 texts that match nothing in the archive got an answer.

By kind of text: word-for-word claims 9 of 20 found, **reworded 24 of 40, chat style 33 of 45**, noisy text 36 of 45. The 45 new fact-checks were found 94 times out of 122; the first 8 only 8 of 28, because the new slot check is switched off for them (it broke trick tests written for them). With typos added by a script, recall fell from 68.0% to 39.3%.

**Older sealed sets, re-run (not clean).** On `29fb335`, the second sealed set gave precision 96.8% (30 of 31) and recall 15.6%. The first gave 81.3% (13 of 16) and 9.0%. These re-runs came before the fixes they led to, and they were not re-scored after them. See [evaluation-rerun-2026-12-11.md](evaluation-rerun-2026-12-11.md). The clean reports ([evaluation-final2.md](evaluation-final2.md), [evaluation-final.md](evaluation-final.md)) are unchanged.

**First sealed test, clean run.** Run 1, on 3 December 2026, was clean: recall 7.6% (11 of 144), precision 100%, and no matches at all in Pidgin or Igbo. Run 2 (`8e1d987`) gave recall 9.0% with 100% precision.

**What changed between the runs.** Between run 1 and the 9 December runs we added hand-written phrasings in each language, tuned on the validation set ([matching-errors.md](matching-errors.md)). On 11 December we added 45 AI-drafted fact-checks with text in all five languages, and a per-claim word-slot check that accepts reworded and chat-style messages when most of their words are the claim's own words and none signals denial, doubt, a question, a past event or another subject. Its coverage bar (0.5) was chosen on the `dev3` and validation sets only: every bar from 0.35 to 0.50 gave 0 wrong answers there, and the strictest was taken. On `dev3` it gave precision 100% and recall 68.1%. The older test set (`test.jsonl`) is still at 0 of 160 found. Its 2 wrong answers on denials were read and used to write the denial rules, so it is now development data (0 wrong since `ef81fe2`). We also prepared 35 real public fact-checks; they are switched off for licence reasons, and no test set covers them.

Precision means: of the answers given, how many were right. Recall means: of the claims that should be found, how many were found. F1 combines the two.

Recall on the newest sealed set rose to 68%, and reworded and chat-style claims are now often found, but only for the 45 new fact-checks, only on AI-written test text, and with 2 wrong answers out of 104. Yorùbá is the weakest language (53.3%). The older sets barely moved, and the first sealed set now has 3 wrong answers. **Matching is still not good enough for real use without a person checking.**

**Region, gender and other groups.** Not tested. The data does not record them.

**Test set construction.** An AI agent drafted the first sealed set and its labels on 3 December 2026. Another AI agent wrote the second sealed set; the third was written by another AI agent on 11 December 2026 from the claims, ratings and English summaries only, and its tuning set (`dev3`) by a separate agent, so the two share a style; it read only the claims, the English summaries and the first set's README ([datasheet.md](datasheet.md)). Each text was written for one archive claim, or to match none. It includes paraphrases, informal text, mixed languages, text without accents, denials, related claims and unrelated text. Details: [evaluation-final.md](evaluation-final.md) and [datasheet.md](datasheet.md).

**Leakage checks.** All three sealed sets have their file hashes recorded ([datasheet.md](datasheet.md); the third in [evaluation-final3.md](evaluation-final3.md), in the first commit of the change). The third sealed set was run once; before sealing, 2 of its lines identical to second-set lines were reworded by hand, and 3 archive variants identical to its lines were reworded in the archive. The second sealed set was run once before 11 December and once on the new code. The first was run twice; only its first run is clean. None of the second set's 420 texts copies an archive or tuning text exactly. The development set was used for tuning, so its results are not a fair test. The older held-out set is stale: its totals were known before the matcher changed ([evaluation-claims.md](evaluation-claims.md)). The organisers' claims repeat a few sentence patterns, so a random split would be misleading.

**Confidence intervals.** The reports give 95% Wilson ranges. Wilson is a standard way to give a range for a rate from a small sample. With few right answers, the ranges are wide.

**Comparison to baselines.** Matching is compared with word overlap and other simple methods in each sealed-set report. On the third sealed set Tabbat beat word overlap on recall (68.0% against 46.7%) and precision (98.1% against 84.3%); see [evaluation-final3.md](evaluation-final3.md). Previous run (second sealed set): word overlap found more claims (21.9% against 15.6%), but only 48.8% of its answers were right. Triage is compared with a random queue and a keyword list in [evaluation-report.md](evaluation-report.md), section 4, and [evaluation-claims.md](evaluation-claims.md), Part A.

**Other parts.**

| Part | What was tested | Where | Warning |
|---|---|---|---|
| Altered-notice check | Sealed test, run once: 717 tampered and 1,103 harmless copies of 17 notices in 5 languages. 0 of 717 called official; 14 of 1,103 harmless copies (1.3%) wrongly called altered (42.0% before). First set (4,470 edits, 1,006 harmless; no longer held out): 0 called official, 1 false alarm (103 before) | [altered-notice-sealed.md](altered-notice-sealed.md), [altered-notice-test.md](altered-notice-test.md) | Synthetic; 9 of the 17 notices written by AI and not checked by native speakers. Leaving out every tone mark is accepted, so a change made only by tone marks in such a copy is not caught |
| Text cleaning | 196 cases; 93.9% still matched (92.3% before) | [altered-notice-sealed.md](altered-notice-sealed.md) | 7 cases cut a day from "Monday to Friday", so 100% is the wrong target; 184 of the other 189 matched |
| Triage | Sealed triage set, 420 messages in 5 languages, scored once: 188 reads to find 80% of harmful messages (95% interval 117 to 242); 7-word English keyword list 331; random 334 (so the keyword list is a low bar here). Organisers' 300 claims (not held out): 137 reads, keyword list 137 | [evaluation-triage.md](evaluation-triage.md) | Synthetic, AI-drafted; the cue lists were written while reading the development set |
| Matching on the organisers' claims | 300 claims | [evaluation-claims.md](evaluation-claims.md), Parts A and C | Previous run: 0 matched. Now 159 matched, each to the fact-check written for its pattern. **This is coverage, not skill:** 5 fact-checks were written after reading this data. None is shown as a verdict yet, because those fact-checks are unreviewed. 132 of the 300 are labelled true or unverifiable, so no answer is right for them |
| Language detection | 30 texts | [evaluation-report.md](evaluation-report.md), section 5 | Small set |
| Dashboard planner | 40 development and 12 held-out questions; built-in rules and Qwen3 4B | [evaluation-report.md](evaluation-report.md), section 6 | Qwen3 4B scored below the rules (41.7% vs 58.3% held out), so the rules answer. Claude not measured |
| Draft writer | Not measured | | |

## Error analysis

| Failure mode | Example | Consequence | Who bears it |
|---|---|---|---|
| **False negative:** a reworded rumour is missed | A paraphrase of a known claim gets no answer. On the third sealed test, 16 of 40 reworded and 12 of 45 chat-style claims were missed; for the first 8 fact-checks, 20 of 28 were missed (previous run, second sealed test: 0 of 48 reworded and 0 of 48 chat-style found) | The voter waits for a person; more work for fact-checkers | Voters and fact-checkers |
| Rumour in a weak language missed | On the third sealed test, Yorùbá recall was 53.3% and Hausa and Igbo 63.3%, against 86.7% for Pidgin. (Previous run: Yorùbá 7.8%, Igbo 12.5%) | Speakers of those languages get fewer quick answers | Yorùbá and Igbo speakers |
| Typo hides a rumour | With scripted typos, recall fell from 68.0% to 39.3% ("Robustness" in evaluation-final3.md; previous run 15.6% to 2.1%) | Fewer quick answers | Voters |
| **False positive:** a genuine notice called altered | A harmless change, such as a different date format, is flagged | The voter may distrust a real notice | Voters and issuers |
| **False positive:** an edited notice called "official" | A full stop added after a time, or a colon added after a word (brackets and quote marks are caught since 12 Dec) | The voter may act on a changed notice | Voters |
| Wrong fact-check matched | A claim turned the other way matched to the fact-check about the original claim: 2 of 90 should-not-match texts in the third sealed test (both polarity flips), 1 in the second and 3 in the first on the new code. The older held-out set has 2 denials matched | A true message could look false | Honest speakers and voters |
| Triage ranks a harmful item low | A cash-for-ballot claim scored 0.15 and was not marked "look first" | Harm spreads before a person reads it | Voters |

More examples: [matching-errors.md](matching-errors.md), [evaluation-claims.md](evaluation-claims.md), [altered-notice-test.md](altered-notice-test.md).

**Why reworded claims were missed, and what changed.** The cause was the strict meaning check, not finding the claim: a multilingual model (e5-small) found the right fact-check but the strict check rejected it, and using the model without the check gave wrong answers ([embedding-experiment.md](embedding-experiment.md)). So we did not add embeddings (they would also need a large download). Instead each of the 45 new fact-checks has a word-slot check: lists of its own words in five languages, with blocks for denial, doubt, questions, past events and other subjects. It is switched off for the first 8 fact-checks, whose trick tests it failed, so those are still mostly missed.

## Fairness and bias

- **Languages tested:** English, Nigerian Pidgin, Hausa, Yorùbá and Igbo. Results differ widely by language. The number of correct matches is too small to rank languages with confidence.
- **Dialects:** not tested separately. Yorùbá was tested with and without tone marks.
- **Groups:** region, gender, age and disability were not tested.
- **Disparities found:** on the third sealed test, recall ranged from 53.3% (Yorùbá) to 86.7% (Pidgin), and both wrong answers were in Yorùbá and Igbo. Previous run (second sealed test): 7.8% (Yorùbá) to 34.4% (Pidgin). The Yorùbá and Igbo text in the archive is AI-drafted and unreviewed, so these languages may do worse on real messages.
- **Mitigations in place:** per-language results are published; translated answers are marked as drafts; when Tabbat is unsure of the language, it asks.
- **Not yet done:** a second native-speaker review of the non-English text (one reviewer per language checked it on 10 December 2026), and testing with voters from different regions and with disabilities. Keyword features in triage favour words the team thought of.

## Uncertainty and abstention

**How confidence is calculated.** The match score is a similarity score. It is **not the chance of being right**. Its calibration, meaning how well the score tracks how often answers are right, is reported in [evaluation-final3.md](evaluation-final3.md), section "Is the score a probability?" (raw score calibration error 0.148). The app abstains unless the strict check or the slot check agrees; on the third sealed test it gave no answer for 56.7% of texts (37.5% of texts should get none).

**Threshold.** A fact-check is shown only if the similarity is high enough **and** a strict check agrees on subject, action, place and time. For the altered-notice check, the closest signed notice must score 0.5 or more before differences are shown.

**On low confidence.** Tabbat gives **no verdict**. The voter sees "Not verified, sent to fact-checkers" and gets a ticket.

On some topics the voter may also see the current signed notice on the same subject. The topics are election date or postponement, polling hours, PVC collection and polling-unit location. It is labelled as context, not a verdict, and is never an expired or withdrawn notice. A rule-based topic score must reach 2, a level chosen on dev data only. On the dev sets it appeared on 77 of 867 "Not verified" answers: 71 were judged on topic, 5 showed the national notice for a claim about one town, and 1 was off topic. See [related-notice.md](related-notice.md). If Tabbat is unsure of the language, it asks the user to choose. Triage scores only set reading order; they never decide anything.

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
- **Retraining plan:** none on a schedule. Triage weights are fixed in `src/lib/triage.ts`; refit them only on `scripts/eval-sets/triage-dev.jsonl` with `scripts/tune-triage.mts` (a test checks they match). After any change to the matcher, the archive or the text rules, run `npm run eval` and `npm test`. Test a new claim only on data the matcher has not seen.
- **Maintainers:** the 10x Brains team, Jhmeel Mikail and Oluwatobi Olatunji. No one is funded to maintain Tabbat after the hackathon.
- **Contact for issues:** open an issue on the project's public GitHub repository.
