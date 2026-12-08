# How to review Tabbat's wording

Thank you for helping. Tabbat answers voters in English, Pidgin, Hausa, Yorùbá and Igbo. The English is final. **The other four languages were drafted by an AI tool. No native speaker has checked them yet.** Your corrections decide what voters will read.

Tabbat is a prototype for a hackathon. It uses invented messages, not real ones. It is not an INEC service.

## What you get

One sheet for your language, in two forms. They hold the same rows.

- `sheets/review-<language>.csv` opens in Excel, Google Sheets or LibreOffice. Use this one if you can.
- `sheets/review-<language>.html` prints on A4 paper, for writing by hand.

## Before you start

1. Copy the sheet to a folder of your own, **outside this project**.
2. Fill in the top part. You may write "keep me anonymous" instead of your name. Initials are enough.
3. Once filled, the sheet is private. Do not post it, upload it or send it to a public place.

## What each column means

| Column | What it is |
|---|---|
| Row id | A label the app uses to find the text. Do not change it. |
| Part | Where the text appears: answer, phone menu, fact-check and so on. |
| English meaning | What the text must say. |
| Current wording | The AI draft voters would see today. |
| Draft notes | Questions from the team. They are questions, not facts. |
| **Correct?** | Write yes, no or unsure. |
| **Correction** | If it is wrong or unclear, write the better wording here. Leave it empty if the current wording is fine. |
| **Risk if wrong** | none, low or high. "High" means a voter could be misled. Say why. |
| **Reviewer notes** | Anything else: a dialect issue, a word you are unsure of, a question for us. |

## Rules for corrections

- Keep words in {curly brackets} exactly as they are, such as `{issuer}` or `{date}`. The app fills them in. You may move them within the sentence.
- Keep codes, numbers, dates and times the same as the English.
- Use plain words a first-time voter would understand.
- Never call a message "fake". Tabbat only says what a signature or a published fact-check shows.
- Use the same word each time for "signed", "official", "fact-checker" and "ticket".
- Write tone marks and dots below letters where your language uses them (Yorùbá, Igbo) and hooked letters (Hausa ɓ, ɗ, ƙ).
- Short is better. Many voters read on a basic phone, where 160 characters is one text message.
- If you are not sure, write "unsure" in **Correct?** and explain in **Reviewer notes**. Do not guess.

Some rows are built from other text, such as a sample date or how a code is read aloud. You can still correct them. The team changes those by hand.

## Send it back

Send the filled sheet to the team in a private message, not in a group or public channel. Tell us if you are happy to be named as a reviewer. You do not have to be.

---

## For the team: putting corrections into the app

1. Keep the filled sheet outside the project. **Never commit it.**
2. Look at the changes first. Nothing is written:

   `npx tsx scripts/apply-review.mts /path/outside/project/review-hausa.csv`

   It prints each change as `- old` and `+ new`, and lists every row it skipped and why.
3. If the changes look right, write them:

   `npx tsx scripts/apply-review.mts /path/outside/project/review-hausa.csv --write`

4. Run `npm test`, then make the blank sheets again: `npx tsx docs/kits/make-sheets.mts`.
5. Commit the wording change only. Do not commit the sheet.

What the script does and does not do:

- It reads only the Row id, Current wording and Correction columns. It never reads the reviewer's name or consent answers.
- It skips a correction that drops or adds a `{placeholder}`.
- It skips a row whose wording changed in the app after the sheet was made. Send that row for a new look.
- It skips rows built from other text, and text it cannot find exactly once. Change those by hand.
- After `--write` it loads the app's wording again and checks that every corrected row shows the correction. If not, it puts the files back.
- It does **not** check that a correction is right. Only people can. Where two reviewers disagree, ask a third before changing anything.
- It does **not** mark a language as reviewed. See [language-review.md](../language-review.md) for that.
