# Datasheet: Tabbat demo and evaluation data

This datasheet follows the organisers' template, `docs/05_templates/DATASHEET.md` at the repository root. Sections 1 to 8 match the template.

> **All data here is invented (synthetic).** The demo election date, 20 February 2027, is made up and is not the real date. The demo notices name INEC, but they use demo keys and are **not from INEC**.

## 1. Motivation

- **Why created:** so people can try Tabbat, and so we can test it, without using real voters' messages or real official notices.
- **By whom:** the 10x Brains team (Jhmeel Mikail and Oluwatobi Olatunji) for the AI4Elections Hackathon, Track 1, with AI help. See [ai-assistance-disclosure.md](ai-assistance-disclosure.md).
- **Funded by:** no funding is recorded in this repository.

## 2. Composition

**Synthetic, public or authorised?** All data Tabbat loads is synthetic. 35 real public fact-checks are prepared but switched off (section 2a). The organisers' claims are also synthetic and are published in their data pack under CC BY 4.0.

**Personal or sensitive data?** No, by design. All account names are invented. The only phone number in a notice is the dummy `0800 000 0000`. On 8 December 2026 we ran a simple pattern search for phone numbers, email addresses and web links over `src/lib/seed-data.ts`, `src/lib/triage-data.ts`, `src/lib/demo-traffic.ts`, `scripts/eval-data.ts` and `scripts/eval-sets/validation.jsonl`. It found only the dummy number above. A pattern search cannot find names or other details written in words, and we did not open the sealed test sets for it.

Counts were checked against the files, except the sealed test sets. We did not open those, so their counts come from their reports and README files.

| Set | File | Size | What each record is | Labels |
|---|---|---|---|---|
| Signed notices | `src/lib/seed-data.ts` | 8 notices from 5 issuers; 7 English, 1 Hausa | Title, text, dates, issuer | Current, replaced, expired or withdrawn |
| Fact-check archive, invented | `src/lib/seed-data.ts` | 8 claims with 26 variants (English 10, Pidgin 9, Hausa 5, Yorùbá 1, Igbo 1); a summary for each claim in five languages | Claim, variants, summary, source | All 8 are rated "false" |
| Fact-check archive, invented, AI-drafted (added 11 December 2026) | `src/lib/factchecks-synthetic.ts` | 45 claims with 270 variants (6 each: English 2, Pidgin, Hausa, Yorùbá, Igbo 1 each); a summary for each claim in five languages. Source shown as "Demo Fact Desk, AI-drafted (synthetic)". Not reviewed by an editor or native speaker | Claim, variants, summary, source, slot word lists in `src/lib/claim-slots.ts` | 37 false, 4 misleading, 4 true |
| Fact-check archive, public (real), **switched off** | `src/lib/factchecks-public.ts` | 35 claims with 82 variants (English 69, Pidgin 13); English summary only. Prepared, not loaded: no outlet has given written permission (section 2a) | Claim, variants, summary, outlet, outlet's label, date, link | 21 false, 8 true, 3 misleading, 3 missing context |
| Development matching | `scripts/eval-data.ts` | 58 cases (36 should match, 22 should not); typo copies make 116 | Text, language | Expected fact-check or none |
| Validation | `scripts/eval-sets/validation.jsonl` | 220 (44 per language; 160 should match, 60 should not) | One message | Expected fact-check or none |
| Older held-out test (stale: its totals were known before the matcher changed) | `scripts/eval-sets/test.jsonl` | 220, same layout as validation | Same | Same |
| Final sealed test | `scripts/eval-sets/final.jsonl` | 300 texts; 288 scored (144 should match, 144 should not), 12 unclear ones left out | Same | Same |
| Second sealed test | `scripts/eval-sets/final2.jsonl` | 420 texts; 384 in the main count (192 should match, 192 should not), 36 unclear | Same, plus finer type and accent flag | Same |
| Third sealed test | `scripts/eval-sets/final3.jsonl` | 240 texts, 48 per language (150 should match, covering all 53 fact-checks; 90 should not) | Same as the second | Same |
| Third development set (tuning) | `scripts/eval-sets/dev3.jsonl` | 250 texts, same recipe as the third sealed test | Same | Same |
| Triage | `src/lib/triage-data.ts` | 60 (30 harmful, 30 not) | Text, channel, number of copies | Harmful: believing it could stop someone voting or put them at risk |
| Language detection | `scripts/eval-data.ts` | 30 (6 per language) | Text | Language |
| Dashboard questions | `scripts/eval-data.ts` | 40 development, 12 held-out | Question | Expected chart |
| Social posts | `src/lib/seed-data.ts` | 4 | Invented account and text | None |
| Demo traffic | `src/lib/demo-traffic.ts` | 283 checks on a fresh run, 3 December 2026 | Invented messages sent through the app | None |
| Monitoring samples | `src/lib/monitor/sample.ts` | Not counted | Invented posts | None |
| Organisers' claims | `../data/synthetic/misinformation_claims_synthetic.jsonl` | 300 (195 tagged `en`, 105 tagged `pcm`) | Claim, channel, spread score | 102 false, 80 true, 66 misleading, 52 unverifiable |
| Edited-notice test | made by a program from the signed notices | 4,470 real changes and 1,006 harmless ones | A changed copy of a notice | Changed or harmless |

