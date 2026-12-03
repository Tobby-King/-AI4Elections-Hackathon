# Model card: Tabbat AI components

Tabbat uses three small, inspectable models. None of them decides that a message is official or false.

## 1. Altered-message detector
- **Type:** MinHash (128 hashes, 32 LSH bands) over character 5-shingles, confirmed with exact Jaccard and containment, then an LCS word diff.
- **Input:** normalised message text. **Output:** the closest signed message and the changed words, if similarity ≥ 0.5.
- **Evaluation:** 120 scripted tamperings of the 8 signed seed notices: 100% detected, 0 falsely verified; 0 of 60 unrelated messages flagged.
- **Limits:** very short notices and heavy rewrites of a real notice fall below the threshold and go to layers 2–3 instead. Seed set is small.

## 2. Claim matcher
- **Type:** TF-IDF over character 3–5-grams and words, cosine similarity, threshold 0.28 (lowest with ≥ 90% precision on the test set, plus margin). Optional: multilingual-e5-small via `services/embeddings`.
- **Data:** 8 synthetic fact-checks with variants in English, Pidgin, Hausa, Yorùbá and Igbo.
- **Evaluation, held-out test:** 220 new cases in five languages (AI-drafted, not yet checked by native speakers): precision 59.5%, recall 13.8%. Details in `docs/evaluation-claims.md`.
- **Evaluation, development set:** 58 hand-written cases plus typo copies (116): precision 96.9%, recall 87.5%. The threshold was chosen on these, so they are optimistic.
- **Limits:** weak on rewording in every language tested. Matches 9 of 20 messages that deny a false claim. Unaccented Yorùbá fails. Cross-language matching relies on archive variants in that language. Short, generic claims match poorly; Tabbat abstains rather than guess.

## 3. Triage ranker
- **Type:** logistic regression on 7 features (logistics, urgency, issuer claim, date, link, channel reach, spread) plus a rules floor at 0.8 for voting-logistics claims.
- **Data:** 60 labelled synthetic messages (30 harmful).
- **Evaluation:** leave-one-out: top 20% of the queue is 100% harmful vs 50% at random; reviewers read 27 instead of 48 items to find 80% of harmful ones.
- **Limits:** keyword features are language-specific and incomplete; channel weight learned negative on this tiny set. It orders the queue; it never hides an item.

## 4. Debunk drafting (optional)
- **Type:** Claude (`claude-opus-5-5`, low effort) when `ANTHROPIC_API_KEY` is set; deterministic template otherwise.
- **Use:** drafts for a human fact-checker, from signed evidence only. Never published without approval.
