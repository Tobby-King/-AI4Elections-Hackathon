# Demo Day kit

Use this on the day, with the live [demo script](demo-script.md), the [demo kit](demo-kit.md) (setup and rehearsal) and the [demo video script](demo-video-script.md). Updated 10 December 2026.

> **The demo is invented.** The election date in it, 20 February 2027, is **not the real date**. Tabbat is a prototype with invented data. It is not an INEC service, and INEC has not endorsed it. Say this at the start.

## Links and key facts

Keep links and counts here only. The other parts of this kit and the demo script point to this table, so a change is made once.

| What | Where or how many |
|---|---|
| Live demo | https://tabbat-production.up.railway.app/check (Railway, public demo mode: no sign-in, staff pages closed). How it is hosted: [railway-deploy.md](railway-deploy.md) |
| Demo video | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) (2:53, computer voice). Subtitles are on the [release page](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09) |
| Screenshots | [screenshots/README.md](screenshots/README.md) |
| Fact-check archive | 8 invented fact-checks, in use. 35 real public fact-checks (22 by CDD West Africa, 13 by DUBAWA) are prepared but switched off until the outlets give written permission |
| iPhone app | TestFlight build 202612091912. Release builds are pinned to the hosted demo's key and open it by default |
| Android app | A release test build is coming. Until then, use the [Android screenshots](screenshots/README.md) |

## Part A. Fallback plan

The live demo needs the internet. If the venue has no internet, the hosted demo is down, or the laptop fails, use one of these, in this order.

### 1. The laptop's own copy (preferred)

This is also where the staff parts of the demo run, because the hosted demo closes them. After `npm install`, it needs no internet. The fonts are in the app, and the AI draft uses a fixed template when no model is set up. It needs Node.js 22.13 or newer.

```bash
cd tabbat
npm install        # once, while you still have internet
npm run reset      # deletes the local data folder: only on a copy you do not need
npm run build
npm start          # then open http://localhost:3000/check
```

Staff accounts on a local copy: run `npm run staff -- demo` once. It makes sample accounts (admin, amina, tunde and one per issuer) and prints a new password for each, once. Tunde can approve; Amina cannot. Keep passwords off the screen and out of any recording. Public demo mode is off on a local copy, so the staff pages work.

### 2. Local Docker run (backup laptop)

Build the image **while you still have internet**, because the build downloads Node.js and the npm packages. After that, it runs offline.

```bash
cd tabbat
docker build -t tabbat .
export TABBAT_KEY_ENCRYPTION_KEY="$(openssl rand -base64 32)"   # keep it for the next start
docker run --rm -p 3000:3000 -v tabbat-demo:/app/data -e TABBAT_KEY_ENCRYPTION_KEY tabbat
```

Then open `http://localhost:3000`. The image starts in public demo mode, like the hosted demo: voters' pages work, staff pages are closed. To open the staff pages, add `-e TABBAT_PUBLIC_DEMO=false`, open `/staff`, and make the first admin with the one-time setup code printed in the log. To start again with fresh data: `docker volume rm tabbat-demo`.

**We have not tested Docker ourselves.** It was not installed on our laptops. Test it on the backup laptop, with Wi-Fi off, before Demo Day. Do not use `docker compose up` offline: it also starts the AI model, which downloads on first start.

### 3. The video

