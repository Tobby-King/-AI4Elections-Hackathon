# Datasheet: Tabbat demo and evaluation data

## 1. Motivation

The data lets people try Tabbat and test it without real voters' messages. It was made for the AI4Elections Hackathon by the 10x Brains team, with AI help (see [the disclosure draft](ai-assistance-disclosure.md)). Funding: none recorded in this repository. The team should confirm.

## 2. Composition

All sets are synthetic, except the 35 public fact-checks (see section 2a). Counts were checked with the files listed, except the older held-out and final tests. We kept those unread, so their counts come from the reports.

| Set | File | Size | What each record is | Labels |
|---|---|---|---|---|
| Signed notices | `src/lib/seed-data.ts` | 8 notices, 5 issuers; 7 English, 1 Hausa | Title, text, dates, issuer | Current, replaced, expired or withdrawn |
| Fact-check archive, invented | `src/lib/seed-data.ts` | 8 claims, 26 variants (en 10, pcm 9, ha 5, yo 1, ig 1) | Claim, versions, summary, source | All 8 are "false" |
| Fact-check archive, public (real) | `src/lib/factchecks-public.ts` | 35 claims, 82 variants (en 69, pcm 13) | Claim, versions, English summary, outlet, outlet's label, date, link | 21 false, 8 true, 3 misleading, 3 missing context |
| Development matching | `scripts/eval-data.ts` | 58 cases (36 should match, 22 should not); typo copies make 116 | Text, language | Expected fact-check or none |
| Validation | `scripts/eval-sets/validation.jsonl` | 220 (44 per language; 160 should match, 60 should not) | `id`, `lang`, `text`, `kind` | Expected fact-check or none |
| Older held-out test (stale: its totals were known before the matcher changed) | `scripts/eval-sets/test.jsonl` | 220 (44 per language; 160 should match, 60 should not) | Same | Same |
| Triage | `src/lib/triage-data.ts` | 60 (30 harmful, 30 not) | Text, channel, copies | Harmful: believing it could stop someone voting or put them at risk |
| Language detection | `scripts/eval-data.ts` | 30 (6 per language) | Text | Language |
| Dashboard questions | `scripts/eval-data.ts` | 40 development, 12 held-out | Question | Expected chart |
| Social posts | `src/lib/seed-data.ts` | 4 | Invented account and text | none |
| Demo traffic | `src/lib/demo-traffic.ts` | 283 checks on a fresh run, 3 Dec 2026 | Invented messages sent through the app | none |
| Monitoring samples | `src/lib/monitor/sample.ts` | Not counted here | Invented posts | none |
| Organisers' claims | `../data/synthetic/misinformation_claims_synthetic.jsonl` | 300 (195 tagged `en`, 105 tagged `pcm`) | Claim, channel, spread score | 102 false, 80 true, 66 misleading, 52 unverifiable |

Kinds in validation: 40 each of paraphrase, informal, code-switch and unaccented; 20 each of negated, related and other. The held-out set has the same numbers, according to [evaluation-claims.md](evaluation-claims.md).

**Final test:** `final.jsonl` was sealed and run once. It has 300 texts; 12 unclear ones were left out. Of the 288 scored, 144 should match and 144 should not. English, Pidgin, Hausa and Igbo have 48 each; Yorùbá has 96. Kinds: paraphrase 40, informal 42, code-switch 22, unaccented 40, negated 36, related 60, other 48. Source: [evaluation-final.md](evaluation-final.md). We did not open the file.

**Edited-notice test:** a program makes 4,470 real changes and 1,006 harmless ones from the notices: 7 English, 1 Hausa. Source: [altered-notice-test.md](altered-notice-test.md)

**Warning:** the demo's election date, 20 February 2027, is invented. It is not the real date.

**Forms for people:** [kits](kits/README.md) are blank. They are not data or evidence.

**Personal data:** we intended none. All account names are invented, and the visible hotline number in a notice is `0800 000 0000`. We did not run a separate personal-data scan.

**Missing:** the archive has Yorùbá and Igbo claim versions for only one claim. The 8 invented summaries exist in five languages, but the translations are AI drafts and no native speaker has checked them. The 35 public summaries are in English only.

## 2a. Public fact-checks (real)

The archive holds **8 invented + 35 public** fact-checks. The public ones are real articles by Nigerian fact-checkers. They are the only real data in Tabbat. Signed INEC notices stay invented and labelled so.

**Outlets.** CDD West Africa's fact-check desk (cddfactcheck.org, 22 items), DUBAWA (dubawa.org, 12 items), and one item by The FactCheckHub that DUBAWA republished (credited to both). Dates run from February 2019 to November 2026.

**What we store for each:** the claim, in our own words; a one or two sentence summary, in our own words; the outlet's verdict mapped to a Tabbat rating, plus the outlet's own label; the outlet's name; the date it published; and the link to the article. Every answer from these names the outlet. The web answer card and the WhatsApp reply also give the link; SMS, USSD and X replies give the name only, to stay short.

**What we never store:** article text, headlines beyond what names the piece, images, screenshots, video or anything else from the page. We add no party or candidate names; a test checks this.

**Ratings.** "False" and "Incorrect" become *false*. "True", "Correct" and "Confirmed" become *true*. "Misleading" stays *misleading*. "No evidence" becomes *missing context*, because the outlet found no proof either way. The outlet's own word is kept and shown beside the rating.

