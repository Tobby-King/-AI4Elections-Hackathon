# Tabbat

**Tabbat checks whether an election message was really signed by the body it names, and hands anything it cannot prove to a person.** Track 1 (Information Integrity), team 10x Brains. A prototype with invented data: not an INEC service. **[Live demo](https://tabbat-production.up.railway.app/check)** (invented data, no sign-in) · **[Demo video, 2:53](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4)** ([subtitles](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09))

**Submission package, one click each:** [Live demo](https://tabbat-production.up.railway.app/check) · [Demo video](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) · [Problem statement](tabbat/docs/problem-statement.md) · [Methodology](tabbat/docs/methodology.md) · [Evaluation and evidence](tabbat/docs/evaluation-final4.md) · [Model card](tabbat/docs/model-card.md) · [Safety and limitations](tabbat/docs/safety-and-limitations.md) · [Datasheet](tabbat/docs/datasheet.md) · [Licence (MIT)](LICENSE) · [Full checklist](tabbat/docs/template-checklist.md)

**Results (sealed sets, scored once).** Every test text is invented (written by AI, or made by a script from our invented notices), so real messages will do worse. Details and older runs: [Results](#results).

| Sealed test | Result |
|---|---|
| [Altered notices](tabbat/docs/altered-notice-sealed.md) (12 Dec) | 0 of 717 tampered copies called official. Harmless forwarded copies wrongly called altered: 1.3% (14 of 1,103). Before the fix 42.0% (463) were not called official, 458 of them called altered |
| [Claim matching](tabbat/docs/evaluation-final3.md) (`final3`, `29fb335`) | Recall 68.0% (102 of 150), precision 98.1% (102 of 104) |
| [What voters see](tabbat/docs/evaluation-final4.md) (`final4`, `ef81fe2`) | 6 verdicts in 320 texts, 6 right (100%, range 61–100%), recall 3.2%: the 45 AI-drafted fact-checks give no verdict until two people review them |
| [Triage](tabbat/docs/evaluation-triage.md) (12 Dec) | 188 reads to find 80% of harmful messages; 7-word English keyword list 331, random 334. That list is about as good as random here, so beating it is a low bar; on the organisers' English claims Tabbat only ties it |

## About this entry

- **Live demo:** https://tabbat-production.up.railway.app/check (public demo mode: invented data, no sign-in, staff tools closed. Tabbat's own self-hosted model and voices are on; paid services are off. [How it is hosted](tabbat/docs/railway-deploy.md))
- **Demo video (2:53):** [watch or download](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) · [release page with subtitles](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09). Narration is a computer voice.
<!-- TODO(team): upload tabbat-v4.mp4 (with tabbat-v4.srt) to YouTube (unlisted is fine), then replace the "Demo video" link above, the one in "Submission package" below and the row in the package table with the YouTube link and the new length, and paste the same link into the submission form. -->
- **App folder:** [`tabbat/`](tabbat/). Full guide: [tabbat/README.md](tabbat/README.md)

> **Prototype with invented data.** Tabbat is not an INEC service, and INEC has not endorsed it. The demo's election date, 20 February 2027, is made up. Do not use Tabbat for real voting decisions.

## What sets Tabbat apart

- **It checks signatures.** Issuers sign each notice with Ed25519 and add it to a public, hash-chained registry ([`src/lib/registry.ts`](tabbat/src/lib/registry.ts)). Anyone, including the phone apps, can check the whole list again. (A signature is a code that only the real sender can make, and that anyone can check.) The keys are demo keys: no real issuer signs notices yet.
- **Native iPhone and Android apps.** The phone apps check the signatures on the device itself. Release builds are pinned to the hosted demo's registry key and open that demo by default, so they refuse any other registry. Debug builds are unpinned, for testing against a local server. Another operator re-pins with [`scripts/pin-operator-key.mts`](tabbat/scripts/pin-operator-key.mts). See [iPhone](tabbat/ios/README.md) and [Android](tabbat/android/README.md).
- **Feature phones too.** People without smartphones can check by USSD and SMS. In this prototype these run in a simulator at `/phone`, and through test webhooks.
- **A person decides when it is unsure.** Tabbat never calls a claim false on its own. If there is no signature and no earlier fact-check, it says "not verified" and opens a ticket for a person.

## How it works

1. **Was this message signed?** Tabbat looks for the notice in a signed list (the registry). The answer is official, altered or outdated.
2. **Has a person already fact-checked this claim?** Tabbat shows the published fact-check and its source.
3. **Neither?** Tabbat says "not verified" and sends the message to a fact-checker.

Only a signature can say "official". Only a person can decide that a claim is false.

## Run it

You need Node.js 22.13 or newer (check with `node -v`). Older versions lack the built-in SQLite module the app uses. No database, paid service or internet connection is needed.

```bash
cd tabbat
npm install
npm run dev
```

Open http://localhost:3000. The checker is at http://localhost:3000/check. Demo data appears by itself. For the staff pages, run `npm run staff -- demo` once: it makes sample accounts and prints their passwords (local copies only).

Automatic checks:

```bash
npm test
npm run typecheck
npm run build
```

### With Docker

The public demo setup runs the app and Caddy (a web server that adds HTTPS). Staff pages, AI, voices and outside channels are off in it. (The hosted demo on Railway differs in one way: it also runs Tabbat's own model and voices, with `TABBAT_DEMO_OWN_AI=true`.)

```bash
cd tabbat
echo "TABBAT_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)" > .env   # encrypts the signing keys; keep it
docker compose -f docker-compose.demo.yml up -d --build
```

Then open http://localhost/check. To stop it: `docker compose -f docker-compose.demo.yml down`. Docker was not installed on our laptop, so we did not run `docker compose` ourselves. The live demo is built from a near copy of the same image on Railway ([railway-deploy.md](tabbat/docs/railway-deploy.md)). See [tabbat/docs/aws-deploy.md](tabbat/docs/aws-deploy.md) for the full setup and how to put the public demo online.

## Screenshots

Invented demo data, not an INEC service. All 49 pictures, with captions and failure cases marked: [docs/screenshots/](tabbat/docs/screenshots/README.md).

| A changed "INEC notice" is caught, with the changed words | The real notice is official |
|---|---|
| ![Altered notice with word differences](tabbat/docs/screenshots/web-check-altered-diff.png) | ![Genuine notice verified as official](tabbat/docs/screenshots/web-check-genuine-official.png) |
| **A Pidgin rumour matched to an invented fact-check** | **No match: no verdict, handed to a person with a ticket** |
| ![Pidgin rumour matched to a fact-check](tabbat/docs/screenshots/web-check-pidgin-factcheck.png) | ![No match, ticket for a person](tabbat/docs/screenshots/web-check-no-match-ticket.png) |
| **Phone over USSD, in Hausa** | **Results published openly, weak spots included** |
| ![USSD check in Hausa](tabbat/docs/screenshots/web-phone-ussd-verified-hausa.png) | ![Transparency page](tabbat/docs/screenshots/web-transparency.png) |

| iPhone: official, checked on the phone | iPhone test build pinned to another key: this server is refused | Android: a changed notice |
|---|---|---|
| ![iPhone verified](tabbat/docs/screenshots/ios-check-verified.png) | ![iPhone wrong registry](tabbat/docs/screenshots/ios-registry-wrong-key.png) | ![Android altered](tabbat/docs/screenshots/android-check-altered.png) |

Release builds are pinned to the hosted demo's key, so they refuse another registry as in the middle picture. Debug builds are unpinned for local testing and trust the key the server sends.

A known failure, shown on purpose: on 9 December the same "election postponed" rumour in Hausa was **not** matched and went to a person ([picture](tabbat/docs/screenshots/web-check-hausa-rumour.png)). Since the matcher changes of 11 December the live demo matches it (checked 12 December). Hausa recall was 15.6% on the second sealed set and 63.3% on the third ([evaluation-final3.md](tabbat/docs/evaluation-final3.md)).

## Submission package

| Item | Where |
|---|---|
| Problem statement | [tabbat/docs/problem-statement.md](tabbat/docs/problem-statement.md) |
| Methodology | [tabbat/docs/methodology.md](tabbat/docs/methodology.md) |
| Evidence and evaluation (with metrics) | Sealed, run once: [what the voter sees (`final4`)](tabbat/docs/evaluation-final4.md), [matching (`final3`)](tabbat/docs/evaluation-final3.md), [altered notices](tabbat/docs/altered-notice-sealed.md), [triage](tabbat/docs/evaluation-triage.md). Earlier: [second sealed matching test](tabbat/docs/evaluation-final2.md), [first sealed test](tabbat/docs/evaluation-final.md), [evaluation report](tabbat/docs/evaluation-report.md), [claims tests](tabbat/docs/evaluation-claims.md), [edited notices test](tabbat/docs/altered-notice-test.md), [load test](tabbat/docs/load-test.md) |
| Test sets | [tabbat/scripts/eval-sets/](tabbat/scripts/eval-sets/) and [tabbat/scripts/eval-data.ts](tabbat/scripts/eval-data.ts). All synthetic (invented) |
| Failure cases | [tabbat/docs/matching-errors.md](tabbat/docs/matching-errors.md), and "Main limits" in [tabbat/README.md](tabbat/README.md#main-limits) |
| Screenshots | [tabbat/docs/screenshots/](tabbat/docs/screenshots/README.md): 49 pictures of web, USSD/SMS, iPhone and Android, failure cases marked, including the [two-person rule and two-step sign-in](tabbat/docs/screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) on a local copy |
| Model/System Card (template `MODEL_CARD.md`) | [tabbat/docs/model-card.md](tabbat/docs/model-card.md) |
| Safety and Limitations (template `SAFETY_AND_LIMITATIONS.md`) | [tabbat/docs/safety-and-limitations.md](tabbat/docs/safety-and-limitations.md), [threat model](tabbat/docs/threat-model.md) |
| Data Sheet (template `DATASHEET.md`) | [tabbat/docs/datasheet.md](tabbat/docs/datasheet.md) |
| Architecture (template `ARCHITECTURE.md`) and API | [tabbat/docs/architecture.md](tabbat/docs/architecture.md), [tabbat/docs/api.md](tabbat/docs/api.md) |
| Demo script | [tabbat/docs/demo-script.md](tabbat/docs/demo-script.md), [3-minute video script and shot list](tabbat/docs/demo-video-script.md), [Demo Day kit and answers to hard questions](tabbat/docs/demo-day-kit.md) |
| Demo video | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) (2:53, computer-voice narration, subtitles in the [release](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09)) |
| AI use | [AI declaration](tabbat/docs/ai-assistance-disclosure.md): what AI does in Tabbat, and the AI tools used to build it |
| Licence | [MIT](LICENSE) for our own work, also in [tabbat/LICENSE](tabbat/LICENSE). Other files keep their own licence: see [NOTICE](NOTICE) and below |

## Results

Claim matching was re-measured on 11 and 12 December 2026. **Each number names the commit it comes from.** All test data is synthetic. The new fact-checks, the development sets and the sealed sets `final3` and `final4` were all AI-drafted in the same two days, so the matching numbers are an upper bound for that kind of text, not a measure on real messages. Ranges are 95% Wilson ranges. Full tables and caveats: [tabbat/README.md](tabbat/README.md#results), [evaluation-final4.md](tabbat/docs/evaluation-final4.md) and [evaluation-final3.md](tabbat/docs/evaluation-final3.md).

**In short:** recall was 68% on the 45 new fact-checks (AI-written test, `final3`) and 15.6% on the original 8 (second sealed set). No person has reviewed the 45 new fact-checks yet, so **voters are not shown verdicts from them**: such a message goes to a fact-checker with a ticket. What a voter sees today comes from the 8 reviewed fact-checks only.

| Test | Result |
|---|---|
| Signature check | Only the signed text is called official. A short list of harmless forwarding changes is allowed: spacing, capitals, forwarding banners, common emoji added when forwarding, *bold* marks, date and time formats, and a dropped correct weekday. 0 of 4,470 edited notices were wrongly called official. Some punctuation changes are still ignored ([Main limits](tabbat/README.md#main-limits)) |
| Altered-notice check | All 4,470 edits caught. New sealed test: 0 of 717 tampered copies called official; 14 of 1,103 harmless copies (1.3%) wrongly called altered; before the fix 463 (42.0%) were not called official, 458 of them called altered |
| **What the voter sees: fourth sealed test (`final4`), run once on `ef81fe2`, the shipped setting** | 320 new texts in 5 languages. 130 (40.6%) should get no answer, including 50 near misses. **6 verdicts shown, 6 right: precision 100% (61–100%). 0 wrong verdicts on 320 texts.** Recall 3.2% (6 of 190), because only the 8 reviewed fact-checks may give a verdict. With 6 answers this cannot show 99% precision |
| **Matching, third sealed test (`final3`), run once on `29fb335`, before the review rule** | 240 texts. **102 of 150 found: recall 68.0% (60–75%). 102 of 104 right: precision 98.1% (93–99%).** No answer for 56.7%. 2 wrong, both messages saying the opposite of a fact-check. 45 new fact-checks: 94 of 122 found. Original 8: 8 of 28 |
| Same, by language (recall / precision) | English 73.3% / 100%, Pidgin 86.7% / 100%, Hausa 63.3% / 100%, Yorùbá 53.3% / 94.1%, Igbo 63.3% / 95.0% |
| Matching on development sets at the shipped setting (`ef81fe2`) | dev4, dev3, validation and the older test set, 931 texts: 310 right, **0 wrong**, recall 50.3%. Tuned on these sets, so not a fair test |
| Previous run (commit `8e1d987`): second sealed test, clean | 30 of 192 found: recall 15.6% (11–21%), precision 100% (89–100%). Reworded 0 of 48, chat style 0 of 48 |
| Older sealed sets re-run on `29fb335` (not clean) | Second set: precision 96.8% (1 wrong); first set: 81.3% (3 wrong). Not re-scored after the later fixes ([evaluation-rerun-2026-12-11.md](tabbat/docs/evaluation-rerun-2026-12-11.md)) |
| Organisers' 300 claims | **Previous run: 0 matched. Now: 159 matched, each to the fact-check we wrote for that pattern. This is coverage, not skill:** we wrote 5 fact-checks after reading this data. None of the 159 is shown as a verdict yet, because those fact-checks are unreviewed. 132 of the 300 are labelled true or unverifiable, so no answer is right for them. The 300 come from 9 sentence patterns |
| Triage (reading order) | New sealed triage test (420 messages, 5 languages): 188 reads to find 80% of harmful messages; a 7-word English keyword list needs 331, random 334. On this multilingual set the 7-word English keyword list does about as well as random order (331 against 334 reads), so beating it is a low bar; on the organisers' English claims Tabbat only ties it. On the organisers' 300 claims it now ties the keyword list (137 each; was 184 vs 136). Synthetic data, simulated reading time ([evaluation-triage.md](tabbat/docs/evaluation-triage.md)) |
| Load test, before (`cd7f94f`) and after SQLite (`a8b2dd6`) | 100 checks at once: about 230–300 answers a second before, 865–1,048 after, 0 errors. One laptop, demo scale |
| `npm audit` | 0 known problems |

No editor or native speaker has checked the 45 new fact-checks or their translations. Messages Tabbat cannot match go to a person.

## Rules we follow

- Nonpartisan. Tabbat does not favour any party or candidate.
- No contact with live electoral systems such as INEC's IReV.
- No scraping. The news, X, Telegram and browser collectors in the Monitoring code are off by default and in the live demo, and stay off for the hackathon ([what each would collect](tabbat/docs/safety-and-limitations.md#collectors-that-stay-off)).
- Synthetic, public or authorised data only. The demo notices are invented.
- People make every decision that matters. Tabbat never gives a true or false verdict on its own when it is unsure.
- Limits are written down. See [safety and limitations](tabbat/docs/safety-and-limitations.md).

## The hackathon

This repository started from the organisers' public repository for the **#AI4Elections Hackathon**, run by Rise Networks. Their original README, with the challenge briefs, starter data and notebooks, is now at [docs/00_hackathon_template_README.md](docs/00_hackathon_template_README.md).

- Challenge rules: [docs/01_technical_briefs/](docs/01_technical_briefs/)
- Starter data: [data/synthetic/](data/synthetic/)

## Licences

- **Tabbat (the `tabbat/` folder):** [MIT](LICENSE) (same text in [tabbat/LICENSE](tabbat/LICENSE)), except the fonts in `tabbat/public/fonts/` (SIL Open Font License 1.1) and the npm packages, which keep their own licences.
- **Organisers' files:** code under MIT, documentation and synthetic data under CC BY 4.0, as stated in [their README](docs/00_hackathon_template_README.md#licences).
