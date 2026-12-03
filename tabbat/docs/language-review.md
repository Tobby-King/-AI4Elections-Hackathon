# Language review

Voter-facing strings live in `src/lib/i18n.ts` (answers) and `src/lib/channels.ts` (USSD menus). English is final.

**Reviewers: use the [people kits](kits/README.md).** The forms are blank; nobody has filled one in yet.

Pidgin, Hausa, Yorùbá and Igbo are first drafts.

The big answer words (`BIG_WORDS` in `src/lib/i18n.ts`) were drafted on 3 December 2026. **Pidgin, Hausa, Yorùbá and Igbo words have not been reviewed.** The answer card says so.

| Language | Answers | USSD menu | Fact-check summaries | Reviewer | Status |
|---|---|---|---|---|---|
| English | ✓ | ✓ | ✓ | team | final |
| Pidgin | ✓ | ✓ | ✓ | | needs review |
| Hausa | ✓ | ✓ | ✓ | | needs review |
| Yorùbá | ✓ | ✓ | partial | | needs review |
| Igbo | ✓ | ✓ | partial | | needs review |

Checklist per string: plain words a first-time voter understands; never says "fake"; names the issuer and dates correctly; consistent words for "signed", "official", "fact-checker", "ticket"; tone marks correct (Yorùbá, Igbo); readable on a basic phone in under 160 characters where possible.
