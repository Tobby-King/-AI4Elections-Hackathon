# Embedding experiment (development numbers, not sealed)

Date: 9 Dec 2026. Code: commit `8134454`, plus the new script `scripts/eval-embeddings.mts`. This was before the stricter doubt check (`8c104c4`), so the validation baseline here is 116 of 160; on today's code it is 113 of 160. The finding does not change: embeddings add no answers.

**These are development numbers, not sealed.** We used only `scripts/eval-sets/validation.jsonl` and `scripts/eval-sets/test.jsonl`. We did not open, run or tune on the sealed sets (`final.jsonl`, `final2.jsonl`). We did not run `scripts/eval-final.mts`.

## The question

Tabbat has an optional service that compares texts with a multilingual model (`services/embeddings`, model `intfloat/multilingual-e5-small`). The app turns it on only when `TABBAT_EMBEDDINGS_URL` is set. It is off by default. Nobody had measured it. Does it help?

## Short answer

No. With the strict claim check in place, the embedding service changed **0 of 440** answers. Recall and precision are exactly the same with it and without it.

This is not bad luck. It follows from how the code works:

- The matcher (`ClaimMatcher.rank`) already runs the strict check on **every** fact-check in the archive, not only on the best TF-IDF hit.
- Any fact-check that passes the strict check scores at least 0.28. Any that fails scores at most 0.27. So if any fact-check passes, it is already the top answer.
- The embedding service can only suggest a fact-check. That suggestion must then pass the same strict check. If it passed, TF-IDF would already have given it.

So the embedding service cannot add a right answer. It also cannot add a wrong one. The calibration values `CAL_LOW` and `CAL_HIGH` do not matter either. They only decide when the suggestion is checked. We tested this by opening the gate fully (`CAL_LOW = 0`, so the suggestion is always checked). Nothing changed. For this reason we did not fit `CAL_LOW` or `CAL_HIGH`: no value can change the result.

What limits recall is the strict check, not finding the right claim. The e5 model often ranks the right fact-check first (113 of 160 on validation, 93 of 160 on test), but the strict check rejects the message.

## Results

"Right" = gave the expected fact-check. "Wrong" = gave a fact-check when it should have given a different one or none. Precision = right / (right + wrong). Recall = right / texts that should match. n/a means there were no answers at all.

### Overall

| System | Validation: right, wrong | Validation P / R | Test: right, wrong | Test P / R |
|---|---|---|---|---|
| TF-IDF + strict check (app default) | 116 of 160, 0 wrong | 100% / 72.5% | 0 of 160, 0 wrong | n/a / 0.0% |
| Embeddings + strict check, service as shipped (0.78 / 0.92) | 116 of 160, 0 wrong | 100% / 72.5% | 0 of 160, 0 wrong | n/a / 0.0% |
| Embeddings + strict check, gate fully open | 116 of 160, 0 wrong | 100% / 72.5% | 0 of 160, 0 wrong | n/a / 0.0% |
| e5 top-1 only, then strict check (no TF-IDF) | 80 of 160, 0 wrong | 100% / 50.0% | 0 of 160, 0 wrong | n/a / 0.0% |
| e5 alone, no strict check, bar 0.91 fitted on validation (**not allowed in the app**) | 21 of 160, 1 wrong | 95.5% / 13.1% | 4 of 160, 3 wrong | 57.1% / 2.5% |

Each set has 220 texts: 160 should match a fact-check and 60 should match nothing.

The test result of 0 of 160 for the app default is not new. `docs/evaluation-claims.md` already reports 0.0% recall on the held-out test set. The strict check accepts many validation messages but none of the test messages.

The last row is only there to show what the strict check protects against. With no strict check, e5 alone needs a very high bar (raw cosine 0.91) to reach 90% precision on validation. Even then, on test it gave 3 wrong answers out of 7. Raw scores overlap: the right answers start as low as 0.81 to 0.83, and texts that should match nothing reach 0.91.

### Finding the right claim (top-1, before any check)

| | Validation | Test |
|---|---|---|
| e5 ranks the right fact-check first | 113 of 160 | 93 of 160 |
| Plain word TF-IDF (from `eval-stats.ts`) ranks it first | 94 of 160 | 66 of 160 |
| Texts the app missed where e5 had the right fact-check first | 33 of 44 missed | 93 of 160 missed |
| e5 suggestion passes the strict check when TF-IDF had none | 0 | 0 |

So e5 is better than plain word TF-IDF at finding the right claim. But that does not reach the user, because the strict check decides.

### By kind

The sets have no kinds named "reworded" or "chat". The nearest are `paraphrase` (reworded) and `informal` (chat style). `negated`, `related` and `other` should match nothing. Embeddings + strict check gave the same numbers as TF-IDF + strict check in every row, so it has one column.

