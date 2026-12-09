# Methodology

How we built Tabbat, what data we used and how we tested it. All data is synthetic (invented), except 35 public fact-checks by named Nigerian outlets in the archive.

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
- 35 real, public fact-checks by CDD West Africa and DUBAWA, stored as our own short claim and summary with the outlet's name, date and link (licence not yet confirmed; see the datasheet);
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
| Claim matching, **final sealed test** | 300 texts; 288 scored, 12 unclear ones left out | No. Run once; file hash recorded |
| Organisers' claims | 300 claims | No record of tuning on them |
| Triage | 60 labelled messages | Each message is tested after training on the other 59 (leave-one-out) |
| Language detection | 30 messages | Written after tuning, according to the evaluation report |
| Dashboard questions | 40 development, 12 held-out | Only the 12 held-out give a fair estimate |

We compare with simple baselines: exact text, word overlap, a keyword list, random order and highest spread first. We report results per language, 95% ranges, calibration and abstention. We also test typos, capitals, shorthand and reworded text.

## 4. Current results

Precision is how many answers were right. Recall is how many known claims were found.

| Test | Result | Source |
|---|---|---|
| **Final matching** | 11 of 144 found (7.6% recall, 95% range 4–13%); 11 right, 0 wrong (100% precision, 74–100%); 96.2% no answer | [evaluation-final.md](evaluation-final.md) |
| Denials wrongly matched, final test | 0 of 36 | same |
| Recall by language | English 12.5%, Pidgin 0%, Hausa 4.2%, Yorùbá 14.6%, Igbo 0% | same |
| Word-overlap baseline | 12.5% recall, 41.9% precision | same |
| Typos added | Recall fell from 7.6% to 2.1% | same |
| Older matching test (stale) | 0 of 160 found; no precision to report | [evaluation-claims.md](evaluation-claims.md) |
| Development matching (optimistic) | 55.6% recall, 100% precision | [evaluation-report.md](evaluation-report.md), section 3 |
| Edited notices called official | 1,407 before; 0 of 4,470 now | [altered-notice-test.md](altered-notice-test.md) |
| Harmless changes called altered | 88 before; 103 of 1,006 now | same |
| Text cleaning | 92.3% of 196; target of 100% missed | evaluation-report.md |
| Organisers' claims | 0 of 300 answered from the archive; 300 sent to people | evaluation-claims.md |
| Reading order on organisers' claims | Tabbat reads 184 to find 80% of false claims; **a keyword list reads 136 and wins** | same |
| Triage, our messages | 27 messages read instead of 48 to find 80% of harmful ones. Our own invented set, which favours it; not a strength | evaluation-report.md, section 4 |

**Our own check, 3 December 2026.** We called `verify()` with throwaway data. Three edits that used to pass as official now return "altered". Comma and full stop edits that first passed are now caught too (`tests/punctuation.test.ts`). A full stop after a time, brackets, colons and quote marks are still ignored.

## 5. Limits of the method

- Test wording in Pidgin, Hausa, Yorùbá and Igbo was drafted by AI. Native speakers have not checked it.
- We wrote the notices, the fact-checks and the edits, so the tests are easier than real life.
- The organisers' 300 claims come from 9 sentence patterns. They are closer to 9 examples than 300.
- Harmful triage examples were given more copies on average (10.6) than harmless ones (2.7). The model uses the copy count, so its result is partly built into the data. Source: a count over `src/lib/triage-data.ts`.
- "Reading saved" counts messages. It does not measure a person's time.
- Eleven answers are too few to promise high precision.
- No test with users or disabled people, and no outside security review, is recorded. We have a program-run [accessibility check](accessibility-check.md) and our own [security check](security-check.md).

## 6. Run it again

With Node.js 22 or newer, in the `tabbat` folder:

```bash
npm install
npm run eval
npm test
```

`npm run eval` rewrites the main evaluation files in `docs/`. Random steps in the claims test use a fixed seed (20261203).
