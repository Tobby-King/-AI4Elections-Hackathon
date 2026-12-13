# Methodology

How we built Tabbat, what data we used and how we tested it. All data Tabbat uses is synthetic (invented). 35 real public fact-checks are prepared but switched off (see below).

## 1. Approach

We use simple methods that can be checked. We send doubt to people.

| Step | Question | Method | Who decides |
|---|---|---|---|
| 1. Provenance | Was this signed? | Allow only harmless formatting changes from the signed text. Otherwise look for a close copy and show the changed words. | A signature (Ed25519) |
| 2. Claim matching | Has this claim been fact-checked? | Find similar wording (TF-IDF). Then require the same subject, action, place and time. If any word is not understood, give no answer. | A person wrote the fact-check; the matcher only finds it |
| 3. Triage (secondary helper) | What should people read first? | Score seven simple features (logistic regression), plus a rule that ranks voting-logistics claims high. | A fact-checker |

Optional AI can draft text for a fact-checker or plan a dashboard. The main answers work without it. Details: [architecture.md](architecture.md) and [model-card.md](model-card.md).

## 2. Data

Full list: [datasheet.md](datasheet.md). We used:

- our own invented notices, fact-checks, messages and test cases;
- 35 real public fact-checks (22 CDD, 13 DUBAWA), prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission (see the datasheet);
- the organisers' 300 synthetic claims.

No real user messages were used.

## 3. How we tested

| Test | Data | Was it used to tune? |
|---|---|---|
| Text cleaning | 8 signed notices with common forwarding marks; 196 cases | Not recorded; treat as a development test |
| Changed notices | 120 scripted edits of those 8 notices | Not recorded; treat as a development test |
| Changed notices, large test | 4,470 real changes and 1,006 harmless ones | **Yes.** The fix was written while seeing these cases |
| Claim matching, development | 58 cases and a typo copy of each (116) | **Yes.** It chose the 0.28 threshold, so results look better than they are |
| Claim matching, validation | 220 cases, 44 per language | Yes. It counts as tuning data in the report |
| Claim matching, older held-out | 220 cases, 44 per language | Now stale: its totals were known before later changes |
| Claim matching, **first sealed test** | 300 texts; 288 scored, 12 unclear ones left out | No, but it was run twice. Run 1 (3 December) is clean. Run 2 (9 December) is not: the matcher changed after run 1's totals were known |
| Claim matching, **second sealed test** | 420 texts; 384 scored, 36 unclear ones left out | No. Run once, on 9 December; file hash recorded. **This is the clean result** |
| Organisers' claims | 300 claims | No record of tuning on them |
| Triage | 60 labelled messages | Each message is tested after training on the other 59 (leave-one-out) |
| Language detection | 30 messages | Written after tuning, according to the evaluation report |
| Dashboard questions | 40 development, 12 held-out | Only the 12 held-out give a fair estimate |

We compare with simple baselines: exact text, word overlap, a keyword list, random order and highest spread first. We report results per language, 95% ranges, calibration and abstention. We also test typos, capitals, shorthand and reworded text.

## 4. Current results

Claim matching was re-run on 11 December 2026. The headline is the third sealed set, written and sealed before any matcher change and scored once on commit `29fb335`; two slot rules were made stricter after that run and the sealed sets were not re-scored with them ([evaluation-final3.md](evaluation-final3.md)). The other evaluations were re-run on the final code, except the dashboard planner and the load test. "Previous run" means 9 December 2026, commit `8e1d987`. Precision is how many answers were right. Recall is how many known claims were found. Ranges are 95% ranges.

