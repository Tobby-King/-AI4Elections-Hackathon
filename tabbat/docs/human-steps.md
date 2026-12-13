# Steps only a person can do

Tabbat's documents never sign, approve or "complete" these on anyone's behalf. Each workstream adds its own section. Tick a step only when a named person has done it.

## Loose ends (11 December 2026)

### 1. Sign the safety statement

**Done:** signed by Oluwatobi Olatunji, team representative, on 11 December 2026.

- **Who:** the team representative (team lead or whoever the team names).
- **Where:** [safety-and-limitations.md](safety-and-limitations.md), section 6. Fill in name, role, signature (typed full name is fine) and date in the table, and change "**Not yet signed.**" to "Signed".
- **What you confirm:** the four boxes in section 1 are true of the team's own conduct (no member contacted INEC, IReV or any live electoral system; only synthetic, public or authorised data; nonpartisan; humans decide), and the prototype is not approved for operational electoral deployment.
- **When:** before submission.
- [ ] Done by: ______ on ______

### 2. Ask CDD and DUBAWA for permission to use summaries

The 35 real fact-checks in `src/lib/factchecks-public.ts` stay switched off until an outlet says yes in writing. If one does, record `allowed: true` and `permission: { date, by }` in that outlet's `LICENCE` entry, and keep the email. See [datasheet.md](datasheet.md), section 2a. Nobody has sent these yet.

- **DUBAWA:** contact@dubawa.org (the address their Terms of Use give for permission).
- **CDD West Africa:** the fact-check desk's contact on cddfactcheck.org. We did not find a published address; check their contact page.

Draft (change the bracketed parts; send one per outlet):

> Subject: Permission request: linking to [DUBAWA / CDD] fact-checks in a non-commercial election-information prototype
>
> Dear [DUBAWA / CDD West Africa] team,
>
> We are 10x Brains, a two-person team in the #AI4Elections Hackathon (Rise Networks), Track 1, Information Integrity. Our prototype, Tabbat, helps voters check election messages they receive. When a forwarded message matches a claim a professional fact-checker has already checked, Tabbat points the voter to that fact-check.
>
> We would like to include [13 / 22] of your published fact-checks. For each we would store only: the claim in our own words, a one- or two-sentence summary in our own words, your verdict label, your outlet name, the publication date, and the link to your article. We would not copy article text, headlines, images or any other content. Every answer would name you and link to the original. The list of items is attached.
>
> Tabbat is open source (MIT), non-commercial and nonpartisan. It is a prototype, not used in any real election, and it is not connected to INEC. These items are switched off today and will stay off unless you agree.
>
> May we use them in this way? If yes, please reply with any conditions (for example credit wording or an end date). If no, we will not use them, and we would be grateful for any guidance.
>
> Code and documentation: https://github.com/Tobby-King/-AI4Elections-Hackathon (see `tabbat/docs/datasheet.md`, section 2a).
>
> Thank you,
> [Name], for team 10x Brains
> [Email] · [Phone, optional]

Attach the list: for each item, the link and our one-line summary. `npx tsx -e 'import("./src/lib/factchecks-public.ts").then(m => { for (const f of (m.ALL_PUBLIC_FACTCHECKS ?? m.default.ALL_PUBLIC_FACTCHECKS)) console.log(f.source.name + "\t" + f.source.url + "\t" + f.summary.en) })'` from `tabbat/` prints it; keep only the outlet you are writing to.

- [ ] DUBAWA email sent by: ______ on ______. Reply: ______
- [ ] CDD email sent by: ______ on ______. Reply: ______

### 3. Homepage pictures: source and licence (jhmeel)

Jhmeel added `public/home/basic-phone.jpeg`, `official-notice.jpeg` and `phone-verification.jpeg` on 11 December 2026 with no source recorded. Questions for jhmeel:

1. Where did each picture come from (stock site, AI image tool, own photo)? If AI, which tool, and do its terms allow public use?
2. What is each licence, and does it need a credit line?
3. If any shows real people, do we have their consent?
4. `official-notice.jpeg` shows a round green seal on the vest and the notices that looks like INEC's or the national coat of arms. Can we use a version without it, so the homepage does not suggest INEC is involved?

