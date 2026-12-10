# Five-minute live demo

> **WARNING: the demo is invented. 20 February 2027 is NOT the real election date.** Voice of Nigeria reported 16 January 2027 (see [public-demo-plan.md](public-demo-plan.md)). Say this out loud. Real dates come from INEC only. Tabbat is a prototype with invented data. It is not an INEC service.

Updated 10 December 2026. Links (live demo, video, screenshots) and archive counts are kept in one place: [Demo Day kit, "Links and key facts"](demo-day-kit.md#links-and-key-facts). The fallback plan and answers to hard questions are in the same kit. Setup and the rehearsal form are in [demo-kit.md](demo-kit.md).

**Rehearse the whole run on the final version, timed, at least once.** This order has not yet been timed out loud.

## Two places, one run

- **Voter parts run on the live demo** (Railway, public demo mode). No sign-in is needed.
- **Staff parts run on a local copy** on the laptop, because the live demo closes the staff pages. Say so when you switch: "The public site has staff tools turned off. This is the same app on my laptop."

Set up the local copy before the talk (Node.js 22.13 or newer):

```bash
cd tabbat
npm install
npm run reset             # only on a copy you do not need: it deletes the data folder
npm run build
npm run staff -- demo     # once: makes sample accounts and prints their passwords
npm start -- -H 0.0.0.0   # http://localhost:3000; -H lets the phone reach it at 3:55
```

Sign in at `http://localhost:3000/staff` in **two different browsers**: as the INEC Headquarters signer (`inec-hq`) in one, and as **Tunde** in the other. Tunde can approve; Amina cannot. Sign in before the talk. Never show a password.

Open these tabs in order:

1. The live demo's `/check` page
2. The live demo's `/phone`, `/registry` and `/transparency` pages
3. Local copy, browser 1: `/issuer` and `/check`
4. Local copy, browser 2: `/review`

Phone: the iPhone with the TestFlight build, mirrored to the screen (for example with QuickTime and a cable on a Mac). It opens the live demo by default. Before the talk, put two things in a note on the phone, ready to copy: the signed election notice (see "Text to paste") and the local copy's address on the same Wi-Fi (for example `http://192.168.1.4:3000`). An Android release test build is not ready yet, so use the iPhone only.

## Run order

| Time | Where | Do this | Say this |
|---|---|---|---|
| 0:00 | Live `/check` | Point at the demo bar | "Everything here is made up, even the election date. It is not an INEC service. A message says the election date has changed. How would a voter know?" |
| 0:20 | Live `/check` | Press **Genuine notice** | "The words match a signed notice, so it says Official. This is a demo key, not the real INEC." |
| 0:35 | Live `/check` | Press **Date changed** | "The date was changed and a line was added. Tabbat shows the exact words." |
| 0:50 | Live `/check` | Press **Old notice reshared** | "It was real once, but a newer notice replaced it. Here is the newer one." |
| 1:05 | Live `/check` | Press **Pidgin rumour** | "No signature, but a person already checked this claim. Tabbat finds that answer and shows who wrote it. The Pidgin wording was checked by a native speaker." |
| 1:20 | Live `/check` | Press **New rumour**. Point at the ticket | "Tabbat does not know, so it does not guess. A person gets the message, and the voter gets a ticket." |
| 1:35 | Live `/phone` | **USSD**, language **Hausa**. Dial `*347*82#`, press 1, enter `TBSW6S` | "This works on a basic phone. It is a simulator today." |
| 1:55 | Live `/registry` | Press **Verify**. Turn on **Simulate tampering**, press **Verify** again | "Anyone can check the signed list. Change one date and it breaks." |
| 2:15 | Local `/issuer` (browser 1) | Say you are switching to the laptop. Paste the prepared title and message. Press **Sign & publish**. Show the check code. Press **Done** | "Staff tools are off on the public site, so this is my laptop. Whoever sends a notice signs it once. Nobody can change it after that." |
| 2:45 | Local `/check` (browser 1) | Press **New rumour** | "Same new rumour, on this copy. It goes to a person." |
| 2:55 | Local `/review` (browser 2, Tunde) | Open the Surulere message. Press **AI draft**. **Replace the draft text with the prepared text. Choose "Missing context."** Press **Approve & publish** | "The computer writes a first draft. A person must fix it. Only a person can publish." |
| 3:25 | Local `/check` (browser 1) | Press **New rumour** again | "Now the same message gets that person's answer." |
| 3:35 | iPhone, **Check** | Paste the signed election notice. Tap **Check** | "The phone does not just trust the server. It checks every signature itself before it says Official." |
| 3:55 | iPhone, **Settings**, then **Registry** | Change the server to the local copy's address. Open **Registry** | "This app only trusts the public demo's key. Point it at another server, and it says **Wrong registry**. A fake server cannot fool it." Then set the server back to the live demo |
| 4:20 | Live `/transparency` | Point at the matching results | "On our sealed test we found only 30 of 192 known claims. All 30 answers were right. Reworded and chat-style claims were never found. That is not enough for real use, and we say so here." |
| 4:40 | Live `/transparency` | Stop clicking | "A person decides every verdict. When Tabbat is unsure, it gives no verdict. It follows claims, not parties or people. It is a prototype with invented data, not an INEC service." |

End by 5:00. Registry checking took about 5 seconds each time on a local copy; on the live demo, time it in rehearsal.

**If time is short:** skip rows 2:45 to 3:25 (the fact-checker), or the second **Verify** at 1:55.

**If the "Wrong registry" step fails** (the phone cannot reach the laptop): show [ios-registry-wrong-key.png](screenshots/ios-registry-wrong-key.png) instead and say what it shows. Do not leave the phone pointed at the local copy.

**If anything else fails:** follow the [fallback plan](demo-day-kit.md#part-a-fallback-plan): the local copy, then the video, then the screenshots. If the live demo says "Too many checks", wait a minute or use the local copy's `/check`.

## Text to paste

**Issuers, title:** Demo office opening hours (synthetic)

**Issuers, message:** Demo notice: the practice help desk at the demo office opens from 9am to 3pm on weekdays until 2 January 2027. This is made up for a demonstration.

**Fact-Checkers, English summary:** We found no signed notice saying that Surulere polling units have moved. A missing notice does not prove the claim false. Check with official INEC channels.

**Fact-Checkers, reply:** We found no signed notice about this move. Please check official INEC channels before you go.

After **AI draft**, also clear the Pidgin and Hausa boxes. Their text is a general template, not written for this rumour.

**iPhone, signed election notice:** the text the **Genuine notice** button sends. It is listed under "What to paste" in [demo-video-script.md](demo-video-script.md). Copy it into the phone's note before the talk.
