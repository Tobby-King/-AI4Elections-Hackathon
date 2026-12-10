# Language review

Voter-facing strings live in `src/lib/i18n.ts` (answers) and `src/lib/channels.ts` (USSD menus). English is final.

**Reviewers: use the [people kits](kits/README.md).** The forms are blank; nobody has filled one in yet.

Pidgin, Hausa, Yorùbá and Igbo are first drafts.

The big answer words (`BIG_WORDS` in `src/lib/i18n.ts`) were drafted on 3 December 2026. **Pidgin, Hausa, Yorùbá and Igbo words have not been reviewed.** The answer card says so.

**Fact-check summaries, 3 December 2026.** All 8 seed fact-checks in `src/lib/seed-data.ts` now have a summary in all five languages. The new and corrected wording is an AI draft. **No native speaker has reviewed any of it.** A tick in the table means the text exists, not that it is correct.

**Public fact-checks, 9 December 2026.** The 35 real fact-checks in `src/lib/factchecks-public.ts` have **English summaries only**. In other languages the app puts the English summary inside the translated sentence. Their Pidgin claim versions (13) are AI drafts and have not been reviewed. The new link label `readSource` is an AI draft in Pidgin, Hausa, Yorùbá and Igbo.

- Added: 7 Yorùbá, 7 Igbo and 2 Hausa summaries.
- Corrected drafts that left out or changed part of the English meaning: 6 Pidgin, 5 Hausa, 1 Yorùbá and 1 Igbo. The Yorùbá one now writes February as "Oṣù Èrèlè", as the rest of the app does.
- Tests check that each text exists and has the same numbers, dates and times as the English. Tests cannot check that the meaning is right.
- Accented text uses more SMS parts than plain English text of the same length.
- The review sheets in `docs/kits/sheets` were remade on 8 December 2026 and are up to date.

## Status

The app reads this status from `src/lib/language-review.ts`. A test checks that this table says the same.

| Language | Answers | USSD menu | Fact-check summaries | Reviewer | Status |
|---|---|---|---|---|---|
| English | ✓ | ✓ | ✓ | team | final |
| Pidgin | ✓ | ✓ | ✓ | | AI draft, not yet reviewed |
| Hausa | ✓ | ✓ | ✓ | | AI draft, not yet reviewed |
| Yorùbá | ✓ | ✓ | ✓ | | AI draft, not yet reviewed |
| Igbo | ✓ | ✓ | ✓ | | AI draft, not yet reviewed |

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

Checklist per string: plain words a first-time voter understands; never says "fake"; names the issuer and dates correctly; consistent words for "signed", "official", "fact-checker", "ticket"; tone marks correct (Yorùbá, Igbo); readable on a basic phone in under 160 characters where possible.

On 3 December 2026 the answer-card labels, SMS, WhatsApp and X replies (`LABELS` in `src/lib/i18n.ts`) were also translated. They are **AI drafts that no native speaker has reviewed**.