| Kind | Texts | TF-IDF + strict = Embeddings + strict (validation) | Same (test) | e5 alone, no check (validation) | e5 alone, no check (test) |
|---|---|---|---|---|---|
| paraphrase | 40 | 26 of 40, 0 wrong | 0 of 40, 0 wrong | 0 of 40, 0 wrong | 0 of 40, 0 wrong |
| informal | 40 | 30 of 40, 0 wrong | 0 of 40, 0 wrong | 2 of 40, 0 wrong | 1 of 40, 0 wrong |
| code-switch | 40 | 26 of 40, 0 wrong | 0 of 40, 0 wrong | 17 of 40, 0 wrong | 3 of 40, 1 wrong |
| unaccented | 40 | 34 of 40, 0 wrong | 0 of 40, 0 wrong | 2 of 40, 0 wrong | 0 of 40, 1 wrong |
| negated | 20 | 0 wrong | 0 wrong | 1 wrong | 1 wrong |
| related | 20 | 0 wrong | 0 wrong | 0 wrong | 0 wrong |
| other | 20 | 0 wrong | 0 wrong | 0 wrong | 0 wrong |

### By language

| Language | Texts (should match) | TF-IDF + strict = Embeddings + strict (validation) | Same (test) | e5 alone, no check (validation) | e5 alone, no check (test) |
|---|---|---|---|---|---|
| en | 44 (32) | 23 of 32, 0 wrong | 0 of 32, 0 wrong | 2 of 32, 0 wrong | 1 of 32, 0 wrong |
| pcm | 44 (32) | 20 of 32, 0 wrong | 0 of 32, 0 wrong | 0 of 32, 0 wrong | 0 of 32, 0 wrong |
| ha | 44 (32) | 25 of 32, 0 wrong | 0 of 32, 0 wrong | 5 of 32, 0 wrong | 2 of 32, 1 wrong |
| yo | 44 (32) | 24 of 32, 0 wrong | 0 of 32, 0 wrong | 6 of 32, 1 wrong | 0 of 32, 0 wrong |
| ig | 44 (32) | 24 of 32, 0 wrong | 0 of 32, 0 wrong | 8 of 32, 0 wrong | 1 of 32, 2 wrong |

### Wrong answers

TF-IDF + strict check and embeddings + strict check gave **no** wrong answers on either set.

e5 alone, with no strict check (not an app path), gave these:

- Validation, yo, negated: expected no match, got `pub-fch-vote-without-pvc`: "Ẹ kò nílò NIN láti dìbò lọ́jọ́ ìbò, PVC yín ti tó láti fi dìbò."
- Test, ha, code-switch: expected `fc-nin-only`, got `pub-fch-vote-without-pvc`: "Idan ba ka yi enrolment na NIN ba, sorry, your PVC ba zai bar ka ka yi vote ba."
- Test, ig, unaccented: expected `fc-nin-only`, got `pub-fch-vote-without-pvc`: "O buru na i nwetabeghi nomba NIN, a ga-egbochi gi itu votu n'agbanyeghi na i ji PVC"
- Test, ig, negated: expected no match, got `pub-fch-vote-without-pvc`: "Ị chọghị NIN iji tụọ vootu n'ụbọchị ahụ, PVC gị zuru."

All four mix up "you need a NIN" with "you can vote with a PVC", or miss a denial. This is the kind of error the strict check is there to stop.

We list test misses (texts that should match but got no answer) only as counts, as `eval-claims.mts` does, so the matcher is not fitted to them. Per-text rows are in the JSON.

## What this means

- Turning on the embedding service today costs a Python service and about 1.6 GB of disk (model plus libraries), and gives no change in answers.
- To get value from e5, the strict check would have to accept more messages. That is a change to `src/lib/claim-check.ts`, and it would need its own careful test. It is out of scope here.
- One cheap use, not tested here: e5 ranks the right fact-check first more often than plain word TF-IDF. It could help order hints for human reviewers. Hints are not shown to voters as answers.

## Limits

- Small sets: 220 texts each, 8 fact-checks to match, made by the team. Ranges would be wide.
- One model (multilingual-e5-small, the one the service names). We did not try larger models.
- We compared e5 top-1 only with plain word TF-IDF, not with the app's own character TF-IDF ranking. The app's ranking puts strict-check results first, so its top-1 is not a fair retrieval measure.
- The whole run (440 texts, both sets) took about 30 seconds on an Apple M1 laptop, CPU only.

## How to reproduce

Use Node 22.13 or later. Python 3.12.

```sh
cd tabbat
python3.12 -m venv /tmp/e5/venv
/tmp/e5/venv/bin/pip install -r services/embeddings/requirements.txt
HF_HOME=/tmp/e5/hf /tmp/e5/venv/bin/uvicorn app:app --app-dir services/embeddings --host 127.0.0.1 --port 8088 &
curl http://127.0.0.1:8088/health      # wait until it answers (first start downloads the model)
npx tsx scripts/eval-embeddings.mts --emb=http://127.0.0.1:8088 --out=docs/embedding-experiment.json
```

The script runs the app's own `verify()` three times per text: without embeddings, with the service as shipped, and with the gate fully open. It reaches the service through a small local proxy, so the calibration can be changed without editing the service. It uses a throwaway data folder. Raw results, including every row, are in `docs/embedding-experiment.json`.

No project data left this machine. The only download was the public model weights from Hugging Face.
