# Editor review of the 45 AI-drafted fact-checks

`src/lib/factchecks-synthetic.ts` holds 45 invented fact-checks written with AI on 11 December 2026. Until two people approve one, the app can match it but **never shows it to a voter as a verdict** (`isUnreviewedDraft`). This kit lets two team members review all 45 in about an hour and apply the result safely.

This is an **English editor check**. It is not a native-speaker review. The Pidgin, Hausa, Yorùbá and Igbo summaries of an approved entry stay AI drafts: the answer card and the chat reply say "Draft translation, not yet reviewed" (in that language) until a native speaker has checked them. That is a separate step ([review-instructions.md](review-instructions.md), [../language-review.md](../language-review.md)).

## The rule the code enforces

- An entry gives verdicts only if its record in `src/lib/factchecks-review.json` says `"approved"` and names an **editor** and a **different approver** (`src/lib/editor-review.ts`). Its `reviewerId` then becomes `team-review:<editor>+<approver>`, and its source line reads "Demo Fact Desk, AI-drafted, checked by two team editors".
- Rejected, empty, the same name twice (any capitals), a missing name or a bad date: it stays an unreviewed draft.
- The record keeps a fingerprint of the claim, rating and English summary. If anyone edits those later, the approval stops counting and a test fails until the entry is reviewed again.
- Nothing is approved by a script. The apply script only copies what two people wrote in the CSV.

## How to review the 45 in about an hour

You need two people: here, Tobi and jhmeel. Use first names or GitHub handles; they appear in the public repo. Never an email or phone number.

1. **Get the sheet (2 min).** From `tabbat/`, run `npx tsx scripts/editor-review-sheet.mts --check`. If it says "out of date", run it without `--check`. Open `docs/kits/sheets/editor-review.html` on a phone or laptop (or print it). Copy `docs/kits/sheets/editor-review.csv` somewhere you both can edit, such as a shared spreadsheet.
2. **Split the work (1 min).** Tobi is editor for cards 1 to 23 and jhmeel approves them; jhmeel is editor for 24 to 45 and Tobi approves them.
3. **Editor pass (about 30 min, both in parallel, about 1.5 min per card).** Read the claim, the rating badge and the English summary. Tick the four checks on the card:
   - **Nonpartisan?** No party, candidate or side is favoured, named or attacked.
   - **Invented?** No real person, event or place presented as real. Generic places ("a polling unit", "a ward") are fine. INEC as the commission is fine; a made-up INEC quote is not.
   - **Rating fits the summary?** The summary really supports false / misleading / missing context / true.
   - **Harmless if wrong?** If a voter acted on it and it were wrong, nobody would lose their vote, money or safety.

   All four yes: write `approved`. Any no or unsure: write `rejected` and a short `note` (what is wrong). Fill `editor` with your name. Leave `approver` empty for now. The other-language summaries and sample forwards are folded away; you do not need to open them.
4. **Approver pass (about 20 min).** Go through the other person's rows. Read the card. If you agree, write your name in `approver`. If you disagree with an "approved", change it to `rejected` and say why in `note`. If you are unsure, clear the whole row: it stays a draft, which is safe.
5. **Apply (5 min).** Download the sheet as CSV (columns exactly `id,decision,editor,approver,note`) and, from `tabbat/`:

   ```sh
   npx tsx scripts/apply-editor-review.mts --csv ~/Downloads/editor-review.csv --dry-run
   npx tsx scripts/apply-editor-review.mts --csv ~/Downloads/editor-review.csv
   npm test
   ```

   Any problem (unknown id, the same person twice, a missing name, a decision other than approved/rejected, an id twice) is listed with its line number, and nothing is written. Fix the CSV and run it again. Add `--date YYYY-MM-DD` if the review was not today (Lagos time). Running it again later only changes the rows you filled in; other records stay.
6. **Commit (5 min).** Commit only `src/lib/factchecks-review.json` on a branch and open a PR. Do not commit the filled CSV unless you are happy for it to be public. Tell the coordinator how many were approved: the voter-facing numbers in the evaluation docs belong to the Matching workstream and change once approved entries give verdicts. Do not re-run the sealed test sets.

After the PR is merged and deployed, the live demo picks up the change on its next start: stored copies of the 45 take their review status from the file (both ways), and the audit log records "applied the team's editor review".

## Rejected entries

A rejected entry stays a draft (no verdict) and keeps its note in the file, so the problem is on record. To fix one, edit its claim, rating or summary in `src/lib/factchecks-synthetic.ts` in a PR, make the sheet again, and review it again (a new editor and approver row). Do not delete an entry without telling the Matching workstream: it changes the archive the evaluations were run on.

## Native speakers, later

When a native speaker has checked an approved entry's summary in their language (step 2 of the Matching workstream in [../human-steps.md](../human-steps.md)), add that language to the record by hand, for example `"nativeReviewed": ["ha"]`, and run `npm test`. Only then does the "Draft translation, not yet reviewed" note go away for that entry in that language. The apply script never sets this.
