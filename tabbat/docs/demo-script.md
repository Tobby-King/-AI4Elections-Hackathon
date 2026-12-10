# Three-minute demo

> **WARNING: the demo is invented. 20 February 2027 is NOT the real election date.** Voice of Nigeria reported 16 January 2027 (see [public-demo-plan.md](public-demo-plan.md)). Say this out loud. Real dates come from INEC only.

We clicked through these screens in Chrome on 3 December 2026 on a local copy. Not yet tried: the two-browser setup, pasting the prepared text below, and the spoken timing. The app was still being fixed, so **rehearse again on the final version**. Setup, backup plan and questions are in [demo-kit.md](demo-kit.md).

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Open **Social Feed**. Point at "Lagos Updates" | "Everything here is made up, even the election date. A post says voting has moved. How would a voter know?" |
| 0:20 | Open **Issuers** (already signed in as INEC Headquarters, demo key). Paste the prepared title and message. Press **Sign & publish**. Show the check code. Press **Done** | "This is a demo key, not the real INEC. Whoever sends a notice signs it once. Nobody can change it after that. Voters get a short code." |
| 0:50 | Open **Check a Message**. Press **Genuine notice** | "The words match a signed notice, so it says Official. This date is made up. It is not the real one." |
| 1:02 | Press **Date changed** | "The date was changed and a line was added. Tabbat shows the exact words." |
| 1:14 | Press **Old notice reshared** | "It was real once, but it is out of date. Here is the newer one." |
| 1:26 | Press **Pidgin rumour** | "A person already checked this one. Tabbat finds that answer. The Pidgin is a draft." |
| 1:40 | Press **New rumour**. Point at the ticket | "Tabbat does not know, so it does not guess. A person gets a ticket." |
| 1:52 | Open **Fact-Checkers** (the second browser window, signed in as Amina). Open the Surulere message. Press **AI draft**. Show the rating. **Replace the draft text with the prepared text. Choose "Missing context."** Press **Approve & publish** | "The computer writes a first draft. A person must fix it. The draft points to a notice from another state, so I change it. Only a person can publish." |
| 2:18 | Back to **Check a Message**. Press **New rumour** again | "Now the same message gets that person's answer." |
| 2:28 | Open **Basic Phone**, then **USSD**, then **Hausa** (it may already be chosen). Dial `*347*82#`, press 1, enter `TBSW6S` | "This works on a simple phone. It is a simulator today." |
| 2:42 | Open **Registry**. Press Verify. Turn on **Simulate tampering**, then press **Verify** | "Anyone can check the list. Change one date and it breaks." |
| 2:53 | Open **Transparency**, then **Accuracy** | "On our sealed test, we found only 30 of 192 known claims. All 30 answers were right. Reworded claims were never found. That is not enough for real use." |

Registry checking took about 5 seconds each time. Skip the second run if you are late: the demo must end at 3:00.

## Text to paste

**Issuers, title:** Demo office opening hours (synthetic)

**Issuers, message:** Demo notice: the practice help desk at the demo office opens from 9am to 3pm on weekdays until 2 January 2027. This is made up for a demonstration.

**Fact-Checkers, English summary:** We found no signed notice saying that Surulere polling units have moved. A missing notice does not prove the claim false. Check with official INEC channels.

**Fact-Checkers, reply:** We found no signed notice about this move. Please check official INEC channels before you go.

After **AI draft**, also clear the Pidgin and Hausa boxes. Their text is a general template, not written for this rumour.
