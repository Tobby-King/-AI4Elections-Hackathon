# Demo kit

Use this with [demo-script.md](demo-script.md). On the day itself, also bring the [Demo Day kit](demo-day-kit.md): the offline fallback (local Docker run and recorded clip) and a one-page answer sheet for hard judge questions. The video plan is in [demo-video-script.md](demo-video-script.md).

> **The demo's election date, 20 February 2027, is made up. It is NOT the real date. Say so.**

## Set up (20 minutes before)

1. Turn off notifications. Plug in the laptop. Set the screen to 1280 × 800 or larger, text size Standard.
2. Use a fresh copy with a new, empty data folder. **Do not run `npm run reset` on data you want to keep. It deletes the folder.**
3. Make a production build and start it. `npm start` refuses to start without `TABBAT_KEY_ENCRYPTION_KEY`: exact commands are in the [Demo Day kit](demo-day-kit.md#2-the-laptops-own-copy-no-internet-no-live-ai). Open it at `http://localhost`. Signing in needs localhost or HTTPS.
4. Leave `MONITOR_LIVE_SEARCH` and `TABBAT_PUBLIC_DEMO` unset. The staff pages need them off.
5. Use **two different browsers**, such as Chrome and Firefox. Sign in as the INEC Headquarters signer (`inec-hq`) in one and as Tunde in the other. One browser can hold only one sign-in.
6. Open `/ai` or the dashboard only if you want the made-up traffic. Opening them adds many sample messages to the queue.
7. Do one full practice run. Then start with another empty data folder.

Staff accounts for a local copy: run `npm run staff -- demo` once. It makes sample accounts (admin, amina, tunde and one per issuer) and prints a new random password for each, once. Tunde can approve; Amina cannot. Never use sample accounts on a public server.

## If something fails

| Problem | Do this |
|---|---|
| No internet | Carry on. A full run made no outside request, and fonts are in the app. The AI draft uses a fixed template without internet |
| App stops | Start it again with the same data folder. Data is saved. Staff must sign in again |
| Page is stuck | Reload once, then go to the next row |
| "Too many checks" | Wait a minute. All visitors to a local copy share 60 checks a minute |
| Wrong answer on screen | Say so. Do not explain it away. Show the registry instead |
| Draft is poor | Good. Show that a person has to fix it |
| Sign-in fails | Check that you are on `http://localhost`. Too many wrong passwords lock it for 15 minutes. If there are no accounts yet, run `npm run staff -- demo` |
| Laptop fails | Use the second laptop, or the recorded video. If neither works, use the pictures below and tell the story. Steps: [demo-day-kit.md](demo-day-kit.md), Part A |

**Still to make:** the recorded video and a second laptop with the app ready. Test the no-internet plan with Wi-Fi off. We only saw that no outside request was made; we did not unplug the network.

## Rehearsal checklist

| Check | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Date | | | |
| Who spoke | | | |
| Who clicked | | | |
| Total time | | | |
| Over 3:00? | | | |
| Wi-Fi off? | | | |
| Empty data folder used? | | | |
| All screens matched the script? | | | |
| Passwords kept out of the recording? | | | |
| Numbers match the second sealed test (evaluation-final2.md)? | | | |
| Said "demo key" and "made up"? | | | |
| Problem found | | | |
| Fixed by | | | |
| Backup laptop tested by | | | |
| Video saved at | | | |
| Pictures saved at | | | |

This table is a record form. Write in it during each rehearsal. Empty cells mean that rehearsal has not happened yet.

## Six hard questions

For Demo Day, use the fuller and newer [judge Q&A](judge-qa.md). Answers 2 and 3 were updated on 12 December 2026 from the sealed results; the rest are from 9 December 2026.

**1. Does INEC use or support this?**
No. We have no agreement with INEC. Every notice and key is made up. The idea works only if real organisations choose to sign.

**2. How good is the matching?**
Not proven on real messages. On the third sealed test (240 AI-written texts, run once on `29fb335`), the matcher found 102 of 150 known claims (68.0% recall, 95% range 60–75%), and 102 of its 104 answers were right (98.1% precision, 93–99%). But 45 of the 53 fact-checks were drafted by AI and give voters no verdict until two people approve them, so on the fourth sealed test (320 texts, run once on `ef81fe2`) voters were shown 6 verdicts, all right, with recall 3.2% (6 of 190). On the organisers' 300 claims it matched 159, but we wrote those fact-checks after reading that data: coverage, not skill. Previous run (second sealed test, 9 December): 30 of 192 found (15.6%), 30 of 30 right. The test texts are made up, and we have no record of a native-speaker check of them.

**3. Can it call a true message false?**
Yes, if a person makes a mistake, or if it matches the wrong fact-check. In the third sealed test it gave 2 wrong answers out of 104, both on messages saying the opposite of a fact-check; in the fourth, voters got 0 wrong verdicts on 320 texts. That does not prove it never will. Also, on a sealed altered-notice test, 14 of 1,103 harmless forwarded copies (1.3%) were wrongly called altered. Before the 12 December fix, 463 (42.0%) were not called official, 458 of them called altered. We keep a log, show the source, and send unsure cases to a person. We still need an appeal route.

**4. What if nobody signs notices?**
Then "official" answers are not possible. Tabbat can still match known rumours and send others to people. Getting signers is our biggest risk. We have none.

**5. What happens when there are too many rumours?**
It slows down and fills up. With 2,000 waiting messages and 10 arriving at once, half the answers took 1,068 ms or less. After that it drops low-risk messages. It runs on one server. We have a database plan, but we have not built it. The bigger limit is people: we have not measured how fast fact-checkers can work.

**6. Can someone steal a key, or use this against one party?**
A stolen key could sign false notices until it is withdrawn. Today keys sit on the server, encrypted with a key from the environment, so it is a prototype. Keys must move to special hardware. It follows claims, not people, and every decision is logged. It also needs outside reviewers and a public policy.

## Pictures needed (after all fixes)

The pictures taken so far, with captions, are in [screenshots/README.md](screenshots/README.md). This was the original list. Retake any that changed in the final version, with an empty data folder. Show no password.

1. Check a Message, before any check
2. Official answer
3. Altered answer with the changed date
4. Outdated answer with the current notice
5. Published fact-check in Pidgin
6. New rumour with a ticket
7. Social Feed with a Tabbat reply
8. Issuers: the signed code
9. Fact-Checkers: a draft being edited, before publishing
10. Check a Message after publishing
11. Phone: USSD in Hausa
12. Registry: intact, and broken after the tampering switch
13. Transparency with the final numbers
14. Home page on a phone, in light and dark
