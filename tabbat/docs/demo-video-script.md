# Demo video script (3 minutes)

This is the plan for the recorded demo video. It must be **180 seconds or less**. It follows the live [demo script](demo-script.md), but it is shorter and adds the phone apps.

> **Everything in the video is invented.** The election date in the demo, 20 February 2027, is **not the real date**. Tabbat is a prototype. It is not an INEC service, and INEC has not endorsed it. Say this in the video, not only in the captions.

Every message below is in the app's seed data (`src/lib/seed-data.ts`) or is one of the sample buttons on the check page (`src/app/check/page.tsx`). The answers were checked against a freshly seeded local copy on 8 December 2026. Ticket codes (`TQ-…`) are random, so yours will differ. Check codes (`TB-…`) come from the notice text, so they stay the same after a reset.

Words used below:

- **Check code:** a short code, such as `TB-K4Z3`, that a signer prints at the end of a notice.
- **Diff:** the list of words that differ between the signed notice and the message received.
- **USSD:** the menus you get on any mobile phone when you dial a code such as `*347*82#`.

## Shot list

| Time | Shot / screen | What is on screen | Voice-over |
|---|---|---|---|
| 0:00–0:12 | Browser, `http://localhost:3000/` (home page) | Tabbat logo and the demo bar at the top: "Demo. Made-up data, dates too. Not INEC." | "This is Tabbat. It checks whether an election message was really signed by the body it names. Everything you see is invented, even the election date. It is not an INEC service." |
| 0:12–0:40 | `http://localhost:3000/check`. Press the sample button **Date changed** | Red answer **"Altered official message"**. The changes list shows **20** struck out and **27** added, and the added line "Please share to warn others." Original signed notice from "INEC Headquarters (demo key)", code `TB-K4Z3` | "Here is a forwarded 'INEC notice'. Someone changed the date from the 20th to the 27th and added a line. Tabbat finds the signed notice it copies and shows the exact words that changed. Do not act on this version." |
| 0:40–0:55 | Same page. Press **Genuine notice** | Green answer **"Verified official message"**: INEC HQ, `TB-K4Z3`, signed 2 November 2026, valid until 21 February 2027 | "This is the real notice, forwarded with a flag and the date written as 20/02/2027. The words match the signed text, so Tabbat says Official. Remember: this is a demo key, not the real INEC." |
| 0:55–1:10 | Same page. Press **Old notice reshared** | Orange answer **"Genuine but outdated"**: INEC Lagos State Office sent it on 1 October 2026, but a newer notice, `TB-JB72`, replaced it | "This one was real once. But it has been replaced. Tabbat says so and points to the newer notice." |
| 1:10–1:25 | Same page. Press **Pidgin rumour** | Answer **"Fact-checkers don check this matter"**, from "Daily Ledger Fact Desk (synthetic)", 6 November 2026, with its Pidgin summary | "Now a rumour with no signature, in Pidgin. A person already checked this claim. Tabbat finds that person's answer and shows who wrote it. The Pidgin is a draft that still needs a native speaker." |
| 1:25–1:42 | Same page. Press **New rumour**. Point at the ticket code | Grey answer **"Not verified, sent to fact-checkers"**, with a ticket code `TQ-…` | "This rumour is new. Tabbat does not know, so it does not guess. It sends the message to a person and gives the voter a ticket to check later." |
| 1:42–2:12 | `http://localhost:3000/phone`. Channel **USSD**, Language **Hausa**. Type `*347*82#` and press the green call key. Type `1`, press call. Type `TBSW6S`, press call | Hausa menu "Tabbat binciken zaɓe". Reply "✅ Saƙo na gaske da aka sanya wa hannu: INEC Kano, TB-SW6S…" | "Many voters use a basic phone. This is a simulator of the same check over USSD, here in Hausa. Dial the short code, choose 1, type the code from the notice. The phone shows who signed it and the start of the signed words to compare." |
| 2:12–2:20 | Same page. Channel **SMS**, Language **English**. Type `STATUS` and the ticket from 1:25, for example `STATUS TQ-MW75`, and press send | Reply "Tabbat TQ-…: still with fact-checkers. Rely on official INEC channels until then." | "By SMS, the voter can ask about their ticket. It is still with a person." |
| 2:20–2:40 | iPhone simulator (iPhone 17) running the Tabbat app, **Check** tab. Paste the signed election notice (text below) and tap **Check**. Then open the **Registry** tab and turn on **Simulate tampering** | Check: the green "Verified official message" answer. Registry: "Chain intact", then "Chain broken" with "Simulated." after the switch | "On the phone app, the phone does not just trust the server. It downloads the signed list and checks every signature itself before it says Official. If one entry is changed, the check breaks." |
| 2:40–3:00 | `http://localhost:3000/transparency`, or a plain end card | Five safeguards as text on screen (below) | "Our safeguards. A person decides every new verdict. When Tabbat is unsure, it gives no verdict. Matching is weak today, and our results page says so. This is a prototype with invented data. It is not an INEC service. It follows claims, not parties or people." |