**Languages.** Summaries are English only. In Pidgin, Hausa, Yorùbá and Igbo the app shows the English summary inside the translated sentence around it. Claim versions are ones we wrote: English, and Pidgin where it sounds natural. No native speaker has checked the Pidgin.

**Checked:** every link was opened on **8 December 2026**, and its title, date and verdict were read from the page.

**How we chose them.** A team member approved this rule: from a list of 66 candidates, keep only links we opened and confirmed (49) with low or medium partisan risk (45). Then drop repeated claims, rules that are out of date, and reports of a single local incident that people are unlikely to forward. That left 35. Each entry in `src/lib/factchecks-public.ts` notes its candidate number. Dropped:
- Not opened and confirmed (17): cand-50 to cand-66.
- High partisan risk (4): cand-28, 45, 48, 49.
- Same claim as one we kept (2): cand-01 (voting without a PVC; we keep cand-31), cand-46 (same Etsako East result sheet as cand-10).
- Out of date (4): cand-36, 37 and 38 (2019, before BVAS; electronic result upload has since changed), cand-42 (2021 card collection in Anambra).
- A single local incident (3): cand-05, 11, 12.
- No verdict; the outlet only reported that a quote was disowned (1): cand-16.

We kept two other PVC claims (cand-02, using your VIN; cand-30, using a printout) because they spread as separate tips. The 16-states claim appears once (cand-34).

**Licence: not yet confirmed.** We have not confirmed that these outlets allow reuse. We store facts (claim, verdict, date) with credit and a link, not their writing. **Before any public launch we must ask each outlet for permission** and follow its terms.

**Limits.**
- Some checks are about one polling unit or one event. They say what happened there, not a general rule.
- Rules change. The 2019 item (which finger to use) reflects INEC guidance at the time.
- Verdicts are the outlets'. Tabbat did not check the facts again.
- The matcher is strict. A message must state the same claim to get one of these answers; many rewordings get no answer and go to people.

## 3. Collection

Nothing was collected from real people or live platforms. Notices, the 8 invented fact-checks, posts and triage messages were written for the demo. The 35 public fact-checks were read from the outlets' own websites (section 2a). Exact dates and the split between human and AI drafting were not recorded; the team must complete this.

An AI agent drafted the validation and held-out sets on 3 December 2026. The evaluation report says it saw the English claims but not the matcher, archive variants or old cases.

The final test is synthetic. An AI agent drafted its text and labels on 3 December 2026 ([details](../scripts/eval-sets/final.README.md)), and there is no record that native speakers checked it.

The organisers' claims come from their data pack. Their README gives documentation and synthetic data the CC BY 4.0 licence.

**Labels.** Triage labels: **Independent review has not been confirmed.** An AI check on 3 December 2026 found no label that looked wrong. It is not a human review. Matching labels follow the claim each text was written for. No independent labelling of those is recorded either. Whether an archive answer was "close" on the organisers' claims was judged by us.

## 4. Preprocessing

- Scripts add typos to development cases and change signed notices in fixed ways.
- The app cleans text before comparing it (`src/lib/normalize.ts`).
- No anonymisation was needed for the files above because they are invented.
- Dashboard groups under 5 are hidden.

## 5. Uses

**Use for:** demonstrations, development and tests of this prototype.

**Do not use for:** facts about a real election, voter or official; training a tool to judge people; political targeting; claims about performance in real life. Do not present the demo notices as from INEC.

## 6. Distribution

- **Our data:** in this repository. Licence: [MIT](../LICENSE). This does not cover the outlets' articles: the public fact-checks link to them, and their reuse terms are not yet confirmed (section 2a).
- **Version:** use the git commit.
- **SHA-256 checks:**

| File | SHA-256 |
|---|---|
| Validation | `25c6e22f184ddd06fbdd1d3d1e135bfd0437ffb9ef52d9ff733431ec40fe4c34` |
| Final test (from final report) | `3f8fb20d1abc2b5f104f9c287115d76f15a079183dfe61d019d1a7bc3caf26a3` |
| Older held-out test (from evaluation report) | `7ec5e0308f42a9d94f870b2276876ed8ebf2213a12c587a2bd80ed8e57e43e7f` |
| Organisers' claims | `dfa28c6b779bc1d5b53cd55ed9d495e59cd895e945c119b5fb485403ead9881e` |

## 7. Maintenance

- **Owner:** 10x Brains. Named data contact not recorded.
- **Updates:** no schedule set. Regenerate reports with `npm run eval` after changes.
- **Report an error:** open an issue in the repository.
- **Retention:** source files stay in git. App data rules are in [architecture.md](architecture.md), section 3.

## 8. Known limitations and biases

- Invented text is simpler and cleaner than real messages.
- English and Pidgin have more archive text than Yorùbá and Igbo.
- AI-drafted language may sound unnatural or be wrong.
- The organisers' 105 `pcm` records are in English, and the 300 claims come from 9 patterns. Source: [evaluation-claims.md](evaluation-claims.md)
- Harmful triage records have an average of 10.6 copies; harmless ones have 2.7. The model uses copies, so the test favours it.
- Some triage wording repeats archive claims.
- Region coverage is small and was not measured. Gender and disability are not recorded, and one harmful example is about women. No fairness test by these groups exists.
