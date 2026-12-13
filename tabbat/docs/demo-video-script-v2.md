# Demo video script, version 2 (3:00 or less)

This is the plan for **re-recording** the submission video on the current build (main after 12 December 2026). The first video ([tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), 9 December, plan in [demo-video-script.md](demo-video-script.md)) stays published as the backup. Do not delete it.

> **Everything in the video is invented.** The election date in the demo, 20 February 2027, is **not the real date**. Tabbat is a prototype. It is not an INEC service, and INEC has not endorsed it. Say this out loud, not only in the captions.

What is new since the first video: forwarded copies are now recognised (the sealed altered-notice test), `/onboard` (any organisation can become an issuer), the two-person rule for staff, the "How staff safety works" panel on `/transparency`, and the sealed triage result.

**Where to record.** Use the live demo, https://tabbat-production.up.railway.app (public demo mode, no sign-in). The staff screens are closed there, so the two-person shot uses the committed screenshot [web-review-own-approval-refused.png](screenshots/web-review-own-approval-refused.png). The expected answers below were checked against the live demo on 12 and 13 December 2026 (`/api/verify`) and in [demo-script.md](demo-script.md). Ticket codes (`TQ-…`) are random, so yours will differ. Check codes (`TB-…`) stay the same.

**Numbers.** The results shot copies its numbers exactly from the "Results (sealed sets, scored once)" table at the top of the [root README](../../README.md). If that table changes before you record, copy the new figures; never round up or quote from memory.

## Shot list

Times are targets. The total must be 3:00 or less: check the exported file, not the timeline.

| Time | Screen and action | On-screen caption | Voice-over |
|---|---|---|---|
| 0:00–0:10 | Live home page. Point at the demo bar "Demo. Made-up data, dates too. Not INEC." | Tabbat: is this election message really signed? Demo. Made-up data. Not INEC. | "This is Tabbat. It checks whether an election message really came from the body it names. Everything here is invented, even the election date. It is not an INEC service." |
| 0:10–0:35 | Live `/check`. Press **Date changed**. Scroll to the word list | Altered: 20 changed to 27, one line added | "A forwarded 'INEC notice'. Someone changed the date from the 20th to the 27th and added a line. Tabbat finds the signed notice it was copied from and shows the exact words that changed. No AI decides this: a changed word breaks the signature." |
| 0:35–0:50 | Same page. Press **Genuine notice** | Forwarded copy, same words: Verified | "This is the real notice as people forward it: a 'Forwarded' line, a flag, bold marks, the date written as 20/02/2027. The words match, so Tabbat says Verified. Since this week, forwarded copies like this are recognised." |
| 0:50–1:15 | Live `/phone`. **Channel: USSD**, **Language: Hausa**. Dial `*347*82#`, call. Press `1`, call. Type `TBK4Z3`, call | Basic phone, in Hausa, by USSD (simulator) | "Many voters have a basic phone. Here a Hausa speaker dials a short code and types the code printed at the end of the notice. The answer, in Hausa, names who signed it and shows the start of the signed words to compare. This is a simulator. It is not connected to a phone network yet." |
| 1:15–1:30 | Live `/check`. Press **Pidgin rumour** | Rumour already fact-checked: answer in Pidgin | "A rumour with no signature, in Pidgin. A person already checked this claim, so Tabbat shows their answer and who wrote it. The fact-check desk is invented too." |
| 1:30–1:47 | Same page. Press **New rumour**. Point at the ticket `TQ-…` | Not sure? No verdict. A person decides | "This one is new. Tabbat is not sure, so it does not guess. The message goes to a fact-checker, and the voter gets a ticket to follow up by SMS or USSD." |
| 1:47–2:17 | Live `/onboard`. Pick any sample issuer. Press **Run all 8 steps**, then **Show all now** if needed. Point at "Chain intact" and at the stolen-key fake being refused | Any trusted organisation can sign its notices. Sandbox: nothing is saved | "Signing does not have to wait for INEC. A situation room, a state commission or a newsroom can sign its own notices. In about thirty seconds: create the issuer, make a key, register it, sign, publish, a voter checks it, rotate the key, and revoke a stolen one. A fake signed with the stolen key is refused." |
| 2:17–2:35 | Full-screen [web-review-own-approval-refused.png](screenshots/web-review-own-approval-refused.png) for 7 s. Then live `/transparency`, open **How staff safety works** | Two people for every verdict. One person cannot approve their own | "Staff are guarded too. One person proposes a verdict, and a different person must approve it. Here the server refuses someone approving their own proposal. This screenshot is from a local copy, because staff tools are closed on the public demo. The transparency page shows the rules this server runs with." |
| 2:35–2:52 | Root README on GitHub, scrolled to "Results (sealed sets, scored once)", or the end card below | Sealed tests, scored once. Invented test data | "Every number here comes from a test set sealed before tuning and scored once. The test texts are invented, so real messages will do worse. Tampered notices called official: zero of 717. Harmless forwarded copies wrongly called altered: 1.3 percent. Matching: 68 percent of claims found, 98 percent of answers right. And the weak spots are on the same page." |
| 2:52–3:00 | End card | Tabbat proves what was signed. People decide the rest. Not INEC. Nonpartisan. | "Tabbat does not decide what is true. It proves what was signed and hands everything else to people. It follows claims, not parties or people." |

If you are over time, cut in this order: the transparency panel half of 2:17–2:35 (keep the screenshot), then the Pidgin rumour (1:15–1:30). Do not cut the disclaimer, the not-verified shot or the closing line.

