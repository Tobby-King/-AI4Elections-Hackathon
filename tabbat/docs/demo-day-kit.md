# Demo Day kit

For Demo Day and live judging, 15 to 16 December 2026. Rewritten 11 December 2026. Use it with:

- the [live demo script](demo-script.md): what to click, what to type, what appears, and what to say;
- the [judge Q&A](judge-qa.md): short, honest answers to the questions judges are likely to ask;
- the [demo kit](demo-kit.md): setup and the rehearsal record form;
- the [demo video script](demo-video-script.md).

> **The demo is invented.** Its election date, 20 February 2027, is **not the real date**. Tabbat is a prototype with invented data. It is not an INEC service, and INEC has not endorsed it. Say this at the start.

**Headline numbers were filled in on 12 December 2026** from the sealed result files, each scored once. Each number and its source: [demo-script.md, "Numbers used"](demo-script.md#numbers-used). If main changes after that, check them again; never re-run a sealed set to get a new number.

## Links and key facts

Links and counts live here only. The script and the Q&A point to this table, so a change is made once.

| What | Where or how many |
|---|---|
| Live demo | https://tabbat-production.up.railway.app (Railway, public demo mode: no sign-in, staff pages closed). Hosting: [railway-deploy.md](railway-deploy.md) |
| Live demo pages used | `/check`, `/phone`, `/registry`, `/transparency`. Closed on the live demo (redirect to `/staff-closed`): `/staff`, `/review`, `/issuer`, `/monitor` |
| Health check | https://tabbat-production.up.railway.app/api/health. On 11 December it returned `{"ok":true,"registryEntries":15,"model":"connected","voices":"28 available"}` |
| Demo video | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) (2:53, computer voice). Subtitles on the [release page](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09) |
| Screenshots | [screenshots/README.md](screenshots/README.md) |
| Fact-check archive | Live: 53 invented fact-checks (`/api/transparency` reported `"factChecks":53` on 12 December): 8 reviewed, and 45 AI-drafted that give voters no verdict until two team members approve them ([kits/editor-review.md](kits/editor-review.md)). 35 real public fact-checks (22 CDD West Africa, 13 DUBAWA) are prepared but switched off until the outlets give written permission |
| iPhone app | TestFlight build 202612091912. Release builds are pinned to the hosted demo's registry key and open the hosted demo by default |
| Android app | [android-test-build release](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/android-test-build). Pinned to the hosted demo's key, like the iPhone release build |
| WhatsApp, Telegram, SMS and USSD gateways | Built, **not connected** on the live demo (`/api/channels`). The `/phone` page is a simulator of SMS and USSD |
| Check code of the signed election notice | `TB-K4Z3` |

## What works with no network and no live AI

This decides the fallback. Checked on 11 December 2026.

| Part | Live demo, no venue internet | Local copy on the laptop, no internet | Notes |
|---|---|---|---|
| `/check`: official, altered with word diff, outdated, fact-check match, abstain with ticket | No | **Yes** | No AI is used for any of these. Same seed data and the same check code `TB-K4Z3` as the live demo |
| `/phone`: SMS and USSD simulator, all five languages | No | **Yes** | |
| `/registry`: **Verify** and **Simulate tampering** | Yes, **if the page was loaded before the network dropped** | **Yes** | The checking runs in the browser. Needs a browser with Ed25519 in WebCrypto (recent Chrome or Safari); otherwise it checks hashes and links only and says so |
| `/transparency` | No | Yes, but the visit counts start from zero | The evaluation numbers come from the repo's files, so they match |
| Staff pages: `/issuer`, `/review` | Closed | **Yes**, after `npm run staff -- demo` | |
| AI draft for fact-checkers | Yes (model connected) | Fixed template, no model | Fine: the point is that a person must rewrite it |
| Read aloud | Server voices | The device's own voices | |
| iPhone and Android apps | Installed builds (TestFlight 202612091912 and the current APK): need a connection. **New builds from the `sprint-offline-apps` change, once installed:** yes, against the signed list the phone saved while online | **Not with release builds.** They are pinned to the hosted demo's key, and a local copy has its own key, so they show **Wrong registry** | See the beat 3 note below. Until the new builds are on the phones, do not promise an offline app check |

