# Demo Day kit

Use this on the day, together with the [demo kit](demo-kit.md) (setup and rehearsal), the live [demo script](demo-script.md) and the [demo video script](demo-video-script.md).

> **The demo is invented.** The election date in it, 20 February 2027, is **not the real date**. Tabbat is a prototype. It is not an INEC service, and INEC has not endorsed it. Say this at the start.

## Part A. Offline fallback

If the venue has no internet, or the main laptop fails, use one of these, in this order.

### 1. The laptop's own copy, without Docker (preferred)

This is what we rehearse with. After `npm install`, it needs no internet. The fonts are in the app, and the AI draft uses a fixed template when no model is set up.

```bash
cd tabbat
npm run reset      # deletes the local data folder: only on a copy you do not need
npm run build
npm start          # then open http://localhost:3000
```

Staff accounts on a local copy: run `npm run staff -- demo` once. It makes sample accounts and prints their passwords once. Keep passwords off the screen and out of any recording.

### 2. Local Docker run (backup laptop)

Docker packs the app and everything it needs into one image. Build the image **while you still have internet**, because the build downloads Node.js and the npm packages. After that, it runs offline.

Build once, online:

```bash
cd tabbat
docker build -t tabbat .
```

Run, offline. This starts the app only, without the optional AI model or voices:

```bash
export TABBAT_KEY_ENCRYPTION_KEY="$(openssl rand -base64 32)"   # keep it for the next start
docker run --rm -p 3000:3000 -v tabbat-demo:/app/data -e TABBAT_KEY_ENCRYPTION_KEY tabbat
```

Then open `http://localhost:3000`.

Things to know:

- The image starts in **public demo mode**. Voters' pages work (check, phone simulator, registry, transparency). Staff pages (Issuers, Fact-Checkers) are closed.
- To open the staff pages, start it with public demo mode off, then open `/staff` and make the first admin with the one-time setup code printed in the log. Do not show passwords on screen:

  ```bash
  docker run --rm -p 3000:3000 -v tabbat-demo:/app/data \
    -e TABBAT_KEY_ENCRYPTION_KEY -e TABBAT_PUBLIC_DEMO=false tabbat
  ```

- To start again with fresh demo data, remove the volume: `docker volume rm tabbat-demo`.
- **We have not tested this.** Docker was not installed on the laptops we used. Test it on the backup laptop, with Wi-Fi off, before Demo Day.
- Do not use `docker compose up` for the offline fallback. It also starts the AI model, which is downloaded on first start.

### 3. The recorded clip

Plan:

1. Record it from the final version, following [demo-video-script.md](demo-video-script.md). It must be 3 minutes or less.
2. Export an MP4 at 1920 × 1080.
3. Keep **two offline copies**: one on the presenting laptop's desktop and one on a USB stick. Also keep the submitted video link, for when there is internet.
4. Open the file once on the backup laptop to check that it plays without internet.
5. If you play the clip, say so: "This is a recording of the same demo."

### 4. Pictures

If nothing else works, show the screenshots listed in [demo-kit.md](demo-kit.md), "Pictures needed", and tell the story.

## Part B. Answer sheet for hard questions

Short, honest answers. If you do not know, say so. Do not give numbers from memory: the current figures are in [evaluation-final2.md](evaluation-final2.md) (the clean sealed test), [evaluation-final.md](evaluation-final.md) and [evaluation-report.md](evaluation-report.md). In short: 30 of 192 known claims found (15.6% recall), all 30 answers right, measured on 9 December 2026.

**1. What if INEC never signs its notices?**
Then Tabbat cannot say "official" about an INEC notice, and it cannot show what was changed in a fake INEC notice. That is our biggest risk, and we have no agreement with INEC today. Tabbat would still do two things. Other bodies, such as observer groups and newsrooms, could sign their own notices. And messages would still be passed to fact-checkers, with a ticket for the voter. But the main value depends on real signers.

**2. How big is the fact-check archive?**
Still small: 43 fact-checks. 8 are invented for the demo. 35 are real, published fact-checks by CDD West Africa and DUBAWA, chosen by a team member from 66 candidates. For each we keep only the claim and a summary in our own words, the outlet's verdict, the date and a link. We still need the outlets' permission before any public launch. The archive also grows each time a fact-checker publishes an answer in the app.

**3. Why not just use a keyword list?**
For sorting the review queue, a keyword list is good. On the organisers' claims it did better than our ranking, and we say so. Answering a voter is different. A wrong answer is worse than no answer. In our sealed test, a simple word-overlap method found a few more claims (21.9% against 15.6%), but about half of its answers were wrong (48.8% precision). Tabbat gave no wrong answers. And no keyword list can prove a notice is official or show which words were changed. Signatures do that.

**4. How do you stop misuse?**
- Tabbat answers questions about the voting process. It follows claims, not people or parties.
- Monitoring refuses partisan topics. The word list can miss names.
- It never decides a claim is false. Only a signed-in fact-checker can publish a verdict, and actions are logged.
- When unsure, it gives no verdict.
- A stolen signing key could sign false notices until it is withdrawn.

Each staff member has their own account and role, every approval is logged with a name, and the signing keys are encrypted on the server. One approver can still publish alone, and there is no two-step sign-in. Before any real use we need two-person approval, a second sign-in factor, keys in special hardware, and an outside security audit. See [safety-and-limitations.md](safety-and-limitations.md).

**5. What does it cost to run?**
Little for a demo, much more with SMS. See [growth-cost-pilot.md](growth-cost-pilot.md). It has estimates from public price pages, not quotes. The estimate is about $13 a month for a small public demo, and about $117 for a one-month pilot without SMS. SMS replies would cost far more than everything else. The biggest real cost is people: trained fact-checkers, and we have not measured how fast they can work.

**6. Why will people trust it?**
We do not ask people to trust Tabbat's opinion. It shows its work: the signed text, the exact words that changed, and who wrote each fact-check. Anyone can check the signed list, and the phone apps check every signature themselves. When it does not know, it says so. We publish our weak results too. But trust has to be earned. That needs real signers, native-speaker review, and testing with real voters, which we have not done yet.

## Part C. Things never to say

- Do not say INEC uses, supports or endorsed Tabbat.
- Do not say the demo date is real.
- Do not call any party, candidate or other team wrong.
- Do not say Tabbat "detects fake news". It checks signatures and finds earlier fact-checks.
