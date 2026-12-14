# Real-rumour test set (real1)

Checks what Tabbat does with **real election rumours**, worded as they spread in Nigeria, instead of AI-written test texts.

## Where the texts come from

- 104 election-process rumours from 62 published fact-check articles: DUBAWA (81, including its live pages with the Nigerian Fact-checkers' Coalition), CDD West Africa Fact Check (18), Legit.ng (4) and Daily Trust (1). Elections from 2019 to 2026, including early 2027 claims.
- `real1.sources.jsonl` gives the article link, outlet, date, election and the outlet's own verdict for every line.
- 48 lines are the viral wording as the article quotes it (`kind: real-quoted`). 56 are the outlet's own summary of the claim (`real-paraphrase`). Some quotes were cut by the page reader and end in "…".
- Only claims about the **election process** were kept: dates, voter cards, registration, BVAS, results, collation, vote buying, fake notices and recruitment. Claims about a named candidate, party or politician, and ethnic or religious claims, were left out. Social-media handles and personal names were removed.
- **Languages:** English 100, Hausa 3, Pidgin 1. Africa Check, TheCable's Pidgin desk and FactCheckHub refused automated access (HTTP 403), and we did not try to get around that. So this set says almost nothing about Hausa, Pidgin, Yorùbá or Igbo.
- It includes 26 claims the outlets rated true or correct, and some lines that are news figures rather than rumours (for example registered-voter counts). Neither should get a "false" answer.
- The texts were collected by an AI research agent on 14 December 2026 from articles it opened. Nothing was invented, but no person has re-checked every quote against its article.

## Labels

- `expect` is the archive fact-check that answers the same claim, or `null` if none does.
- The labels were written by AI (Claude) on 14 December 2026, **before the matcher was run on any line**, with only the archive's ids, claims and English summaries in view. **No person has checked them yet.**
- **Only 6 of the 104 lines have an answer in the archive.** The archive's 53 fact-checks were written for the demo, not from these real rumours, so most real rumours (results uploads, collation, specific polling units, recruitment without a fee) are simply not covered.
- 4 of the 6 are judgement calls, marked `ambiguous` in `detail`:
  - two "vote with a printed voter slip" lines labelled `fc-pvc-download`;
  - an "officials thumbprinting ballots" video labelled `fc-ballots-prethumbed`;
  - a "final Anambra result already released" line labelled `fc-results-already-out`.
- One true claim, about pre-thumbprinted ballots burnt in Lagos, is labelled `null` on purpose. Answering it with `fc-ballots-prethumbed` ("no evidence supports this") would be wrong.

## What it can and cannot show

- **It can show:** whether Tabbat gives wrong verdicts to real messages, including true ones, and how little of the real rumour space the demo archive covers.
- **It cannot show:** recall in any useful way (6 positives), or anything about languages other than English.

## Sealing

`real1.meta.json` holds the SHA-256 of `real1.jsonl`. It was committed before the first run. Run it with `npx tsx scripts/eval-final.mts --set=real1`. If the team's editor review of the 45 drafts is applied later, it may be run once more to show what voters then see; the run count records that, and the matcher must not change between the two runs.
