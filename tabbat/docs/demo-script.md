# Demo Day live script (3 to 5 minutes)

> **WARNING: the demo is invented. 20 February 2027 is NOT the real election date.** Say this out loud at the start. Tabbat is a prototype with invented data. It is not an INEC service, and INEC has not endorsed it.

Rewritten 11 December 2026 for Demo Day (15 to 16 December). Every sample input and expected output below was checked against the live demo (https://tabbat-production.up.railway.app, main at `04e9153`) and a local copy on 11 December 2026. Links, setup, the failure plan and the morning-of checklist are in the [Demo Day kit](demo-day-kit.md). Answers to judges' questions are in [judge-qa.md](judge-qa.md).

**Numbers in this script are placeholders** such as `{{CLAIM_RECALL}}`. The Matching workstream is re-running the evaluations on 11 to 12 December, so the headline numbers will change. Fill them in from the final README headline and evaluation report on the day before Demo Day, never from memory. The table at the end lists each placeholder, today's value and where to copy it from.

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

## Run order (target 4:00, hard stop 5:00)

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
- **Expected:** **Fact-checkers don check this matter**. "Daily Ledger Fact Desk check this claim for 6 November 2026, dem talk say e be lie. INEC never change the date…". The fact-check desk is invented and labelled "(synthetic)".
- **Say:** "This rumour has no signature to check. But a person already fact-checked the same claim, so Tabbat points to their answer, in Pidgin."
- **Do:** press **New rumour** (polling units in Surulere moved to the LGA secretariat).
- **Expected:** **Not verified, sent to fact-checkers**, a ticket `TQ-` plus 4 characters (it changes per deployment; repeats of the same message join the same ticket), and in the trace "abstain: no archived claim clearly says the same thing, Tabbat will not guess".
- **Say:** "Here Tabbat is not sure, so it does not guess. A person gets the message. The voter gets a ticket and can follow it by SMS or USSD. Only a signed-in person can publish a verdict."
- **Rubric:** responsible AI (calibrated abstention, humans decide); electoral relevance (fact-checker workflow).

### 3:35 to 4:15. Beat 6: close on the numbers

- **Do:** laptop, live `/transparency`. Point at the matching results and the weak spots.
- **Say (fill the placeholders before the day):** "Altered notices: on `{{ALTERED_N}}` changed notices, none was called official, and `{{ALTERED_FALSE_ALARM}}` of harmless changes were wrongly flagged. Matching rumours to fact-checks: on a sealed test we froze before tuning, Tabbat found `{{CLAIM_RECALL}}` of known claims, and `{{CLAIM_PRECISION}}` of its answers were right. It abstained on `{{ABSTENTION_RATE}}` and sent those to a person. On the organisers' 300 claims it answered `{{ORGANISER_ANSWERED}}`. Five languages, each reviewed by a native speaker. All of this, including the weak spots, is on this public page and in the repo."
- **Final line:** "Tabbat does not decide what is true. It proves what was signed and hands everything else to people. It follows claims, not parties or people. Thank you."
- **Rubric:** demonstration and documentation; technical (measured, sealed results); responsible AI (limits stated).

## If the slot is longer than 5 minutes

Only if the run above is rehearsed under 4:00. On the **local copy** (staff pages are closed on the live demo), show the fact-checker publishing an answer: `/review` as Tunde, open the Surulere message, **AI draft**, replace the draft with the text below, choose **Missing context**, **Approve & publish**, then press **New rumour** again on the local `/check`. Say: "The computer writes a first draft. A person must fix it. Only a person can publish." Setup for the local copy and staff accounts: [demo-day-kit.md](demo-day-kit.md#2-the-laptops-own-copy-no-internet-no-live-ai). The fact-check text to paste:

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
| 5. Match or abstain | Responsible AI (20%) | Technical (25%) | [evaluation-final2.md](evaluation-final2.md) (or the newer report) |
| 6. Numbers | Demonstration (5%) | Technical (25%), Scalability (15%) | `/transparency`, [model-card.md](model-card.md), [load-test.md](load-test.md) |

Scalability and feasibility has no beat of its own. Cover it in Q&A: the cost and adoption answers in [judge-qa.md](judge-qa.md).

## Placeholders to fill

Fill these the day before Demo Day from the final main. Copy, do not round up. If a number got worse, say the worse number.

| Placeholder | Value on main at `04e9153` (11 December) | Copy the final value from |
|---|---|---|
| `{{ALTERED_N}}` | 4,470 changed notices, 0 called official | [altered-notice-test.md](altered-notice-test.md) |
| `{{ALTERED_FALSE_ALARM}}` | 1.3% (14 of 1,103, sealed test run once on 12 Dec; 42.0% before) | [altered-notice-sealed.md](altered-notice-sealed.md) |
| `{{CLAIM_RECALL}}` | 15.6% (30 of 192, 95% range 11 to 21%) | README headline and the newest `evaluation-final*.md` |
| `{{CLAIM_PRECISION}}` | 100% (30 of 30) | same |
| `{{ABSTENTION_RATE}}` | 92.2% of texts got no answer | same |
| `{{ORGANISER_ANSWERED}}` | 0 of 300 | same, or `/transparency` |
