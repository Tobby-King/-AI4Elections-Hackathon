# Third sealed matching test (final3)

## Seal (written before any matcher change)

| | |
|---|---|
| Set | `scripts/eval-sets/final3.jsonl`, 240 messages, 5 languages (see `final3.README.md`) |
| SHA-256 | `e755a3a97bdaecbec479d42b4faccf460ba3ea93b9731f1f2cf4c0e01bbe7451` |
| Sealed on | 11 December 2026 |
| Sealed in | the first commit of branch `sprint-matching`, whose parent is `main` at `04e9153`. The matcher (`matcher.ts`, `claim-check.ts`, `normalize.ts`) in that commit is unchanged from `04e9153`. |
| Tuning data | `scripts/eval-sets/dev3.jsonl` (250 lines, SHA-256 `250445c52c84bf7a2067f2d4b39d92061d48f40f740e649f952a62d963b2e3d5`) and the older `validation.jsonl`. Never `final*.jsonl`. |
| Rule | Run once, after tuning is finished, with `npx tsx scripts/eval-final.mts --set=final3`. Report what comes out. |

Results will be added below by that one run.