**Data dictionary for the matching sets** (validation, held-out and sealed tests):

| Field | Meaning |
|---|---|
| `id` | Unique record name, such as `val-en-001` |
| `lang` | Language: `en` English, `pcm` Nigerian Pidgin, `ha` Hausa, `yo` Yorùbá, `ig` Igbo |
| `text` | The message to check |
| `expect` | The fact-check it should match, such as `fc-postponed`, or `null` for none |
| `kind` | How the text was written, for example `paraphrase`, `informal`, `code-switch` (mixed languages), `unaccented`, `negated` (a denial), `related` or `other` |
| `detail`, `accents`, `ambiguous` | Second sealed test only: finer type, Yorùbá with or without tone marks, and unclear cases to leave out. See `scripts/eval-sets/final2.README.md` |

**Label definitions.** A text "should match" when it makes the same claim as the fact-check: same subject, action, place and time. A denial, a question, a related claim or a joke should match nothing.

**Class balance.**

- Validation and held-out: 160 should match, 60 should not. Kinds: 40 each of paraphrase, informal, code-switch and unaccented; 20 each of negated, related and other.
- Final sealed test: an even split, 144 and 144. English, Pidgin, Hausa and Igbo have 48 each; Yorùbá has 96. Kinds: paraphrase 40, informal 42, code-switch 22, unaccented 40, negated 36, related 60, other 48. Source: [evaluation-final.md](evaluation-final.md).
- Second sealed test: an even split, 192 and 192; six groups of 64 (Yorùbá with and without tone marks are separate groups). Source: `scripts/eval-sets/final2.README.md`.
- Third sealed test: 150 should match and 90 should not, 48 per language. Kinds: direct 20, reworded 40, chat 45, noisy 45 (typo, code-switched, short), hard-negative 50, not-in-archive 25, daily chat and true notices 15. Source: `scripts/eval-sets/final3.README.md`.
- Triage: an even split, 30 and 30.
- Organisers' claims: not balanced (see the table).

**Missing data.**

- Among the first 8 fact-checks, only one has Yorùbá and Igbo variants. The 45 added on 11 December have one of each.
- All seed fact-check summaries exist in five languages. The four non-English ones were drafted with AI. For the first 8, native speakers (names withheld) checked them on 10 December 2026 and found them correct. For the 45 added on 11 December, nobody has checked them yet ([language-review.md](language-review.md)).
- Region, gender, age and disability are not recorded in any set.
- The 35 prepared public fact-check summaries are in English only.

## 2a. Public fact-checks (real)

The archive holds **53 invented fact-checks** (8 original and 45 AI-drafted on 11 December 2026). 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but **switched off**: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission. Signed INEC notices stay invented and labelled so.

**The switch.** Each outlet has a licence record in `src/lib/factchecks-public.ts` (`LICENCE`). An outlet's entries load only when both are true:
1. its record says `allowed: true` and holds a written permission (`permission: { date, by }`);
2. the server runs with `TABBAT_PUBLIC_FACTCHECKS=on`.

The setting alone does nothing. Today no outlet has a recorded permission, so nothing loads, even with the setting on. On every start, Tabbat also removes any public entry that is not allowed from its data store. So a server that loaded them before (for example the Railway volume) drops them on its next deploy. Tests check all of this (`tests/factchecks-public.test.ts`).

