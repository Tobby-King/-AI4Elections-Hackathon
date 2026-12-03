# Datasheet: Tabbat demo and evaluation data

| Set | File | Size | Origin | Labels |
|---|---|---|---|---|
| Signed notices | `src/lib/seed-data.ts` | 8 notices, 5 issuers | Written by the team; synthetic; dates illustrative | Validity, supersede and revoke status |
| Fact-check archive | `src/lib/seed-data.ts` | 8 fact-checks, 25 variants | Written by the team; synthetic sources | Rating and summaries (en, pcm, ha; some yo, ig) |
| Claim test set | `scripts/eval-data.ts` | 58 cases (36 positive, 22 negative) + 58 typo variants | Hand-written paraphrases, code-switching, typos; scripted perturbation | Expected fact-check or none |
| Triage set | `src/lib/triage-data.ts` | 60 messages | Written by the team | Harmful yes/no, reviewed by two people |
| Social posts | `src/lib/seed-data.ts` | 4 posts | Synthetic accounts ending in `_sim` | none |
| Validation and test sets | `scripts/eval-sets/*.jsonl` | 220 + 220 cases, 44 per language each | Synthetic; drafted by an AI agent on 3 December 2026; not reviewed by native speakers | Expected fact-check or none, kind of text |
| Organisers' claims | `../data/synthetic/misinformation_claims_synthetic.jsonl` | 300 records | Hackathon data pack, synthetic, CC BY 4.0 | true, false, misleading, unverifiable (see `evaluation-claims.md` for how we use them) |

To add: the native-speaker Hausa, Yorùbá and Igbo translations. No personal data is included. Retention for live queue data: 30 days by default.
