# Demo video script (v4, 3 minutes or less)

This is the script and shot list of the recorded demo video, version 4 (13 December 2026). It replaces the earlier versions. It must be **180 seconds or less**. The live [demo script](demo-script.md) is for Demo Day.

> **Everything in the video is invented.** The election date in the demo, 20 February 2027, is **not the real date**. Tabbat is a prototype. It is not an INEC service, and INEC has not endorsed it. The video says this out loud within the first 15 seconds and shows it at the start and at the end.

What changed from v3:

- Half the video is the **real live demo** (https://tabbat-production.up.railway.app), not a local copy. Each live scene says "LIVE DEMO" next to the address bar. Only the staff scene is a local copy, because staff pages are closed on the live demo, and it is labelled "LOCAL COPY".
- It shows **a real failure**: a code-switched Hausa version of the "election postponed" rumour gets no verdict and goes to a person. The text is `final4-ha-031` from the fourth sealed test (`scripts/eval-sets/final4.jsonl`). In that test, the fact-check `fc-postponed` was found for 1 of 4 texts and missed for 3 ([evaluation-final4.md](evaluation-final4.md)). The plain Hausa sample on the check page is now matched, so it is no longer a failure case.
- It shows the **two-person rule**: one person proposes, a different person approves.
- Every number comes from this repo. The claims table, with file and line for each claim, is kept with the video files (`claims.md`), and the numbers are listed below.

## Shot list

| Time | Scene | On screen | Voice |
|---|---|---|---|
| 0:00–0:08 | Hook | A drawn phone. A forwarded message slides in: "INEC has moved the presidential election to next week. Forward to everyone." Tag **Invented example**. Bottom line: "Prototype with invented data. Not an INEC service." | "The night before an election, one forwarded message can keep a family at home." |
| 0:08–0:20 | Who and why | Stock illustration (Pixabay). Title card: Tabbat · Prototype · Invented data · Not an INEC service | "Tabbat helps voters and fact-checkers answer one question, fast: did INEC really send this? This is a prototype with invented data. It is not an INEC service." |
| 0:20–0:34 | Altered notice (live) | `/check`, sample **Date changed** → **Altered.**, 2 changes: 20 → 27, and the added "Please share to warn others." Zoom on the changes | "This is the live demo. Someone took a signed notice, changed the date, and added a line. Tabbat finds the signed original, and shows exactly which words were changed." |
| 0:34–0:44 | Official (live) | Sample **Genuine notice** → **Official.**, "Proven by signature", INEC Headquarters (demo key), `TB-K4Z3`, 2 Nov 2026. Note: "Signed with a demo key, not INEC's" | "The genuine notice matches its signature, word for word. Only a signature can make Tabbat say official. Here it is a demo key, not INEC's." |
| 0:44–0:57 | Pidgin rumour (live) | Sample **Pidgin rumour** → "Fact-checkers don check this matter", who: Daily Ledger Fact Desk (we make am up for test). **Read am loud**: 3.4 s of the demo's own voice | "Now a rumour in Pidgin. A fact-checker already answered it, and Tabbat shows who. It can read the answer aloud, too." |
| 0:57–1:12 | **The honest miss** (live, no music) | Typed: "INEC ta postpone presidential election na 2027 zuwa next week, sun fada yau." → "Ba a tabbatar ba, an aika wa masu tantancewa" (not verified, sent to fact-checkers), ticket `TQ-…`. English label on screen | "Now the same rumour in Hausa, mixed with English, the way many people type. Tabbat misses it. But it does not guess. No verdict. The message goes to a person, and you get a ticket." |
| 1:12–1:27 | Basic phone (live simulator) | `/phone`, USSD, Hausa: `*347*82#`, 1, `TBK4Z3` → Hausa answer naming INEC HQ, `TB-K4Z3` | "No smartphone? Tabbat also answers by USSD and SMS. In the phone simulator, the answer comes back in Hausa." |
| 1:27–1:47 | The person in the loop (local copy) | `/review` signed in as an invented fact-checker: the Hausa ticket → **AI draft · Tabbat model** → she edits the claim, picks **False**, **Propose for approval**. A different invented approver opens it ("Proposed by Kemi …") → **Approve proposal**. Back on `/check`, the ticket now shows the answer | "Behind the scenes, on a local copy, a fact-checker opens that ticket. Tabbat's own small model drafts a reply. A person edits it, and picks the rating. A second person must approve it. Only then does everyone who asks get the answer." |
| 1:47–2:02 | Why you can trust it (live) | `/registry` → **Verify** → chain intact; **Simulate tampering** → **Chain broken**. Then the iPhone screenshot `ios-registry-wrong-key.png` | "Every signed notice goes into a public list that shows tampering. Change one entry, and the chain breaks. The phone apps check the list themselves, and refuse one signed with another key." |
| 2:02–2:27 | The numbers, honestly (live + card) | `/transparency`: "6 of 190 known claims found", "6 of 6 answers right". Card: 0 of 4,470 edited notices called official · 0 wrong verdicts on a sealed test of 320 messages · 6 of 190 known rumours got a verdict (3.2%) | "We publish our weak spots. Of 4,470 edited notices, none was called official. On a sealed test of 320 messages, Tabbat gave no wrong verdict. But it answered only 6 of 190 known rumours. That is why people stay in charge." |
| 2:27–2:37 | Runs anywhere, cheaply | Card: MIT · own model and voices on the live demo · about $9 a month (Railway estimate) · 1,048 checks a second on one laptop, 0 errors (best of two runs; the other 865) | "Tabbat is open source. The live demo runs its own model and voices, for about nine dollars a month. Next is integration: trusted groups sign their own notices, and we go live on WhatsApp and the phone networks." |
| 2:37–2:48 | Close | Illustrations (morning, the queue). End card: Tabbat, "Before you forward, check.", the demo address, the repo, "Prototype with invented data. Not an INEC service." | "Before you forward, check." |

## Where each number comes from

| Number | Source |
|---|---|
| 0 of 4,470 edited notices called official | [README](../README.md) "Results"; [altered-notice-test.md](altered-notice-test.md) |
| 0 wrong verdicts on 320 sealed-test messages; verdicts for 6 of 190 known rumours (3.2%) | [evaluation-final4.md](evaluation-final4.md) (run once, 12 December 2026); README "Results" |
| About $9 a month for app, model and voices | [railway-deploy.md](railway-deploy.md) "Cost" (Railway's estimate, 10 December 2026) |
| 1,048 and 865 checks a second, 0 errors, one laptop | [load-test.md](load-test.md); README "Results" |
| Next is integration: trusted groups sign, WhatsApp, phone networks | Demo Day deck, slides 15 and 16 ("Next: integration"); [growth-cost-pilot.md](growth-cost-pilot.md) |

## Rules the video follows

- Nonpartisan: no party, candidate, politician or campaign message.
- No realistic AI-generated people. The only people are stock silhouette illustrations from Pixabay, labelled "Illustration".
- No INEC logo and no INEC look. Every signature is a demo key, and the video says so.
- Every invented message carries an "Invented example" tag.
- Tabbat never says "false" by itself in the video: the only "false" is chosen by a person and approved by a second person.

## Voice and music

Narration: a computer voice, Kokoro's built-in preset `af_heart` (open-weight, Apache-2.0), generated through the live demo's own `/api/tts`, with the team's approval on 13 December 2026. It is not a copy of any real person's voice, and the end card says it is a computer voice. A Whisper transcript of the finished video matches the script (word match 0.96). An offline YarnGPT2b voice was tried first and dropped because too many words were unclear. On 14 December the line at 2:33 was re-voiced with the same Kokoro voice so the next step matches the Demo Day deck ("Next: integration"); the rest of the video is unchanged.

Music: none in this cut. TODO(team): add one royalty-free track (Pixabay Music or the YouTube Audio Library), ducked under the voice and silent during the honest miss, and credit it.

Final mix: about -14.5 LUFS, true peak -4.4 dBTP. Length 2:48.

## Recording it again

The scripts that recorded and assembled the video (`record.mjs`, `compose.mjs`, `team_voice.sh`) are kept with the video files, not in this repo. A team member's voice can replace the computer voice: one phone recording per line, cleaned with high-pass, noise reduction, compression and loudness to -16 LUFS, then the video is rebuilt.