| Test | Result | Source |
|---|---|---|
| **Fourth sealed test (clean, run once on `ef81fe2`, shipped setting): what the voter sees** | 6 verdicts shown, 6 right (100% precision, 61–100%); 0 wrong on 320 texts (130 should get none, 50 near misses); recall 3.2%, because unreviewed AI-drafted fact-checks give no verdict | [evaluation-final4.md](evaluation-final4.md) |
| Development sets at the shipped setting (`ef81fe2`, tuned on these) | 931 texts: 310 right, 0 wrong, 50.3% recall | `scripts/dev-match.mts` |
| **Third sealed test (clean, run once on `29fb335`, before the review rule; 240 AI-written texts, 53 fact-checks)** | 102 of 150 found (68.0% recall, 60–75%); 102 right, 2 wrong (98.1% precision, 93–99%); 56.7% no answer | [evaluation-final3.md](evaluation-final3.md) |
| Should-not-match texts wrongly matched (third) | 2 of 90, both claims turned the other way; 0 of 25 denials, 0 of 40 texts outside the archive | same |
| Recall by language (third) | English 73.3%, Pidgin 86.7%, Hausa 63.3%, Yorùbá 53.3%, Igbo 63.3%. Precision 100% except Yorùbá 94.1% and Igbo 95.0% | same |
| Recall by kind (third) | Word for word 9 of 20; reworded 24 of 40; chat style 33 of 45; noisy 36 of 45. First 8 fact-checks 8 of 28 (slot check off) | same |
| Word-overlap baseline (third) | 46.7% recall, 84.3% precision | same |
| Typos added (third) | Recall fell from 68.0% to 39.3% | same |
| Second sealed test, previous run (clean, run once, commit `8e1d987`) | 30 of 192 found (15.6% recall, 11–21%); 30 right, 0 wrong (100% precision, 89–100%); 92.2% no answer | [evaluation-final2.md](evaluation-final2.md) |
| Second sealed test, run 2 on the new code (**not clean**) | 30 of 31 right (96.8%), 15.6% recall | [evaluation-rerun-2026-12-11.md](evaluation-rerun-2026-12-11.md) |
| Should-not-match texts wrongly matched (second, previous run) | 0 of 192, including 0 of 144 hard negatives (denials, questions, related news and others) | same |
| Recall by language (second, previous run) | English 15.6%, Pidgin 34.4%, Hausa 15.6%, Yorùbá 7.8%, Igbo 12.5% | same |
| Recall by kind of text (second, previous run) | Word for word 22 of 48; noisy 8 of 48; **reworded 0 of 48; chat style 0 of 48** | same |
| Word-overlap baseline (second, previous run) | 21.9% recall, 48.8% precision | same |
| Typos added (second, previous run) | Recall fell from 15.6% to 2.1% | same |
| First sealed test, run 3 on the new code (**not clean**) | 13 of 16 right (81.3% precision), 9.0% recall; 3 wrong answers led to two stricter slot rules (not re-scored) | [evaluation-rerun-2026-12-11.md](evaluation-rerun-2026-12-11.md) |
| First sealed test, run 2 (**not clean**, previous run) | 13 of 144 found (9.0% recall, 5–15%); 13 right (100% precision, 77–100%). English 8.3%, Pidgin 4.2%, Hausa 20.8%, Yorùbá 6.3%, Igbo 8.3%. 0 of 36 denials matched | [evaluation-final.md](evaluation-final.md) |
| First sealed test, run 1 (3 December, clean, older code) | 11 of 144 found (7.6% recall); 11 right (100% precision, 74–100%); Pidgin and Igbo 0% | same, and the git history of that file |
| Older matching test (stale) | 0 of 160 found; no precision to report | [evaluation-claims.md](evaluation-claims.md) |
| Development matching (optimistic) | 55.6% recall, 100% precision | [evaluation-report.md](evaluation-report.md), section 3 |
| Edited notices called official | 1,407 before; 0 of 4,470 now (development set). Sealed set: 0 of 717 tampered copies, before and after the 12 Dec fix | [altered-notice-test.md](altered-notice-test.md), [altered-notice-sealed.md](altered-notice-sealed.md) |
| Harmless changes called altered | Sealed test: 14 of 1,103 (1.3%). Before the fix 463 not called official, 458 of them called altered. First set (not held out): 1 of 1,006, 103 before | [altered-notice-sealed.md](altered-notice-sealed.md) |
| Text cleaning | 93.9% of 196 (92.3% before); 7 cases are not harmless, so 100% is the wrong target | altered-notice-sealed.md |
| Organisers' claims | 159 of 300 matched, each to the fact-check written for its pattern (coverage, not skill: 5 fact-checks were written after reading this data); 0 shown to voters as a verdict, because those fact-checks are unreviewed; 300 sent to people. Previous run: 0 matched | [evaluation-claims.md](evaluation-claims.md) (re-run 12 Dec) |
| Reading order on organisers' claims | Tabbat and a keyword list tie: 136 reads each to find 80% of false claims ([evaluation-claims.md](evaluation-claims.md)); 137 each in [evaluation-triage-organisers.json](evaluation-triage-organisers.json), which breaks ties another way. Before the 12 Dec ranker: 184 against 136 | same |
| **Triage, sealed set (run once, 12 Dec; 420 AI-drafted messages, 5 languages, 116 harmful)** | 188 reads to find 80% of harmful messages; 7-word English keyword list 331, random 334, ranker before 12 Dec 264. The keyword list is about as good as random on this set, so beating it is a low bar. Reading time simulated | [evaluation-triage.md](evaluation-triage.md) |
| Triage, our older messages | 27 messages read instead of 48 to find 80% of harmful ones. Our own invented set, which favours it; not a strength | evaluation-report.md, section 4 |