Use the demo video (see [Links and key facts](#links-and-key-facts)).

1. Download the MP4 before the day. Keep **two offline copies**: one on the laptop's desktop and one on a USB stick.
2. Play it once with Wi-Fi off, to check that it plays.
3. If you play it, say so: "This is a recording of the same demo."

### 4. Screenshots

If nothing else works, show the pictures in [screenshots/README.md](screenshots/README.md) and tell the story. A good order:

1. [web-check-genuine-official.png](screenshots/web-check-genuine-official.png): official
2. [web-check-altered-diff.png](screenshots/web-check-altered-diff.png): altered, with the changed words
3. [web-check-outdated-replaced.png](screenshots/web-check-outdated-replaced.png): outdated
4. [web-check-no-match-ticket.png](screenshots/web-check-no-match-ticket.png): no match, ticket for a person
5. [web-phone-ussd-verified-hausa.png](screenshots/web-phone-ussd-verified-hausa.png): basic phone, in Hausa
6. [web-registry-tampering-detected.png](screenshots/web-registry-tampering-detected.png): tampering caught
7. [ios-check-verified.png](screenshots/ios-check-verified.png) and [ios-registry-wrong-key.png](screenshots/ios-registry-wrong-key.png): iPhone, then the "Wrong registry" failure case
8. [web-transparency.png](screenshots/web-transparency.png): the results, weak spots included

Two pictures are older than today's app. [web-check-public-factcheck-cdd.png](screenshots/web-check-public-factcheck-cdd.png) shows a real CDD fact-check, and the real fact-checks are now switched off: do not show it. [web-check-pidgin-factcheck.png](screenshots/web-check-pidgin-factcheck.png) still says the Pidgin is an unreviewed draft; it was reviewed on 10 December 2026.

## Part B. Answer sheet for hard questions

Short, honest answers. If you do not know, say so. Do not give numbers from memory. The matching figures are in [evaluation-final2.md](evaluation-final2.md) (the clean sealed test).

**The numbers in one breath.** On the second sealed test, run once, Tabbat found 30 of 192 known claims (15.6% recall, 95% range 11–21%). All 30 answers were right: 0 wrong. It found 0 of 96 reworded and chat-style claims. This was measured on 9 December 2026 on commit `8e1d987`, before a stricter doubt check was added (`8c104c4`). That check can only hold back answers, so recall on today's code may be a little lower.

**1. Why is recall so low?**
On purpose, partly. A wrong answer to a voter is worse than no answer, so a strict check must agree on subject, action, place and time before Tabbat shows a fact-check. That is why it gave 0 wrong answers. The cost is that it misses most rumours, and every reworded or chat-style claim (0 of 96).
Finding the right fact-check is not the problem. A multilingual model put the right one first for 113 of 160 validation texts. But the strict check still said no, and adding that model to the app changed 0 of 440 answers ([embedding-experiment.md](embedding-experiment.md)).
We also tried a change that checks the key parts of a claim. It raised validation from 113 to 120 of 160. On the held-out set it stayed at 0 of 160, so we did not merge it. Matching is not good enough for real use, and we say so on the results page.

**2. Who reviewed the translations?**
Native speakers of Pidgin, Hausa, Yorùbá and Igbo. They asked us not to publish their names. On 10 December 2026 they checked every row of the app's wording in those languages and found it correct. They asked for no changes. Two limits: it was one reviewer per language, and the test texts were not part of the review. Details: [language-review.md](language-review.md).

**3. Can a fake server fool the phone app?**
Not the release build. It carries the hosted demo's public key. The phone checks every hash and signature itself, and accepts only a signed list that starts with that key. Any other server gets **Wrong registry**, and no answer is called proven. We can show this live (see the [demo script](demo-script.md)).
Limits: debug builds, for local testing, have no key, so they trust the server. A stolen operator key would pass. A new operator key needs a new app build. Details: [threat-model.md](threat-model.md), item 20.

**4. Do you have permission to use the fact-checks?**
We do not use them until we do. The hackathon rule allows real fact-checks only if the licence permits. Neither outlet publishes terms that clearly allow a stored archive: DUBAWA's terms forbid an unauthorised database of their content, and CDD West Africa publishes no terms. So the live archive holds only our invented fact-checks. The real ones are prepared, each as the claim, a short summary in our own words, the verdict, the date and a link, with credit to the outlet. They are switched off and ready to turn on after written permission. Counts: [Links and key facts](#links-and-key-facts).

**5. Who would run this? What is the path to adoption?**
Two kinds of partner, and we have neither today. First, a body that signs its own notices: an electoral body, or observer groups and newsrooms for their own notices. Second, a fact-checking group to run the review desk. The plan is a 2-week practice with made-up messages, then a 4-week closed web pilot with up to 50 invited people, then a review. It stops at the first false "official" answer. No party, candidate or campaign may pay for it or run it. See [growth-cost-pilot.md](growth-cost-pilot.md), section 3.

**6. What does it cost to host?**
The live demo runs on Railway, and the team pays for it. The hackathon gives only Azure credits and does not repay other hosting. For planning, our estimate from public price pages is about $13 a month for a small public demo, and about $117 for a one-month pilot without SMS. These are estimates, not quotes. SMS replies would cost far more than everything else. The biggest real cost is people: trained fact-checkers. See [growth-cost-pilot.md](growth-cost-pilot.md), section 2.

**7. Is this AI deciding what is true?**
No.
- "Official" comes from a signature check, not from AI.
- A fact-check verdict is published only by a signed-in person with the approver role. Tabbat only points to it.
- When Tabbat is not sure, it gives no verdict. It sends the message to a person and gives the voter a ticket. On the sealed test, 92.2% of texts got no answer.
- The optional AI only writes a first draft for a fact-checker. A person must edit and approve it.

One honest exception: when a new message matches an old fact-check, Tabbat shows it without a fresh human check. The person approved the verdict, not the match.

**8. What if INEC never signs its notices?**
Then Tabbat cannot say "official" about an INEC notice, or show what changed in a fake one. That is our biggest risk, and we have no agreement with INEC today. Other bodies could still sign their own notices, and messages would still go to fact-checkers with a ticket. But the main value depends on real signers.

**9. Why not just use a keyword list?**
For sorting the review queue, a keyword list did better than our ranking, and we say so. Answering a voter is different. On the sealed test, simple word overlap found a few more claims (21.9% against 15.6%), but about half its answers were wrong (48.8% precision). Tabbat gave no wrong answers. And no keyword list can prove a notice is official.

**10. How do you stop misuse?**
Tabbat follows claims, not people or parties. Only a signed-in person with the approver role can publish a verdict, and every action is logged with their name. Signing keys are encrypted on the server. Still missing: two-person approval, a second sign-in factor, keys in special hardware, and an outside security audit. See [safety-and-limitations.md](safety-and-limitations.md).

## Part C. Things never to say

- Do not say INEC uses, supports or endorsed Tabbat.
- Do not say the demo date is real.
- Do not call any party, candidate or other team wrong. Do not compare Tabbat with other teams.
- Do not say Tabbat "detects fake news". It checks signatures and finds earlier fact-checks.
- Do not say the translations or the tests are proven. Say what was checked, by whom, and when.