Then replace "To be confirmed by jhmeel" in [datasheet.md](datasheet.md) ("Homepage pictures (credits)"). If the source or licence cannot be confirmed before submission, consider swapping the pictures.

- [ ] Answered by jhmeel on ______

### 4. Confirm the submission deadline hour and place

The organisers' rules say the package is due 13 December 2026 but give no hour or time zone ([general rules](../../docs/01_technical_briefs/00_general_challenge_rules.md)); the onboarding guide says the organisers will confirm the time. Our team plan works to 12 December, 23:59 WAT, to be safe. Ask the organisers:

1. The exact deadline hour and time zone.
2. The official submission form or portal.
3. Whether our filled-in files in `tabbat/docs/` are accepted in place of `docs/05_templates/` (each template now links to our file).

- [ ] Confirmed by: ______ on ______. Answer: ______

## Demo Day

Prepared 11 December 2026 by the Demo Day workstream. Script: [demo-script.md](demo-script.md). Kit and checklists: [demo-day-kit.md](demo-day-kit.md).

| # | Step | Who | By when | Done |
|---|---|---|---|---|
| 1 | Fill every `{{...}}` placeholder in `demo-script.md` and `judge-qa.md` from the final main (README headline, newest `evaluation-final*.md`, `altered-notice-test.md`). Copy the numbers exactly, worse ones included. **Filled on 12 December by the Final polish workstream** ([numbers used](demo-script.md#numbers-used)); the team still checks them against main on 14 December, and adds the beat 6 "If the review was applied" line if the editor review of the 45 drafts was applied | Team | 14 December | Filled 12 Dec; team check pending |
| 2 | Rehearse the full script, timed, at least twice, on the final live demo. Record each run in the [rehearsal form](demo-kit.md#rehearsal-checklist). Update any "Expected" line that no longer matches | Presenter and teammate (phone B) | 14 December | |
| 3 | **Record the backup clip**: a screen capture of the script's beats 1 to 6 on the final main, about 4 minutes, phone mirrored into the capture. Say "demo key" and "made up" in it. No passwords on screen. Save two offline copies (laptop desktop and USB stick) and play each once with Wi-Fi off | Presenter | 14 December | |
| 4 | Set up the laptop's local copy (Node 22.13+, `npm ci`, `npm run build`, a saved `TABBAT_KEY_ENCRYPTION_KEY`), then run beats 2, 4 and 5 on it **with Wi-Fi off** and note the result here | Presenter | 14 December | |
| 5 | Phone A: install TestFlight build 202612091912 (or the Android test APK), confirm WhatsApp **Share** to Tabbat works, and test `/registry` **Verify** in airplane mode in the phone's browser | Presenter | 14 December | |
| 6 | Phone B: a teammate's WhatsApp with the altered notice ready to send on cue | Teammate | Demo Day | |
| 7 | Morning of: run the [morning-of checklist](demo-day-kit.md#morning-of-checklist) | Presenter | Demo Day | |
| 8 | Optional: re-cut the 3-minute submission video only if the headline numbers changed (plan task 23). Keep the current video if they did not | Team | Before the deadline, if needed | |

## Security (11 December 2026)

Nothing here is needed for the public demo. These are for any real use, and for showing the new controls on a local copy.

### 1. Decide the production settings

- **Who:** the team lead, with whoever would run a pilot.
- **What:** keep `TABBAT_TWO_PERSON_RULE` on (it is on by default when `NODE_ENV=production`) and set `TABBAT_REQUIRE_2FA=true` for any copy with real staff. Each issuer needs at least two signer accounts held by two different people, and the fact-check desk needs at least two approvers, or nothing can be published. Only an admin can make accounts, so the admin must check that two accounts are not the same person.
- [ ] Done by: ______ on ______

### 2. Try the two-person rule and two-step sign-in by hand

- **Who:** any teammate, on a local copy. The steps are in [security-check.md](security-check.md#added-on-11-december-2026). It needs a phone with an authenticator app.
- **What to note:** whether the pages are clear enough (the review page says "Propose for approval" and "Approve proposal"; the issuer page has a "Waiting for a second person" list; `/account` sets up two-step sign-in). We tested the server code, not the pages with a person.
- [ ] Done by: ______ on ______

### 3. Check the name list with native speakers

- **Who:** the language reviewers, if they agree.
- **What:** read the name lists and the "left out because they are also words" list in `src/lib/names.ts`, and the misses in [name-redaction.md](name-redaction.md). Add common names we missed; flag any listed name that is also an everyday word in their language.
- [ ] Done by: ______ on ______

## Adoption and user test

Prepared 11 December 2026 by the Adoption & feasibility workstream. Nothing below has happened yet. Do not mark a step done until it has.

| # | Step | Who | By when | Done |
|---|---|---|---|---|
| 1 | **Run the 15-minute user test** with 5 to 8 people, at least one a fact-checker or journalist: [kits/user-test.md](kits/user-test.md). Copy the sheet outside the project first. Then write the group summary, failures included, in `docs/user-test-results.md` | Team | Before Demo Day if possible | |
| 2 | **Send the letter-of-interest request** below to one civil-society situation room or newsroom the team already knows. Check first that `/onboard` is live on the demo. Record only "sent", "replied yes", "replied no" or "no reply" here, never the person's name or address | Team lead | 12 December | |
| 3 | If anyone replies yes, ask for their written letter on letterhead and keep it outside the repo. Mention it in the PR or docs only with their written permission | Team lead | When it arrives | |

### Draft: letter-of-interest request (edit before sending)

> Dear [name],
>
> We are 10x Brains, a team in the #AI4Elections Hackathon 2026. We built Tabbat, a free, nonpartisan tool that lets voters check whether an election message really came from the organisation it names. An organisation signs its own notices with a digital key; each notice gets a short check code that anyone can verify on the web (SMS and USSD are simulated in the prototype so far), and edited copies are caught. It does not need INEC: any trusted organisation, such as yours, can sign its own statements. You can try the whole flow in under a minute at https://tabbat-production.up.railway.app/onboard (a sandbox; nothing is saved). We are not asking for money or a commitment. We are asking whether you would write a short, non-binding letter saying you would consider piloting signed notices for your own statements in a future election, and what would stop you. Your answer, even a no, will shape what we build. Tabbat is a hackathon prototype, not an INEC service, and no party or campaign may use it.
>
> With thanks,
> [your name], for 10x Brains

## Offline phones (11 December 2026)

Prepared by the Offline phones workstream. The iPhone and Android apps can now check messages with no connection, against the last signed list that passed every check on the phone. The code is tested (see the PR), but **no new build has been uploaded or installed**. The builds on phones today (TestFlight 202612091912 and the APK on the android-test-build release) do not have it. Do not mark a step done until it has happened.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | **iPhone:** after the PR is merged, archive and upload a new TestFlight build (`ios/tools/upload-testflight.sh`, Admin key), then install it on phone A | Tobi | |
| 2 | **Android:** build a signed release APK with your own key (`./gradlew assembleRelease -Ptabbat.keystore=…`), check its fingerprint, attach it to the release, then install it on the Android phone | Tobi | |
| 3 | **Test on each real phone before Demo Day:** open the app online once (Home saves the list), switch to airplane mode, and check the altered notice and `TB-K4Z3`. Expect **Altered.** with the changed words and **Compare the words.**, each with "No connection. Checked against the signed list saved on …". Note anything that differs. Nobody has tried this on a real phone; it was tested only in the iOS simulator's unit tests and an Android emulator | Any teammate | |
| 4 | Only after step 3 passes: use the beat 3 offline option in [demo-day-kit.md](demo-day-kit.md), and update `ios/README.md` with the new TestFlight build number | Tobi | |

## Matching workstream (11 December 2026)

Prepared by the Matching workstream. The archive grew from 8 to 53 invented fact-checks; the 45 new ones (`src/lib/factchecks-synthetic.ts`) and all their Pidgin, Hausa, Yorùbá and Igbo text were drafted by AI and **nobody has reviewed them**. The app labels their source "Demo Fact Desk, AI-drafted (synthetic)". Do not mark a step done until it has happened.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | **Editor check of the 45 new fact-checks** (about an hour): follow [kits/editor-review.md](kits/editor-review.md). Open `docs/kits/sheets/editor-review.html`, tick the four checks per card (nonpartisan, invented, rating fits summary, harmless if wrong), fill `editor-review.csv` (`id, decision, editor, approver, note`), then `npx tsx scripts/apply-editor-review.mts --csv <file>` and `npm test`, and commit `src/lib/factchecks-review.json` in a PR. The code refuses the same person as editor and approver. **Until this is done, none of the 45 gives voters a verdict** (`isUnreviewedDraft`); rejected or empty rows stay drafts. This is an English check only: approved entries still say "Draft translation, not yet reviewed" in Pidgin, Hausa, Yorùbá and Igbo until step 2 | Two team members (Tobi and jhmeel), each approving the other's half | |
| 2 | **Native-speaker check** of the 45 new fact-checks' summaries and variants in Pidgin, Hausa, Yorùbá and Igbo. Make fresh sheets with `npx tsx docs/kits/make-sheets.mts` (they now include the 45), follow [kits/review-instructions.md](kits/review-instructions.md), then apply corrections with `scripts/apply-review.mts`. Words the drafter was unsure of are listed in [language-review.md](language-review.md). After changes to variants, run `npx tsx scripts/dev-match.mts` and `npm test`; do **not** re-run the sealed sets | One native speaker per language | |
| 3 | If an outlet's permission would help, send the CDD / DUBAWA request already drafted in "Loose ends", step 2, above. Nothing in this workstream needs it; the public fact-checks stay switched off until written permission arrives | Tobi | |
| 4 | **A fourth test set written by people, not AI.** The third sealed set and the tuning set were both AI-written, and two slot rules were changed after its run. A clean check needs 100 to 200 messages written by people who have not seen the code or the archive variants: ask them to write how they would forward each of the 53 claims (and some denials and questions) in their own language. Save it as `scripts/eval-sets/final5.jsonl` with a `.meta.json` seal like `final4`, commit both, and add `final5` to the allowed list in `scripts/eval-final.mts` before running it once | Native speakers recruited by the team | |

## Visible security (12 December 2026)

Prepared by the Visible security workstream. Nothing here was done for you.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | After the PR is merged and Railway redeploys, open `/transparency` on the hosted demo, expand **How staff safety works**, and check that the four pictures load and the line reads "Two-person rule: **on** · Two-step sign-in: available, not required · Staff sign-in: closed (public demo)". If the rule shows "off", the hosted demo is not running with `NODE_ENV=production`: note it, and do not change Railway settings during judging | Any teammate | |
| 2 | Optional, for Demo Day's longer slot: show the two-person rule live on the laptop copy (commands in [security-check.md](security-check.md#added-on-11-december-2026)), or show the pictures in [screenshots/README.md](screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) | Presenter | |

## Altered-notice accuracy (12 December 2026)

The text rules now let common forwarding artefacts through (see [altered-notice-sealed.md](altered-notice-sealed.md)). These steps need a person. None is done.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | Native speakers read the 9 notices written for the new test (`scripts/eval-sets/altered-notices.json`: 2 Yorùbá, 2 Igbo, 2 Pidgin, 1 Hausa, 2 English) and the Hausa, Yorùbá and Igbo day names in `src/lib/normalize.ts` (`OTHER_DAYS`). Note any wrong word; do not edit the sealed files | Yorùbá, Igbo, Hausa and Pidgin speakers | |
| 2 | Build and run the iPhone tests (`TabbatTests`) and the Android unit tests with the rebuilt `ios/Shared/phone-rules.js`. Only a JavaScript check of the bundle was run here (no Xcode or Gradle run) | App owner | |
| 3 | Decide whether the phone apps should also compare notices that do not share the fingerprint (the server's `looseKey` step in `verify`). Today phones do not confirm copies that differ only in tone marks, Hausa date or phone-number format; the server does. This needs a small change in `Registry.swift` and `Registry.kt` | App owner | |
| 4 | Agree the policy: lines like "As received" and "Forwarded from <channel>", the sender and time of a copied chat, and "Sent from my iPhone" are set aside; a sender or channel name with words like "fake", "old" or "not" is not. Leaving out every tone mark is accepted | Team lead | |

## Triage (12 December 2026)

Prepared by the Triage workstream. The ranker was changed and scored once on a new sealed set ([evaluation-triage.md](evaluation-triage.md)). Nothing here was done for you.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | **Native-speaker check of the triage sets.** `scripts/eval-sets/triage-dev.jsonl` (280) and `triage-sealed.jsonl` (440) are AI-drafted. A speaker of each language reads its rows and marks any that are not natural or whose `harmful` label is wrong under `triage-labelling-guide.md`. Do not edit the sealed file: list problems in a separate note, so the hash stays valid. | Pidgin, Hausa, Yorùbá, Igbo speakers | No |
| 2 | **Check the 10 new triage reasons** in `src/lib/i18n.ts` (the block marked "two-stage ranker"). They are AI-drafted. | Same speakers | No |
| 3 | **Time real reviewers.** Reading time in the report is simulated (30 s a message). Ask two fact-checkers to work a shuffled queue of about 100 messages in Tabbat's order and in random order, and time them. | Fact-checking partner | No |
| 4 | **A triage set written by people.** Both triage sets were written by AI from one guide, so they share a style. A set written by fact-checkers from real (anonymised) tip-line patterns would be a stronger test. | Fact-checking partner | No |
| 5 | **Done on 12 Dec (PR #22):** `npm run eval:claims` was re-run, and `evaluation-claims.md` now shows the new ranker tying the keyword list (136 reads each). `scripts/eval-triage-organisers.mts` gives the new figure (137, keyword list 137). | Matching workstream | Yes |

## Doc fixes and video script (13 December 2026)

| # | Step | Who | Done |
|---|---|---|---|
| 1 | **Re-record the submission video on the current build** with [demo-video-script-v2.md](demo-video-script-v2.md) (3:00 or less, subtitles from its .srt block). Record on the live demo after the last merge has deployed. Upload it as a new release asset; **keep the 9 December video and its release as the backup**, and change the README video link only after the new file plays from GitHub. If there is no time before the deadline, submit the 9 December video. | Team lead | No |

## Related notice on "Not verified" answers (13 December 2026)

Prepared by the Related notice workstream. A "Not verified" answer may now show the current signed notice on the same topic, as context ([related-notice.md](related-notice.md)). Nothing here was done for you.

| # | Step | Who | Done |
|---|---|---|---|
| 1 | **Native-speaker check of the new strings.** `CONTEXT` in `src/lib/i18n.ts` (heading, note, short line) in Pidgin, Hausa, Yorùbá and Igbo is AI-drafted. Each must say plainly that this is *not* a verdict and does *not* call the message false. Then mark them reviewed in [language-review.md](language-review.md). | A speaker of each language | No |
| 2 | **Check the topic words and the dev set.** The extra words in `src/lib/related-notice.ts` (date, open/close, collect, moved, local, other-election lists) and the 40 non-English rows of `scripts/eval-sets/related-dev.jsonl` are AI-drafted. | Same speakers | No |
| 3 | **Re-judge the 77 shown dev cases.** Run `npx tsx scripts/eval-related.mts --list --set=dev3.jsonl,dev4.jsonl,validation.jsonl,triage-dev.jsonl` and mark each SHOWN line on topic or not. The 71/77 in the doc were judged by an AI assistant. | A fact-checker | No |
| 4 | **Decide the local-claim policy.** Today a claim about one town that is not a state (e.g. "cancelled in Nnewi") can still get the national date notice (5 of 77 dev cases). Choose: keep it (labelled as context), or show nothing for any named place. | Team | No |
| 5 | **Phone apps.** `/api/verify` returns `context`, but the iOS and Android answer cards do not show it yet. Add a card under "Not verified" with the same heading and note, then build and test in Xcode and Gradle. | iOS/Android owner | No |
| 6 | **Demo rehearsal.** In beat 5 of [demo-script.md](demo-script.md), type the "postponed" rumour on the hosted demo after redeploy. Check that the context card appears with a **Current** pill, and that the SMS reply on `/phone` ends with the context line. | Presenter | No |
