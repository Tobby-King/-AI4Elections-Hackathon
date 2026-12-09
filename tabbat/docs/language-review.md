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
- The review sheets in `docs/kits/sheets` were made before this change. Make them again before sending them to a reviewer.

| Language | Answers | USSD menu | Fact-check summaries | Reviewer | Status |
|---|---|---|---|---|---|
| English | ✓ | ✓ | ✓ | team | final |
| Pidgin | ✓ | ✓ | ✓ | | needs review |
| Hausa | ✓ | ✓ | ✓ | | needs review |
| Yorùbá | ✓ | ✓ | ✓ | | needs review |
| Igbo | ✓ | ✓ | ✓ | | needs review |

Checklist per string: plain words a first-time voter understands; never says "fake"; names the issuer and dates correctly; consistent words for "signed", "official", "fact-checker", "ticket"; tone marks correct (Yorùbá, Igbo); readable on a basic phone in under 160 characters where possible.

On 3 December 2026 the answer-card labels, SMS, WhatsApp and X replies (`LABELS` in `src/lib/i18n.ts`) were also translated. They are **AI drafts that no native speaker has reviewed**.