**Why each outlet is off.**
- **DUBAWA** (dubawa.org). Its Terms of Use (https://dubawa.org/terms-of-use/, read 10 December 2026) allow use "within the lines of reporting and journalism", with clear author and site credit. Other use needs permission from contact@dubawa.org. The terms also forbid "unauthorized creation of an electronic database constituting all or part of Dubawa's intellectual property". A stored archive may be such a database, so we cannot show the licence permits it. The FactCheckHub item was republished by DUBAWA on dubawa.org, so it follows DUBAWA's terms.
- **CDD West Africa** (cddfactcheck.org). It publishes no reuse terms, so we cannot show its licence permits use. Permission not yet given.

**Outlets of the prepared entries.** CDD West Africa's fact-check desk (cddfactcheck.org, 22 items), DUBAWA (dubawa.org, 12 items), and one item by The FactCheckHub that DUBAWA republished (credited to both). Dates run from February 2019 to November 2026.

**What we store for each:** the claim, in our own words; a one or two sentence summary, in our own words; the outlet's verdict mapped to a Tabbat rating, plus the outlet's own label; the outlet's name; the date it published; and the link to the article. If turned on, every answer from these names the outlet and gives the link to the original: the web answer card, WhatsApp, SMS, Telegram and X replies, and the phone apps. USSD answers only check codes and tickets, so it never shows these.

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

**Licence: not given, so switched off.** We store facts (claim, verdict, date) with credit and a link, not their writing. But neither outlet's terms clearly allow a stored archive. **We must ask each outlet for written permission** and record it before turning any of them on. Draft emails to CDD and DUBAWA are in [human-steps.md](human-steps.md); none has been sent.

**Copied-text check (11 December 2026).** We downloaded the 35 articles (33 opened; 2 CDD pages refused our automated request) and compared each stored claim, variant and summary with the article's words. The longest shared run of words was 7 to 10 words, in 7 places. Each was the rumour itself (for example "INEC is still recruiting ad hoc staff for the…") or a short fact ("a Federal High Court in Osogbo"), not the outlet's own writing. No paragraph or sentence of article text is stored. We reworded the one closest match (a 10-word claim version about nomination forms). The file keeps, for each item: our wording of the claim, our one or two sentence summary, the outlet's verdict label, the outlet's name, the date and the link. We do not store the outlet's headline. This is our own check, not legal advice.

**Limits.**
- Some checks are about one polling unit or one event. They say what happened there, not a general rule.
- Rules change. The 2019 item (which finger to use) reflects INEC guidance at the time.
- Verdicts are the outlets'. Tabbat did not check the facts again.
- The matcher is strict. A message must state the same claim to get one of these answers; many rewordings get no answer and go to people.


**Forms for people.** The [kits](kits/README.md) are blank forms. They are not data and not evidence of testing.

## 3. Collection process

- **Sources:** nothing was collected from real people or live platforms. Notices, the 53 invented fact-checks, posts and triage messages were written for the demo by the team, with AI help. Five of the 45 newer fact-checks were written after reading the organisers' claims, to cover their sentence patterns, so matching on the organisers' claims is not a blind test. The 35 prepared public fact-checks (switched off) were read from the outlets' own websites (section 2a).
- **Sampling:** no sampling from a real population. Test texts were written to cover each fact-check, each language and each kind of text listed above.
- **Tools:** AI agents drafted the validation, held-out and sealed test sets. A program in `scripts/` makes the edited-notice cases and the typo copies.
- **Time frame:** the validation, held-out and first sealed sets were drafted on 3 December 2026. The first Tabbat commit is dated 3 December 2026; earlier work was not saved in this repository. Exact drafting dates for the seed data, and how much of it a person or an AI wrote, were not recorded.
- **Who saw what:** the evaluation report says the agent that drafted the validation and held-out sets saw the English claims, but not the matcher, the archive variants or old cases. The second sealed set's writer read only the claims, the English summaries and the first set's README ([final2.README.md](../scripts/eval-sets/final2.README.md)). The third sealed set's writer read only the 53 claims, ratings and English summaries and `final2.README.md`; a different AI run wrote `dev3` ([final3.README.md](../scripts/eval-sets/final3.README.md)). First sealed set: [final.README.md](../scripts/eval-sets/final.README.md).
- **Consent:** not needed, because no real person's data was used.
- **Permissions and licences:** our data is MIT, with the code. The organisers' claims are CC BY 4.0 according to their data pack's README.
- **Labels:**
  - Matching labels follow the claim each text was written for. No independent labelling is recorded.
  - Triage labels: **independent human review has not been done.** An AI check on 3 December 2026 found no label that looked wrong. That is not a human review.
  - Whether an archive answer was "close" on the organisers' claims was judged by us.
  - No native speaker has checked the non-English test text or labels.

## 4. Preprocessing

- **Cleaning:** the app cleans text before comparing it (`src/lib/normalize.ts`): it removes "Forwarded" banners, bold marks, emoji, curly quotes and extra spaces, and reads a date such as 20/02/2027 the same as "20 February 2027".
- **Generated cases:** scripts add typos to development cases and change signed notices in fixed ways.
- **Anonymisation:** not needed for these files, because they are invented. For messages the app receives, partial redaction is described in [safety-and-limitations.md](safety-and-limitations.md), section 3.
- **Aggregation and suppression thresholds:** dashboard groups under 5 are hidden.
- **Tools used:** TypeScript scripts in `scripts/`, run with `npm run eval`.

## 5. Uses

**Use for:** demonstrations, development and tests of this prototype.

**Do not use for:**

- facts about a real election, voter or official;
- training a tool to judge people;
- political targeting;
- claims about how Tabbat performs in real life;
- presenting the demo notices as coming from INEC.

## 6. Distribution

- **Licence:** our data is under [MIT](../LICENSE). The organisers' data keeps its own licence (CC BY 4.0). MIT does not cover the outlets' articles. The prepared public fact-checks only link to them, and are switched off until an outlet gives written permission (section 2a).
- **Access and hosting:** in this repository, in the project's public GitHub fork. Nothing is hosted elsewhere.
- **Versioning:** use the git commit. The sealed sets must not change; their hashes are below.
- **Checksums (SHA-256):**

| File | SHA-256 |
|---|---|
| Validation | `25c6e22f184ddd06fbdd1d3d1e135bfd0437ffb9ef52d9ff733431ec40fe4c34` |
| Final sealed test (from its report) | `3f8fb20d1abc2b5f104f9c287115d76f15a079183dfe61d019d1a7bc3caf26a3` |
| Second sealed test (from its README) | `84ef8708d841230dd6d1cbc1caa1dee67c197c7f0eac771c2c9e90a826e528cd` |
| Third sealed test (sealed in commit `5b54a4b`) | `e755a3a97bdaecbec479d42b4faccf460ba3ea93b9731f1f2cf4c0e01bbe7451` |
| Third development set (at creation) | `250445c52c84bf7a2067f2d4b39d92061d48f40f740e649f952a62d963b2e3d5` |
| Older held-out test (from the evaluation report) | `7ec5e0308f42a9d94f870b2276876ed8ebf2213a12c587a2bd80ed8e57e43e7f` |
| Organisers' claims | `dfa28c6b779bc1d5b53cd55ed9d495e59cd895e945c119b5fb485403ead9881e` |

### Homepage pictures (credits)

These are not data, but they ship in the repository, so their source belongs here. Jhmeel Mikail added them on 11 December 2026 (commit `6e55ffa`, "Refresh public homepage"), with no source or licence recorded.

| File | Shows | Source | Licence |
|---|---|---|---|
| `public/home/basic-phone.jpeg` | A man in a cap reading his phone in a market | **To be confirmed by jhmeel** | **To be confirmed by jhmeel** |
| `public/home/official-notice.jpeg` | A woman and a man in a hi-vis vest reading notices on a wall. The vest and the notices carry a round green seal that looks like INEC's or the national coat of arms | **To be confirmed by jhmeel** | **To be confirmed by jhmeel** |
| `public/home/phone-verification.jpeg` | A hand holding a phone that shows "Verified official notice", with people at desks behind | **To be confirmed by jhmeel** | **To be confirmed by jhmeel** |

The small print in the pictures is not readable text, and the phone screen shows Tabbat's own wording, so they may be AI-generated. We have not confirmed this. If they show real people, the people's consent is also needed. The seal in `official-notice.jpeg` could suggest that INEC is involved; it is not. The question is in [human-steps.md](human-steps.md).

## 7. Maintenance

- **Owner:** the 10x Brains team: Jhmeel Mikail (team lead) and Oluwatobi Olatunji (research, evaluation and languages).
- **Update schedule:** none. After changing the data, run `npm run eval` to rebuild the reports. Never edit a sealed set.
- **How to report errors:** open an issue on the project's public GitHub repository.
- **Retention and deletion:** source files stay in git. Data the running app saves follows the rules in [architecture.md](architecture.md), section 3. `npm run reset` deletes a local copy's data folder.

## 8. Known limitations and biases

- **Language:** English and Pidgin have much more archive text than Hausa, and far more than Yorùbá and Igbo. The app's own wording in those languages was checked by native speakers on 10 December 2026; the test texts were not.
- **Region:** coverage is small and was not measured. Most notices are about Lagos, Kano or the whole country.
- **Gender:** not recorded. One harmful triage example is about women. No fairness test by gender exists.
- **Disability:** not recorded or tested.
- **Synthetic-data artefacts:**
  - Invented text is simpler and cleaner than real messages.
  - The organisers' 105 `pcm` records are in English, and their 300 claims come from 9 sentence patterns ([evaluation-claims.md](evaluation-claims.md)).
  - Harmful triage records have more copies on average (10.6) than harmless ones (2.7). The model uses copies, so this test favours it.
  - Some triage wording repeats archive claims.
  - The first two sealed sets and the older sets were written from the 8 original fact-checks; the third sealed set and `dev3` from all 53. None can show how Tabbat handles a rumour that no fact-check covers beyond holding back. The third sealed set and `dev3` were written by AI from the same claims, so they share a style, and the 45 new fact-checks' variants were written by the same kind of AI: real messages will be harder. No test set covers the 35 prepared public fact-checks (switched off), so matching on those is not measured.