## Failure plan

Use these in order. Each step needs less than the one before.

### 1. The live demo (normal path)

Needs venue internet or a phone hotspot. Bring a phone hotspot with data as the first backup for venue Wi-Fi.

### 2. The laptop's own copy (no internet, no live AI)

The whole script except beat 3's phone app part runs on it. Say: "This is the same app on my laptop, with no internet."

**Beat 3 note: offline check in the phone app.** New iPhone and Android builds keep the last signed list that passed every check on the phone, check it again on every read, and use it to check messages when there is no connection. The answer says so: "No connection. Checked against the signed list saved on 11 Dec, 14:02", with a warning when the copy is over 7 days old. This becomes possible in the demo only **once the new builds are installed** on phone A (a human step: see [human-steps.md](human-steps.md#offline-phones-11-december-2026)). The builds installed on 11 December do not have it. Once installed: open the app once online (Home is enough to save the list), then switch to airplane mode and check the altered message in the app. Expected: **Altered.** with the changed words, the saved-list line, and "The notice below was checked on this phone". Offline, the app finds only signed notices and their codes: no fact-checks and no tickets.

It needs **Node.js 22.13 or newer**. Many laptops have an older default `node`; check with `node -v`. On a Mac with Homebrew: `brew install node@22` and `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`.

Do this **the day before, with internet**, then test it with Wi-Fi off:

```bash
cd tabbat
npm ci                                           # needs internet, once
npm run build
openssl rand -base64 32 > ~/tabbat-demo-kek      # once; keep this file
export TABBAT_KEY_ENCRYPTION_KEY="$(cat ~/tabbat-demo-kek)"
export TABBAT_DATA_DIR="$HOME/tabbat-demo-data"  # a fresh folder, not your working data
npm start                                        # then open http://localhost:3000/check
```

- `npm start` runs the production build and **refuses to start without `TABBAT_KEY_ENCRYPTION_KEY`** (it encrypts the signing keys at rest). Use the same key every time with the same data folder.
- Next.js prints a warning that `next start` does not suit `output: standalone`. On 11 December the pages, styles and checks all worked anyway. If it fails on the day, use `npm run dev` instead: it needs no key, but each page is slow the first time it opens, so open every page once before the talk.
- Staff pages (only for the longer slot): run `npm run staff -- demo` once, with the same environment. It prints a password for each sample account, once. Tunde can approve; Amina cannot. Keep passwords off the screen.
- Sign in at `http://localhost:3000`, not at the laptop's network address: signing in needs localhost or HTTPS.
- To start again with fresh data, delete the data folder you set in `TABBAT_DATA_DIR`. **Never run `npm run reset` in a folder whose data you need.**

On 11 December 2026 a local production copy (commit `04e9153`, Node 22.23.2) gave the same answers as the live demo for the altered notice (diff 20 → 27), the Pidgin rumour (fact-check), the new rumour (abstain and ticket) and the Hausa USSD code check. `/api/health` reported `"model":"not connected","voices":"device voices in use"`, as expected. We did not unplug the network for that run: test it with Wi-Fi off before the day.

**Docker** (backup laptop only): see [demo-kit.md](demo-kit.md) and the [deployment guide](aws-deploy.md). Build the image while you have internet. We have not tested Docker on our own laptops. Do not use `docker compose up` offline: it also starts the AI model, which downloads on first start.

### 3. The backup clip

A pre-recorded screen capture of **this** script, beats 1 to 6, on the final main. It does not exist yet: see [human-steps.md](human-steps.md), "Demo Day". Until it does, the fallback is the 2:53 demo video (it is an older run order, but it shows the same product).

- Keep **two offline copies**: one on the laptop's desktop, one on a USB stick. Play each once with Wi-Fi off.
- If you play it, say so: "This is a recording of the same demo."

### 4. Screenshots

If nothing else works, tell the story with these, in the script's order:

1. [web-check-altered-diff.png](screenshots/web-check-altered-diff.png): altered, with the changed words
2. [ios-check-altered.png](screenshots/ios-check-altered.png) or [android-check-altered.png](screenshots/android-check-altered.png): the same check on a phone
3. [web-registry-tampering-detected.png](screenshots/web-registry-tampering-detected.png): tampering caught
4. [web-phone-ussd-verified-hausa.png](screenshots/web-phone-ussd-verified-hausa.png): USSD in Hausa
5. [web-check-pidgin-factcheck.png](screenshots/web-check-pidgin-factcheck.png), then [web-check-no-match-ticket.png](screenshots/web-check-no-match-ticket.png): fact-check match, then abstain and ticket
6. [web-transparency.png](screenshots/web-transparency.png): the results, weak spots included

One picture is out of date: [web-check-pidgin-factcheck.png](screenshots/web-check-pidgin-factcheck.png) still says the Pidgin is an unreviewed draft; it was reviewed on 10 December 2026. Say so if you show it.

## Before the day

- [x] Fill every `{{...}}` placeholder in [demo-script.md](demo-script.md) and [judge-qa.md](judge-qa.md) from the final main (done 12 December; check again if main changes, and add the beat 6 "If the review was applied" line if the 45 drafts were reviewed).
- [ ] Rehearse the full script, timed, at least twice. Record the runs in the [demo kit's rehearsal form](demo-kit.md#rehearsal-checklist). Target 4:30.
- [ ] Re-run every sample in the script on the final live demo. If an answer changed (for example after matcher changes), update the script's "Expected" lines.
- [ ] Set up and test the local copy with Wi-Fi off (failure plan, step 2).
- [ ] Record the backup clip (failure plan, step 3) and copy it to the laptop and a USB stick.
- [ ] Phone A: install the TestFlight build (or Android APK), sign in to WhatsApp, and confirm that **Share** to Tabbat appears for a WhatsApp message.
- [ ] Phone B: a teammate's WhatsApp, with the altered notice saved in a note, ready to send.
- [ ] Phone A's browser: test **Verify** on `/registry` in airplane mode. If it says it cannot check signatures, update the browser or plan beat 3 part 2 on the laptop.
- [ ] Charge both phones, the laptop and a power bank. Pack a phone-to-laptop cable and an HDMI or USB-C adapter.

## Morning-of checklist

Do this at least 60 minutes before the slot.

- [ ] Open https://tabbat-production.up.railway.app/api/health. Expect `"ok":true` and `"registryEntries":15` (or the final count). If it fails, tell the coordinator, and plan to use the local copy. **Do not redeploy or change Railway settings on the day.**
- [ ] On the live `/check`, press **Date changed**, **Pidgin rumour** and **New rumour** once each. Check the answers match the script.
- [ ] On the live `/phone`, run the Hausa USSD check with `TBK4Z3`.
- [ ] Start the local copy and open `/check` on it, in a separate browser window. Leave it running.
- [ ] Test the venue Wi-Fi from the laptop and phone A. Have the hotspot ready.
- [ ] Laptop: notifications off, plugged in, screen 1280 × 800 or larger. Open the three live tabs: `/check`, `/phone`, `/transparency`.
- [ ] Phone A: Do Not Disturb on (WhatsApp from phone B still allowed), mirroring tested on the projector, browser tab open on the live `/registry`, brightness up.
- [ ] Phone B: altered notice ready to send; teammate knows the cue ("This is how it reaches a voter").
- [ ] The backup clip and screenshots folder open in the background.
- [ ] Placeholders filled; this kit and the Q&A printed or on a second screen.
- [ ] Say "demo key" and "made up" at least once each.

## Things never to say

- Do not say INEC uses, supports or endorsed Tabbat.
- Do not say the demo date is real.
- Do not say the app works offline, or that our WhatsApp bot answered. Say what the demo shows: the signature checks run on the phone; the notice travelled on ordinary WhatsApp.
- Do not call any party, candidate or other team wrong. Do not raise other teams unprompted. If a judge asks about Ẹ̀rí, use the complementary answer in [judge-qa.md](judge-qa.md).
- Do not say Tabbat "detects fake news". It checks signatures and finds earlier fact-checks.
- Do not say the translations or the tests are proven. Say what was checked, by whom, and when.
- Do not give numbers from memory. Read them from the filled script.