## Sealed results card (2:35–2:52)

Copied exactly from the root README table "Results (sealed sets, scored once)" on 13 December 2026:

| Sealed test | Result |
|---|---|
| Altered notices (12 Dec) | 0 of 717 tampered copies called official. Harmless forwarded copies wrongly called altered: 1.3% (14 of 1,103) |
| Claim matching (`final3`) | Recall 68.0% (102 of 150), precision 98.1% (102 of 104) |
| What voters see (`final4`) | 6 verdicts in 320 texts, 6 right (100%, range 61–100%), recall 3.2% |
| Triage (12 Dec) | 188 reads to find 80% of harmful messages; 7-word English keyword list 331, random 334 |

Footer line on the card: "Invented test data, mostly AI-written. Real messages will do worse. The keyword list is about as good as random on this set, so it is a low bar."

## End card

1. A person decides every new verdict.
2. No verdict when Tabbat is unsure. The message goes to a person.
3. Prototype with invented data. The demo date is not real.
4. Not an INEC service. INEC has not endorsed it.
5. Nonpartisan: it follows claims, not parties or people.

## Expected answers (check before recording)

| Shot | Expected |
|---|---|
| Date changed | Red **Altered official message**, INEC Headquarters (demo key), `TB-K4Z3`; **20** struck out, **27** added, "Please share to warn others." added |
| Genuine notice | Green **Verified official message**: "This message was signed by INEC Headquarters on 2 November 2026. It is valid until 21 February 2027." `TB-K4Z3` |
| Hausa USSD | Menu "Tabbat binciken zaɓe / 1. Duba lamba / 2. Matsayin tikiti / 3. Harshe", then "✅ Saƙo na gaske da aka sanya wa hannu: INEC HQ, TB-K4Z3…" |
| Pidgin rumour | **Fact-checkers don check this matter**: "Daily Ledger Fact Desk check this claim for 6 November 2026, dem talk say e be lie. INEC never change the date…" |
| New rumour | **Not verified, sent to fact-checkers**, a ticket `TQ-` plus 4 characters |
| `/onboard` | 8 steps, "Chain intact", and "The fake signed with the stolen key was refused." |
| Screenshot | The server refuses (403): "two-person rule: you proposed this verdict, so a different person must approve it" |

If an answer on screen differs, stop and fix this script. Do not edit the answer out.

## Subtitles (.srt)

Save the block below as `tabbat-demo-v2.srt`. Adjust the times to the real cut.

```srt
1
00:00:00,000 --> 00:00:10,000
This is Tabbat. It checks whether an election message really came from the body it names. Everything here is invented, even the election date. It is not an INEC service.

2
00:00:10,000 --> 00:00:22,000
A forwarded "INEC notice". Someone changed the date from the 20th to the 27th and added a line.

3
00:00:22,000 --> 00:00:35,000
Tabbat finds the signed notice it was copied from and shows the exact words that changed. No AI decides this: a changed word breaks the signature.

4
00:00:35,000 --> 00:00:50,000
This is the real notice as people forward it. The words match, so Tabbat says Verified. Since this week, forwarded copies like this are recognised.

5
00:00:50,000 --> 00:01:03,000
Many voters have a basic phone. Here a Hausa speaker dials a short code and types the code printed at the end of the notice.

6
00:01:03,000 --> 00:01:15,000
The answer, in Hausa, names who signed it. This is a simulator. It is not connected to a phone network yet.

7
00:01:15,000 --> 00:01:30,000
A rumour with no signature, in Pidgin. A person already checked this claim, so Tabbat shows their answer and who wrote it. The fact-check desk is invented too.

8
00:01:30,000 --> 00:01:47,000
This one is new. Tabbat is not sure, so it does not guess. The message goes to a fact-checker, and the voter gets a ticket.

9
00:01:47,000 --> 00:02:02,000
Signing does not have to wait for INEC. A situation room, a state commission or a newsroom can sign its own notices.

10
00:02:02,000 --> 00:02:17,000
Create the issuer, make a key, register it, sign, publish, check, rotate the key, revoke a stolen one. A fake signed with the stolen key is refused.

11
00:02:17,000 --> 00:02:26,000
One person proposes a verdict, and a different person must approve it. The server refuses someone approving their own proposal.

12
00:02:26,000 --> 00:02:35,000
This screenshot is from a local copy, because staff tools are closed on the public demo. The transparency page shows the rules this server runs with.

13
00:02:35,000 --> 00:02:44,000
Every number comes from a test set sealed before tuning and scored once. The test texts are invented, so real messages will do worse.

14
00:02:44,000 --> 00:02:52,000
Tampered notices called official: 0 of 717. Harmless forwarded copies wrongly called altered: 1.3%. Matching: 68% found, 98% of answers right.

15
00:02:52,000 --> 00:03:00,000
Tabbat does not decide what is true. It proves what was signed and hands everything else to people. It follows claims, not parties or people.
```

## Recording checklist

| Check | Done |
|---|---|
| Record on the live demo, after the last merge to main has deployed. Open `/check` once first and confirm the "Date changed" answer | |
| Screen recording at 1920 × 1080, 30 frames a second. Chrome, clean profile, zoom 125% | |
| Notifications off. No password, real phone number or real name on screen | |
| Say "demo key", "made up" and "not INEC" out loud | |
| Total length 3:00 or less, checked on the exported file | |
| Subtitles added from the block above, matched to the real cut | |
| Upload as a new release asset. Keep the 9 December video and its release as the backup. Update the video link in the root README only after the new file plays from GitHub | |
