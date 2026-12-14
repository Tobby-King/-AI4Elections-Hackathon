# People kits

Blank forms for asking real people about Tabbat. **No one has filled them in. They are not evidence of testing.**

| Who | Use |
|---|---|
| Two team editors | [editor-review.md](editor-review.md): approve or reject the 45 AI-drafted fact-checks in English. `sheets/editor-review.html` to read, `sheets/editor-review.csv` to fill in. |
| Native speakers | [review-instructions.md](review-instructions.md), then one sheet per person: `sheets/review-pidgin`, `-hausa`, `-yoruba` or `-igbo`. `.csv` opens in a spreadsheet; `.html` prints. |
| 5 to 10 voters | [consent.md](consent.md), then [voter-test.md](voter-test.md) |
| Fact-checkers and journalists | [consent.md](consent.md), then [interview.md](interview.md) |
| One team member, alone | [screen-reader-check.md](screen-reader-check.md): a 20-minute VoiceOver/TalkBack check of the live demo. Not a test with blind voters. |
| Finding people | [who-to-contact.md](who-to-contact.md) and [invitations.md](invitations.md) |

## Keep people's answers private

1. **Never commit, upload or post a filled sheet, a consent form, a recording or a contact list.** They hold personal data.
2. Copy the blank form to a locked folder **outside this project** before filling it in.
3. Use a code such as V01, not a name, on result sheets. Keep consent forms apart from results.
4. Before sharing any result, remove names, places and anything that could point to one person.
5. Delete filled forms by the date written on the consent form, or sooner if the person asks.

The `.gitignore` here blocks some file names. It does not block a filled CSV or HTML file saved over a blank one. Run `git status` before every commit.

## Honest results

- Write only what a person really said or did. Leave a box empty rather than guess.
- Report how many people took part, including those who stopped or failed.
- 5 to 10 people can show problems. They cannot show that Tabbat works for all voters.

## After a language review

1. Sheets carry a wording version. If the wording has changed since, those rows need a new look.
2. Where two reviewers disagree, ask a third. Change wording in the app only after that.
3. To put corrections into the app, run `npx tsx scripts/apply-review.mts <filled sheet>`. It shows the changes and writes nothing. Add `--write` to make them. See [review-instructions.md](review-instructions.md).
4. Add a reviewer's name to `docs/language-review.md` only if they agreed to be named.
5. Make the blank sheets again: `npx tsx docs/kits/make-sheets.mts`. To see if they are up to date, add `--check`.

Draft notes in the sheets are questions, not facts. The reviewer decides.
