# AI declaration

Tabbat uses AI in seven places, and AI never makes the final call. The "Official" answer comes from a digital signature check, not from AI. Whenever AI is involved, a person approves before anything reaches the public.

## What AI does in Tabbat

| # | Where | What it does | The technology | Safety check |
|---|---|---|---|---|
| 1 | Claim matching ([matcher.ts](../src/lib/matcher.ts)) | Finds which fact-check a message repeats, even with spelling changes or Pidgin | A text-similarity model (TF-IDF over letter groups and words), plus a strict check that subject, action, place and time all agree | If it isn't sure, it gives no answer and sends the message to a person |
| 2 | Language detection ([langid.ts](../src/lib/langid.ts)) | Tells English, Pidgin, Hausa, Yorùbá and Igbo apart so it replies in the user's language | Weighted letters, tone marks and common words, with a confidence score | If unsure, it asks the user to choose |
| 3 | Harm triage ([triage.ts](../src/lib/triage.ts)) | Puts the most dangerous rumours, such as "the vote has moved", at the top of the fact-checkers' queue | A small logistic-regression model trained on labelled invented data, plus a rule that always ranks voting-logistics claims high | It only orders the queue. Reviewers see the reasons, and it never labels speech |
| 4 | Fact-check drafting ([debunk.ts](../src/lib/debunk.ts)) | Writes a first draft of a correction from the evidence | Tabbat's own open model (Qwen 3, self-hosted), then Claude if a key is set, then a template | Nothing is published until a fact-checker edits it, picks the rating and approves it |
| 5 | Rumour monitor drafts ([monitor/draft.ts](../src/lib/monitor/draft.ts)) | Drafts replies, statements and platform reports about a rumour | The same order: own model, Claude, template | Staff-only, and a person sends it |
| 6 | Question-based dashboard ([insights.ts](../src/lib/insights.ts)) | Staff ask a question in plain words and get charts | Built-in rules pick charts from a fixed list. Claude can plan instead if a key is set. Tabbat's own model scored below the rules, so it plans only if switched on (`TABBAT_PLANNER=model`). The server works out every number | The model never sees the data or writes numbers, and very small counts are hidden |
| 7 | Read-aloud ([tts.ts](../src/lib/tts.ts)) | Reads answers aloud on the Check page and in Ask Tabbat, for people who can't read easily | Kokoro, an open voice model, for English and Pidgin. Hausa, Yorùbá and Igbo use a device voice for that language, and the button is hidden if there is none | If Kokoro isn't available, it uses the phone or browser's own voice |

There is also an experimental embedding model for catching reworded claims. It is switched off because it changed 0 of 440 answers ([embedding-experiment.md](embedding-experiment.md)).

## AI tools used to build Tabbat

AI coding tools (Claude Code with Claude Opus 5.5) helped write code, tests, documents and the demo video. The team chose what to build and approved every change. Commits made with it carry a `Co-Authored-By: Claude Opus 5.5` line in the git history.
