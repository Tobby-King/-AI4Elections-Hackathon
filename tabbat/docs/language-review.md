# Language review

Voter-facing strings live in `src/lib/i18n.ts` (answers) and `src/lib/channels.ts` (USSD menus). English is final.

**Reviewed on 10 December 2026.** Native speakers (names withheld, at their request) checked every row of the Pidgin, Hausa, Yorùbá and Igbo sheets and found every row correct. They asked for no changes. The filled sheets hold personal data, so they are kept outside this repository. The sheets were made on 8 December; one row added on 9 December (`LABELS.readSource`, the link label under a public fact-check) was checked separately the same day.

**Reviewers: use the [people kits](kits/README.md).** Use them again whenever the wording changes.

Pidgin, Hausa, Yorùbá and Igbo were drafted with AI.

The big answer words (`BIG_WORDS` in `src/lib/i18n.ts`) were drafted on 3 December 2026. They were reviewed on 10 December 2026.

**Fact-check summaries, 3 December 2026.** All 8 seed fact-checks in `src/lib/seed-data.ts` now have a summary in all five languages. The new and corrected wording was an AI draft. It was reviewed on 10 December 2026.

**45 more invented fact-checks, 11 December 2026: AI-drafted, NOT reviewed.** `src/lib/factchecks-synthetic.ts` adds 45 synthetic fact-checks (archive now 53). Their Pidgin, Hausa, Yorùbá and Igbo summaries and their matching phrasings (variants) were written with AI and **no native speaker or editor has checked them**. The "reviewed" ticks in the table below cover only the first 8 seed fact-checks. The answer card names their source as "Demo Fact Desk, AI-drafted", so voters can see this. The automatic tests (same numbers, dates, INEC/BVN/NIN/BVAS, length) pass for all 45; tests cannot check meaning. Words the drafter was unsure of: Yorùbá "awò afinimọ́ni" (magnifying glass) and Igbo "enyo na-eme ka ihe buo ibu" in `fc-braille-guide`; Igbo "aghụghọ" (rigging) in `fc-low-turnout-rigged`; Igbo "mgbachi" (curfew); Igbo "ịkwụsị ọrụ" (strike); Yorùbá "olú-ilé iṣẹ́ wọ́ọ̀dù" (ward headquarters); the Igbo summary of `fc-accreditation-10am` is terse to fit the length limit. Remake the review sheets (`docs/kits/sheets`) before the next review; they do not contain these rows.

**Related-notice context, 13 December 2026: AI-drafted, NOT reviewed.**

- **What was added.** The new strings in `CONTEXT` in `src/lib/i18n.ts` are `heading`, `note` and `short` in Pidgin, Hausa, Yorùbá and Igbo. They go with "Not verified" answers that show the current signed notice on the same topic ([related-notice.md](related-notice.md)).
- **What is not reviewed.** These strings were written with AI, and no native speaker has checked them. The extra topic words in `src/lib/related-notice.ts` and the non-English rows of `scripts/eval-sets/related-dev.jsonl` are not reviewed either.
- **What voters see.** The web card adds "Draft translation, not yet reviewed", in that language, next to the note.
- **Wording to check.** It must never read as "your message is false". Check the Hausa "ba hukunci ba ne", the Yorùbá "kì í ṣe ìdájọ́" and the Igbo "abụghị mkpebi".
- **Review sheets.** The sheets in `docs/kits/sheets` do not contain these rows yet.

**Editor review is not a language review (12 December 2026).** Two team members can approve each of the 45 in English ([kits/editor-review.md](kits/editor-review.md)); an approved one may then give voters a verdict. That check covers the claim, rating and English summary only. **Their Pidgin, Hausa, Yorùbá and Igbo summaries stay AI drafts**, and the answer card and chat reply add "Draft translation, not yet reviewed" (in that language) to the verdict, per fact-check, even though the app's fixed wording in those languages was reviewed. The note goes only when a native speaker has checked that summary and the language is added to the entry's `nativeReviewed` list in `src/lib/factchecks-review.json` by hand.

**Public fact-checks, 9 December 2026.** The 35 real fact-checks in `src/lib/factchecks-public.ts` are switched off for licence reasons (see the datasheet). If turned on, they have **English summaries only**. In other languages the app puts the English summary inside the translated sentence. Their Pidgin claim versions (13) are matching phrasings, not shown to voters, and were not part of the review. The link label `readSource` was reviewed on 10 December 2026.

- Added: 7 Yorùbá, 7 Igbo and 2 Hausa summaries.
- Corrected drafts that left out or changed part of the English meaning: 6 Pidgin, 5 Hausa, 1 Yorùbá and 1 Igbo. The Yorùbá one now writes February as "Oṣù Èrèlè", as the rest of the app does.
- Tests check that each text exists and has the same numbers, dates and times as the English. Tests cannot check that the meaning is right.
- Accented text uses more SMS parts than plain English text of the same length.
- The review sheets in `docs/kits/sheets` were made on 8 December 2026. They lack one later row, `LABELS.readSource`, which was checked separately on 10 December 2026. Remake them before the next review.

## Status

The app reads this status from `src/lib/language-review.ts`. A test checks that this table says the same.

| Language | Answers | USSD menu | Fact-check summaries | Reviewer | Status |
|---|---|---|---|---|---|
| English | ✓ | ✓ | ✓ | team | final |
| Pidgin | ✓ | ✓ | ✓ | anonymous | reviewed |
| Hausa | ✓ | ✓ | ✓ | anonymous | reviewed |
| Yorùbá | ✓ | ✓ | ✓ | anonymous | reviewed |
| Igbo | ✓ | ✓ | ✓ | anonymous | reviewed |

A tick means the text exists. It does not mean the text is correct.

Where voters see it:

- The language pickers on the Check page and the Ask Tabbat page show "AI draft, not yet reviewed" under each language that has not been reviewed. A reviewed language shows "Reviewed by a native speaker".
- The Check page lists the languages and says which ones are still AI drafts.
- The answer card shows "Draft translation, not yet reviewed" (in that language) until the language is reviewed.

## How to review and mark a language as reviewed

1. Send a native speaker the sheet and [instructions](kits/review-instructions.md).
2. Put their corrections into the app with `npx tsx scripts/apply-review.mts <filled sheet>` (dry run), then `--write`.
3. Where two reviewers disagree, ask a third. Only mark a language when reviewers agree on every row.
4. In `src/lib/language-review.ts`, change the language to `{ status: "reviewed", date: "YYYY-MM-DD" }`. You may add `initials: "AB"` (1 to 4 capital letters) if the reviewer agreed. No name, phone or email is needed or allowed.
5. Change the language's row in the table above to `reviewed`, and put the initials, or "anonymous", in the Reviewer column.
6. Run `npm test`. Two older tests check that only English counts as reviewed today; update them in the same change, on purpose.

Marking a language as reviewed changes only the label. It does not prove the wording is right; it records that a person checked it.

Checklist per string: plain words a first-time voter understands; never says "fake"; names the issuer and dates correctly; consistent words for "signed", "official", "fact-checker", "ticket"; tone marks correct (Yorùbá, Igbo); readable on a phone in under 160 characters where possible.

On 3 December 2026 the answer-card labels, SMS, WhatsApp and X replies (`LABELS` in `src/lib/i18n.ts`) were also translated. They were reviewed on 10 December 2026.
