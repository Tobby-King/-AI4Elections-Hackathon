# Demo Day live script (3 to 5 minutes)

> **WARNING: the demo is invented. 20 February 2027 is NOT the real election date.** Say this out loud at the start. Tabbat is a prototype with invented data. It is not an INEC service, and INEC has not endorsed it.

Rewritten 11 December 2026 for Demo Day (15 to 16 December). Every sample input and expected output below was checked again on 12 December 2026 against the live demo (https://tabbat-production.up.railway.app, deployed from main with every sprint change merged, up to `eff8f1e`), by sending the same text to `/api/verify` and `/api/phone`. Links, setup, the failure plan and the morning-of checklist are in the [Demo Day kit](demo-day-kit.md). Answers to judges' questions are in [judge-qa.md](judge-qa.md).

**The numbers in beat 6 are filled in** from the result files of the sealed tests, each run once ([where each comes from](#numbers-used)). Do not round them up and do not quote others from memory.

**The 45 AI-drafted fact-checks give no verdict until two team members approve them** ([editor review kit](kits/editor-review.md)). That review is a human step that may happen before Demo Day. The script below works either way: beats 2 to 5 use only signed notices and the 8 reviewed fact-checks. The one place where the answer depends on the review is marked "**If the review was applied**".

**Rehearse the whole run, timed, on the final version of main.** If the matcher changes, the **Pidgin rumour** or **New rumour** answers below may change too. Check them in rehearsal and update this page.

## The story in one line

A changed election notice arrives on WhatsApp. Tabbat proves it was changed, shows the exact words, does the proof on the phone itself, answers a Hausa speaker on a basic phone, and hands anything it cannot prove to a person instead of guessing.

## What runs where

| Screen | What it shows | Notes |
|---|---|---|
| Laptop, browser tab 1 | Live demo `/check` | Public demo mode: no sign-in needed |
| Laptop, browser tab 2 | Live demo `/phone` | The basic-phone simulator (SMS and USSD) |
| Laptop, browser tab 3 | Live demo `/transparency` | For the close |
| Phone A (presenter's), mirrored to the projector | WhatsApp, the Tabbat app, and a browser tab on the live demo's `/registry` | iPhone with TestFlight build 202612091912, or Android with the [test APK](../android/README.md) |
| Phone B (a teammate's) | WhatsApp only | Sends the altered notice to phone A on cue |

**The WhatsApp part is staged with two ordinary WhatsApp accounts.** Tabbat's own WhatsApp bot is built (`/api/whatsapp`) but is **not connected** on the live demo (`/api/channels` reports `"whatsapp": {"ready": false}`), and it has never been tested with a real WhatsApp account. So the notice travels between two team phones on ordinary WhatsApp, and phone A passes it to the Tabbat app with the system **Share** menu. Say this plainly if anyone asks. Do not say "our WhatsApp bot answered".

## Text to have ready

**The altered notice** (phone B sends it on WhatsApp; it is the same text the **Date changed** button on `/check` sends):

```
Forwarded many times
INEC notice: The Presidential and National Assembly elections will hold on Saturday, 27 February 2027. Polling units open at 8:30am and close at 2:30pm. Voters must present their Permanent Voter Card (PVC). Any voter on the queue by 2:30pm will be allowed to vote. Please share to warn others.
```

The signed original says **20** February. The fake says **27** and adds the last sentence.

**Check code:** `TB-K4Z3` (the signed election notice). On the USSD screen type it as `TBK4Z3`.

## Run order (target 4:30, hard stop 5:00)

Each beat names the rubric criterion it serves. Weights: technical 25%, electoral relevance 20%, security, privacy and responsible AI 20%, inclusion and multilingual 15%, scalability and feasibility 15%, demonstration and documentation 5%. The full map is under [Rubric map](#rubric-map).

### 0:00 to 0:20. Open

- **Do:** laptop on the live home page. Point at the demo bar ("Demo. Made-up data, dates too. Not INEC.").
- **Say:** "Everything you will see is made up, even the election date. Tabbat is not an INEC service. It answers one question: did this election message really come from the body it names?"

### 0:20 to 0:45. Beat 1: an altered notice arrives on WhatsApp

- **Do:** on cue, phone B sends the altered notice to phone A on WhatsApp. Phone A is mirrored. Let the message land.
- **Expected:** an ordinary WhatsApp message that looks like an INEC notice, marked "Forwarded many times".
- **Say:** "This is how it reaches a voter: forwarded many times, looks official, date changed. A week before polling day, this kind of message moves faster than any correction."
- **Rubric:** electoral relevance (a real voting-logistics threat).

### 0:45 to 1:25. Beat 2: Tabbat says *altered* and shows the changed words

- **Do:** laptop, live `/check`. Say "I'll paste exactly what arrived." Press the **Date changed** sample button (it sends the same text). Point at the diff.
- **Expected:**
  - Big answer **Altered official message** (red), issuer **INEC Headquarters (demo key)**, check code **TB-K4Z3**.
  - Body: "This looks like a message from INEC Headquarters, but words have been changed. Compare it with the original below. Do not act on the changed version."
  - Word diff: **20** struck out, **27** added, and "Please share to warn others." added.
  - Trace (if opened): fingerprint lookup "no exact match", near-duplicate "closest TB-K4Z3", word diff.
- **Say:** "Tabbat found the signed notice this was copied from, and shows the exact words that were changed. No AI decided this. The issuer signed the original with a digital signature, and any changed word breaks it."
- **Rubric:** technical functionality and innovation (signed provenance plus word-level diff); responsible AI ("official" comes from maths, not a model).

### 1:25 to 2:15. Beat 3: the same check on the phone, proved on the phone

- **Do, part 1 (online):** phone A, in WhatsApp, long-press the message.
  - iPhone: **Forward** → share icon → **Tabbat** → **Check**.
  - Android: **Share** → **Check with Tabbat** → **Check**.
- **Expected:** **Altered.** with the changed words (20 struck, 27 added), and the line **"The notice below was checked on this phone"**.
- **Say:** "The phone does not trust the server's word. It downloads the signed list and checks every signature itself before it shows the original."
- **Do, part 2 (network off):** switch phone A to **airplane mode**. Open the browser tab already loaded on the live `/registry`. Press **Verify**. Then turn on **Simulate tampering** and press **Verify** again.
- **Expected:** the result reads **Chain intact**. With tampering on, the election notice's entry is edited in the phone's memory from 20 to 27 February, the same edit as the fake, and the result reads **Chain broken**, naming the entry that failed. If the result adds "This browser cannot check signatures", the phone browser lacks Ed25519: say so, and repeat on the laptop's Chrome.
- **Say:** "The network is off now. Every hash and signature in the public list is being re-checked on this phone. Now make the forger's edit, 20 to 27 February, inside the signed list itself, and the chain breaks."
- **Honest limit, say it if asked:** the app builds installed on 11 December download the signed list at check time and keep no copy, so their message check needs a connection. Newer builds keep a checked copy and can check messages offline (see the beat 3 note in [demo-day-kit.md](demo-day-kit.md)); say "the app works offline" only if that build is installed on the phone you are holding and you tested it that morning.
- **Rubric:** security, privacy and responsible AI (a fake server cannot fool the phone); scalability and feasibility (verification cost sits on the user's device, not our server).

### 2:15 to 2:50. Beat 4: a Hausa speaker checks it by USSD

- **Do:** turn airplane mode off on phone A. Laptop, live `/phone`. Choose **Channel: USSD**, **Language: Hausa**. Type `*347*82#` and press the green call key (or press call with an empty box). Press `1` and call. Type `TBK4Z3` with the laptop keyboard and call.
- **Expected screens:**
  1. "Tabbat binciken zaɓe / 1. Duba lamba / 2. Matsayin tikiti / 3. Harshe"
  2. "Shigar da lambar dubawa a ƙarshen saƙon (misali TB7K3Q):"
  3. "✅ Saƙo na gaske da aka sanya wa hannu: INEC HQ, TB-K4Z3. Kwatanta saƙon da kuka karɓa da wanda aka sanya wa hannu: “INEC notice: The Presidential and National Assembly elect…”"
- **Say:** "Many voters have a basic phone, not a smartphone. Here a Hausa speaker types the code at the bottom of the message. USSD tells them which notice is really signed, in Hausa, so they can compare. This is a simulator today. USSD and SMS are built, but not connected to a real phone network."
- **Optional, +15 s (SMS in Pidgin):** switch **Channel: SMS**, **Language: Pidgin**, paste the altered notice, send. Expected: "⛔ Dem don change this official message. E be like message from INEC Headquarters, but person don change some words. Check the original wey dey below. No follow the one wey dem change. TB-K4Z3".
- **Rubric:** inclusion and multilingual (five languages, basic phones, reviewed wording).

### 2:50 to 3:35. Beat 5: an unsigned rumour is matched, or Tabbat abstains and opens a ticket

- **Do:** laptop, live `/check`. Press **Pidgin rumour**.
- **Expected:** **Fact-checkers don check this matter**. "Daily Ledger Fact Desk check this claim for 6 November 2026, dem talk say e be lie. INEC never change the date…". The fact-check desk is invented and labelled "(synthetic)". This is one of the 8 reviewed fact-checks (`fc-postponed`), so the answer is the same whether or not the review of the 45 drafts was applied. (The **Hausa rumour** button now gets the same fact-check in Hausa; on 9 December it did not.)
- **Say:** "This rumour has no signature to check. But a person already fact-checked the same claim, so Tabbat points to their answer, in Pidgin."
- **Do:** press **New rumour** (polling units in Surulere moved to the LGA secretariat).
- **Expected:** **Not verified, sent to fact-checkers**, "It names INEC but carries no matching signature", a ticket `TQ-` plus 4 characters (it changes per deployment; repeats of the same message join the same ticket). In the trace: "claim match (tfidf): best … not the same claim", then "abstain: no archived claim clearly says the same thing, Tabbat will not guess", then "queued for fact-checkers" with a risk score. The triage reasons under the ticket include "says the voting date, time or place has changed".
- **Say:** "Here Tabbat is not sure, so it does not guess. A person gets the message. The voter gets a ticket and can follow it by SMS or USSD. Only a signed-in person can publish a verdict."
- **Do (the "postponed" rumour):** type `INEC has postponed the election, stay at home` and press **Check**.
- **Expected:** **Not verified, sent to fact-checkers** with a ticket, as before. Below it is a section headed **What the signed registry currently says on this topic**, with the note "This does not say your message is false. Here is the official notice we hold on the same subject." Under the note is the signed card *Date of the 2027 general elections* (INEC HQ, demo key), with its `TB-` code, a **Current** pill and its dates. The same works in Hausa (`INEC ta dage zabe, ku zauna a gida`). By SMS on `/phone`, the reply ends "Context, not a verdict on your message: INEC HQ signed notice TB-… on this topic … Send TB-… to read it."
- **Say:** "No fact-check matches this, so Tabbat still gives no verdict. But the voter isn't left with nothing. They see the official notice on the same subject, and it says so plainly: this does not call your message false."
- **Optional, only if asked about the 45 AI-drafted fact-checks:** type `You must pay a fee to collect your PVC.` and press **Check**.
  - **If the review was not applied (as on 12 December):** **Not verified, sent to fact-checkers** with a ticket. The trace says "unreviewed draft: matches “You must pay a fee to collect your PVC.”, an AI-drafted entry no person has reviewed: not a verdict, sent to a fact-checker". Say: "Tabbat found the matching fact-check, but no person has approved it yet, so the voter gets no verdict."
  - **If the review was applied and `fc-pvc-fee` was approved:** **Matches a published fact-check**: "Demo Fact Desk, AI-drafted, checked by two team editors checked this claim on … and rated it false." Check this in rehearsal; if `fc-pvc-fee` was not approved, the first answer still holds.
- **Rubric:** responsible AI (calibrated abstention, humans decide); electoral relevance (fact-checker workflow).

### 3:35 to 4:30. Beat 6: close on the numbers

- **Do:** laptop, live `/transparency`. Point at the matching results and the weak spots.
- **Say:** "Every number here comes from a test set we sealed before tuning and scored once. The test texts are invented, most of them written by AI, so real messages will do worse. Altered notices: on a new sealed set, none of 717 tampered copies was called official, and 1.3% of harmless forwarded copies were wrongly called altered. Before this week's fix, 42% of them were not recognised as official. Matching rumours to fact-checks: on 240 sealed texts the matcher found 68% of known claims, and 98% of its answers were right. But 45 of our fact-checks were drafted by AI, and voters get no verdict from them until two people approve them. So on our last sealed test voters were shown 6 verdicts in 320 texts. All 6 were right, and every other text went to a person. Triage: a reviewer finds 80% of harmful messages after 188 reads, against 331 with a 7-word English keyword list. That list does about as well as random order on this set, so it is a low bar, and on the organisers' English claims we only tie it. The app's wording was checked by native speakers; the new fact-checks' translations were not. All of this, including the weak spots, is on this public page and in the repo."
- **If the review was applied:** add "Since then, N of the 45 drafts were approved by two editors, so voters now get verdicts from those too. We have not re-scored the sealed test, because it may be scored only once." (N from `src/lib/factchecks-review.json`.)
- **Final line:** "Tabbat does not decide what is true. It proves what was signed and hands everything else to people. It follows claims, not parties or people. Thank you."
- **Rubric:** demonstration and documentation; technical (measured, sealed results); responsible AI (limits stated).

## If the slot is longer than 5 minutes

Only if the run above is rehearsed under 4:30. On the **local copy** (staff pages are closed on the live demo), show the fact-checker publishing an answer. `npm start` runs in production mode, so the **two-person rule is on**: `/review` as Amina, open the Surulere message, **AI draft**, replace the draft with the text below, choose **Missing context**, **Propose for approval** ("Waiting for a different approver"). Sign out, sign in as Tunde, open the same message, **Approve proposal**. Then press **New rumour** again on the local `/check`. Say: "The computer writes a first draft. A person must fix it, and a second person must approve it. Only people can publish." (On `npm run dev` the rule is off unless `TABBAT_TWO_PERSON_RULE=true`, and the button reads **Approve & publish**.) Setup for the local copy and staff accounts: [demo-day-kit.md](demo-day-kit.md#2-the-laptops-own-copy-no-internet-no-live-ai). The fact-check text to paste:

- **English summary:** We found no signed notice saying that Surulere polling units have moved. A missing notice does not prove the claim false. Check with official INEC channels.
- **Reply:** We found no signed notice about this move. Please check official INEC channels before you go.
- After **AI draft**, clear the Pidgin and Hausa boxes. Their text is a general template, not written for this rumour.

## If something fails mid-run

| Failure | Do this |
|---|---|
| WhatsApp message does not arrive in 10 s | Skip to beat 2. Say "here is the message", press **Date changed** |
| Phone mirroring fails | Do beats 1 and 3 on the laptop instead: show [ios-check-altered.png](screenshots/ios-check-altered.png), then the laptop's `/registry` **Verify** and **Simulate tampering** |
| Registry adds "This browser cannot check signatures" | The browser lacks Ed25519, so only hashes and links were checked. Repeat on the laptop's Chrome, or use the phone app's **Registry** tab (online) |
| "Too many checks, please wait a moment" | The venue may share one IP address. Wait a minute or switch to the local copy's `/check` |
| Live demo down or no internet | Switch to the local copy. Same buttons, same answers. Say "This is the same app on my laptop, with no internet." See the [failure plan](demo-day-kit.md#failure-plan) |
| A wrong or unexpected answer | Say so. Do not explain it away. Move on to the next beat |

## Rubric map

| Beat | Main criterion (weight) | Also serves | Evidence a judge can open |
|---|---|---|---|
| Open | Responsible AI (20%) | Demonstration (5%) | Demo banner on every page |
| 1. WhatsApp arrival | Electoral relevance (20%) | | [problem-statement.md](problem-statement.md) |
| 2. Altered, word diff | Technical (25%) | Responsible AI (20%) | [altered-notice-test.md](altered-notice-test.md), `src/lib/tabbat.ts` |
| 3. Proof on the phone | Security and privacy (20%) | Scalability (15%) | [threat-model.md](threat-model.md), [ios/README.md](../ios/README.md) |
| 4. Hausa USSD | Inclusion and multilingual (15%) | Electoral relevance (20%) | [language-review.md](language-review.md), [accessibility-check.md](accessibility-check.md) |
| 5. Match or abstain | Responsible AI (20%) | Technical (25%) | [evaluation-final4.md](evaluation-final4.md), [evaluation-final3.md](evaluation-final3.md) |
| 6. Numbers | Demonstration (5%) | Technical (25%), Scalability (15%) | `/transparency`, [model-card.md](model-card.md), [load-test.md](load-test.md) |

Scalability and feasibility has no beat of its own. Cover it in Q&A: the cost and adoption answers in [judge-qa.md](judge-qa.md).

## Numbers used

Filled on 12 December 2026 from the result files on main (all sprint changes merged). Every sealed set below was scored once; do not re-run them. If a judge asks for a range, read it from the file.

| What beat 6 says | Exact value | Source |
|---|---|---|
| Tampered copies called official, sealed set | 0 of 717 (0.0%, 95% range 0.0 to 0.5%) | [altered-notice-sealed.md](altered-notice-sealed.md), run 1, 12 Dec |
| Harmless copies called altered, sealed set | 1.3% (14 of 1,103; 0.8 to 2.1%). With the code before the fix: 42.0% (463 of 1,103) not called official, 458 of them called altered | same |
| Edited notices called official, development set (not held out) | 0 of 4,470 | [altered-notice-test.md](altered-notice-test.md) |
| Matching, third sealed set (`final3`, run once on `29fb335`, before the review rule) | recall 68.0% (102 of 150; 60 to 75%), precision 98.1% (102 of 104; 93 to 99%), no answer 56.7%, 240 texts | [evaluation-final3.md](evaluation-final3.md) |
| What the voter sees, fourth sealed set (`final4`, run once on `ef81fe2`) | 6 verdicts shown, 6 right (100%; 61 to 100%), recall 3.2% (6 of 190; 1 to 7%), no verdict for 98.1% of 320 texts | [evaluation-final4.md](evaluation-final4.md) |
| Triage, sealed set (run once) | 188 reads to find 80% of 116 harmful messages; 7-word English keyword list 331, random 334, ranker before 12 Dec 264 | [evaluation-triage.md](evaluation-triage.md) |
| Organisers' 300 claims (not held out) | 159 matched (coverage, not skill), 0 shown as a verdict while those fact-checks await review; triage ties the keyword list (137 reads each) | [evaluation-claims.md](evaluation-claims.md), [evaluation-triage-organisers.json](evaluation-triage-organisers.json) |
| Previous run, for comparison | second sealed set (`8e1d987`): recall 15.6% (30 of 192), precision 100% (30 of 30) | [evaluation-final2.md](evaluation-final2.md) |
