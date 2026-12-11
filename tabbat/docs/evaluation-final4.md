# Claim matching: fourth sealed test (final4)

| | |
|---|---|
| Set | `scripts/eval-sets/final4.jsonl`, 320 messages, 5 languages, 130 (40.6%) should get no answer, 50 of them near misses (see `final4.README.md`) |
| SHA-256 | `d3da700f63ac6fe57f6bf4ff52bf84e7d42c21b28219c8d2827ca49e4c314d89` |
| Sealed on | 11 December 2026 |
| Sealed in | the commit that adds this file (`git log --diff-filter=A -- tabbat/scripts/eval-sets/final4.jsonl`), on top of `4a53e05`. That commit makes no change to the matcher (`matcher.ts`, `claim-check.ts`, `claim-slots.ts`, `normalize.ts`), so the set was sealed before any precision change |
| Tuning data | `scripts/eval-sets/dev4.jsonl` (241 lines, SHA-256 `fe2fa5f6e9f68af268f3357ecb6319c73dec89b82f21ea9bb4f236450f524eb5`), `dev3.jsonl`, `validation.jsonl` and the scripted cases. Never `final*.jsonl` |
| Rule | Run once, after tuning is finished, with `npx tsx scripts/eval-final.mts --set=final4`. Report what comes out, even if precision is below 99% |

Results will be added below after the one run.