**Our own check, 3 December 2026.** We called `verify()` with throwaway data. Three edits that used to pass as official now return "altered". Comma and full stop edits that first passed are now caught too (`tests/punctuation.test.ts`). A full stop after a time, brackets, colons and quote marks were still ignored then. Re-checked 12 December 2026: brackets and quote marks added around a date or a word are now caught as altered; a full stop after a time and a colon added after a word are still ignored.

## 5. Limits of the method

- Test wording in Pidgin, Hausa, Yorùbá and Igbo was drafted by AI. Native speakers have not checked it. The sealed sets `final3` and `final4` and the sealed triage set were AI-written too; the sealed altered-notice set was made by a script from our invented notices.
- We wrote the notices, the fact-checks and the edits, so the tests are easier than real life.
- The organisers' 300 claims come from 9 sentence patterns. They are closer to 9 examples than 300.
- Harmful triage examples were given more copies on average (10.6) than harmless ones (2.7). The model uses the copy count, so its result is partly built into the data. Source: a count over `src/lib/triage-data.ts`.
- "Reading saved" counts messages. It does not measure a person's time.
- Few answers cannot promise high precision. With 30 of 30 right (second sealed set) the lower end of the 95% range is 89%; with 6 of 6 (fourth sealed set) it is 61%.
- Between the two runs of the first sealed test we added hand-written phrasings, tuned on the validation set. That raised validation recall from 10 to 116 of 160, but the older held-out test stayed at 0 of 160 ([matching-errors.md](matching-errors.md)). The sealed sets show a smaller gain, and none on reworded or chat-style text.
- The 35 real public fact-checks (CDD West Africa, DUBAWA) were prepared after the sealed sets were written, and are switched off. No test set covers them. The sealed results above were scored before they were switched off, and we did not re-run the sealed sets afterwards.
- **Two experiments to find reworded claims, neither merged (development data only, 9–10 December 2026).**
  - A multilingual embedding model (e5-small) changed 0 of 440 answers, because anything the strict check accepts is already TF-IDF's top answer ([embedding-experiment.md](embedding-experiment.md)).
  - A looser "key parts" reading (the main words of each claim in any order) raised validation from 113 to 120 of 160 found, with 0 wrong. On the held-out development test set it stayed at 0 of 160: it read none of those texts as a claim. Versions loose enough to reach new wording gave wrong answers on trick messages such as "Church election has been shifted to next week". We did not merge it, because a gain only on the data we tuned on is not a real gain.
- Only `scripts/eval-final.mts` can score a sealed set. `eval-claims.mts` refuses any set named `final*`, any set with a seal file, and any copy whose SHA-256 is in a seal file. From the next sealed run on, `eval-final.mts` also records the git commit, whether the code had uncommitted changes, and the SHA-256 of `normalize.ts`, `similarity.ts`, `seed-data.ts` and `factchecks-public.ts`.
- No test with users or disabled people, and no outside security review, is recorded. We have a program-run [accessibility check](accessibility-check.md) and our own [security check](security-check.md).

## 6. Run it again

With Node.js 22.13 or newer, in the `tabbat` folder:

```bash
npm install
npm run eval
npm test
```

`npm run eval` rewrites the main evaluation files in `docs/`. Random steps in the claims test use a fixed seed (20261203).