End card text (one line each):

1. A person decides every new verdict.
2. No verdict when Tabbat is unsure. The message goes to a person.
3. Prototype with invented data. The demo date is not real.
4. Not an INEC service. INEC has not endorsed it.
5. Nonpartisan: it follows claims, not parties or people.

If you are over time, cut the SMS shot (2:12–2:20) first. Do not cut the safeguards.

Do **not** read out matching numbers from memory. If the video shows the Transparency page, its headline must match [evaluation-final2.md](evaluation-final2.md) on the day you record (30 of 192 known claims found, 30 of 30 answers right).

## What to paste

The sample buttons on `/check` send these exact texts. If a button is missing, paste the text into the box "Message to check" and press **Check**.

**Date changed (altered):**

```text
Forwarded many times
INEC notice: The Presidential and National Assembly elections will hold on Saturday, 27 February 2027. Polling units open at 8:30am and close at 2:30pm. Voters must present their Permanent Voter Card (PVC). Any voter on the queue by 2:30pm will be allowed to vote. Please share to warn others.
```

**Genuine notice (official):**

```text
Forwarded
🇳🇬 *INEC notice: The Presidential and National Assembly elections will hold on Saturday, 20/02/2027. Polling units open at 8:30am and close at 2:30pm. Voters must present their Permanent Voter Card (PVC). Any voter on the queue by 2:30pm will be allowed to vote.*

Check: TB-K4Z3
```

**Old notice reshared (outdated):**

```text
🚨 INEC Lagos: Collection of Permanent Voter Cards continues at all 20 Local Government offices from Monday to Friday, 9am to 3pm. Collection ends on 15 December 2026.
```

**Pidgin rumour (matched to a fact-check):**

```text
Abeg una hear? INEC don shift presidential election go next week o. Make una no comot house this Saturday. Share am!!
```

**New rumour (sent to a person):**

```text
URGENT!!! INEC says all polling units in Surulere have been moved to the LGA secretariat for Saturday. Forward to everyone before it is deleted
```

**Phone app (official):** the signed text, with nothing added:

```text
INEC notice: The Presidential and National Assembly elections will hold on Saturday, 20 February 2027. Polling units open at 8:30am and close at 2:30pm. Voters must present their Permanent Voter Card (PVC). Any voter on the queue by 2:30pm will be allowed to vote.
```

**USSD:** dial `*347*82#`, then `1`, then `TBSW6S` (the Hausa notice). With Language set to Hausa, the simulator opens the Hausa menu for you.

## Recording checklist

| Check | Done |
|---|---|
| Fresh data: in `tabbat/`, run `npm run reset`, then `npm run build` and `npm start`. **`npm run reset` deletes the `data` folder. Do not run it on data you want to keep** | |
| Leave `TABBAT_PUBLIC_DEMO` and `MONITOR_LIVE_SEARCH` unset | |
| Do **not** open `/ai` or `/dashboard` before recording. They add made-up traffic to the queue | |
| Screen recording at 1920 × 1080, 30 frames a second | |
| Chrome, one clean profile, no extensions or bookmarks bar. Browser zoom 125% so text is readable | |
| Notifications off. Dock and menu bar hidden if you can | |
| Phone simulator: Xcode's **iPhone 17** simulator, iOS 17 or newer. Start the app with the launch argument `-server http://localhost:3000` (see `ios/README.md`). If you use Android instead: the Android Studio emulator with the default server `http://10.0.2.2:3000`, and the server started with `npx next dev -H 0.0.0.0 -p 3000` (see `android/README.md`) | |
| After `npm run reset`, the phone app warns that the list changed. Clear the app's saved data in **Settings** before recording | |
| No password, real phone number or real name on screen | |
| Say "demo key" and "made up" out loud | |
| Total length 3:00 or less. Check the file, not the timeline | |
| Captions added, in plain English | |
| Every answer on screen matches this script. If one does not, stop and fix the script. Do not edit the answer out | |

## What this script does not show

- The fact-checker screen (`/review`), where a person edits and publishes an answer. The live [demo script](demo-script.md) shows it.
- The issuer screen (`/issuer`), where a notice is signed.
- The Android app. The iPhone simulator is used to save time.

**Recorded on 9 December 2026:** [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), 2:53. Differences from this script: it uses a 1280×720 window and a computer voice; the public scenes use the live demo; and it adds one staff scene on a local copy: a fact-checker opens the review queue, picks a rating and publishes, and the same rumour then shows as fact-checked. The issuer screen and the Android app are not shown.
