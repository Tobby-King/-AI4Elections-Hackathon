<p align="center">
  <img src=".github/readme/banner.png" alt="Tabbat: Did INEC really send this? Tabbat checks the signature on an election message before you forward it. If it cannot tell, a person decides." width="100%">
</p>

<p align="center">
  <a href="https://tabbat-production.up.railway.app/check"><img alt="Live demo" src="https://img.shields.io/badge/Live_demo-open_the_checker-c6ff3d?style=for-the-badge&labelColor=0a0a0b"></a>
  <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09"><img alt="Demo video 2:53" src="https://img.shields.io/badge/Demo_video-2:53-c6ff3d?style=for-the-badge&labelColor=0a0a0b"></a>
  <a href="docs/01_technical_briefs/track1_information_integrity.md"><img alt="Track 1: Information Integrity" src="https://img.shields.io/badge/Track_1-Information_Integrity-4e6e00?style=for-the-badge&labelColor=0a0a0b"></a>
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/Licence-MIT-4e6e00?style=for-the-badge&labelColor=0a0a0b"></a>
  <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/actions/workflows/tabbat-ci.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Tobby-King/-AI4Elections-Hackathon/tabbat-ci.yml?branch=main&style=for-the-badge&label=tests&labelColor=0a0a0b"></a>
</p>

<p align="center">
  <b>#AI4Elections Hackathon 2026</b> · Track 1, Information Integrity · Team <b>10x Brains</b><br>
  <sub>The name comes from the Hausa <i>tabbata</i>: "to be certain".</sub>
</p>

> [!IMPORTANT]
> **Prototype with invented data.** Tabbat is not an INEC service, and INEC has not endorsed it. The demo's election date, 20 February 2027, is made up. The signing keys are demo keys: no real body signs notices with Tabbat yet. Do not use Tabbat for real voting decisions.

## ▶ Watch the demo

<p align="center">
  <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4">
    <img src=".github/readme/video-poster.jpg" alt="Play the 2 minute 53 second Tabbat demo video" width="820">
  </a>
  <br>
  <sub><a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4">Play or download the video (MP4, 2:53)</a> · <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09">release page with subtitles</a> · narration is a computer voice</sub>
</p>

<!-- TODO(team): when tabbat-v4.mp4 is uploaded, replace the two video links above, the "Demo video" badge and the package table row, and paste the same link into the submission form. -->

## Judges' guide

Every scoring criterion, and where to find the evidence for it. Click a row to open it.

<details open>
<summary><b>📋 Contents, by scoring criterion</b></summary>

<br>

| Weight | Criterion | Start here | Section |
|---:|---|---|---|
| 25% | Technical functionality and innovation | [Live checker](https://tabbat-production.up.railway.app/check), [architecture](tabbat/docs/architecture.md), [registry code](tabbat/src/lib/registry.ts) | [What it does](#what-it-does) · [How it works](#how-it-works) · [Results](#results) |
| 20% | Electoral relevance and practical usefulness | [Problem statement](tabbat/docs/problem-statement.md), [Track 1 fit](tabbat/docs/template-checklist.md) | [Why it matters](#why-it-matters) |
| 20% | Cybersecurity, privacy and responsible AI | [Safety and limitations](tabbat/docs/safety-and-limitations.md), [threat model](tabbat/docs/threat-model.md), [security check](tabbat/docs/security-check.md) | [Security and responsible AI](#security-privacy-and-responsible-ai) · [Rules we follow](#rules-we-follow) |
| 15% | Inclusion and multilingual | [Language review](tabbat/docs/language-review.md), [accessibility check](tabbat/docs/accessibility-check.md) | [Who can use it](#inclusion-languages-and-channels) |
| 15% | Scalability and feasibility | [Load test](tabbat/docs/load-test.md), [growth and cost](tabbat/docs/growth-cost-pilot.md), [hosting](tabbat/docs/railway-deploy.md) | [Scale and rollout](#scalability-and-feasibility) |
| 5% | Demonstration and documentation | [Video](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), [49 screenshots](tabbat/docs/screenshots/README.md) | [Submission package](#submission-package) · [Screenshots](#screenshots) · [Run it](#run-it) |

**Also:** [Main limits](#main-limits) · [AI use](#ai-use) · [Team](#team-and-licences) · [Full app guide](tabbat/README.md) · [Answers to hard questions](tabbat/docs/demo-day-kit.md)

</details>

<details>
<summary><b>✅ Required submission package: every item, one click each</b></summary>

<br>

<a id="submission-package"></a>

| Item | Status | Where |
|---|---|---|
| Working prototype | ✅ Live, no sign-in | [tabbat-production.up.railway.app/check](https://tabbat-production.up.railway.app/check), or [run it locally](#run-it) |
| Public fork, open licence | ✅ MIT | [LICENSE](LICENSE), [NOTICE](NOTICE) |
| Problem statement (1 page) | ✅ | [problem-statement.md](tabbat/docs/problem-statement.md) |
| Methodology | ✅ | [methodology.md](tabbat/docs/methodology.md) |
| Evidence: metrics and test sets | ✅ Sealed sets, run once | [Results](#results), [fourth sealed test](tabbat/docs/evaluation-final4.md), [third sealed test](tabbat/docs/evaluation-final3.md), [altered notices, sealed](tabbat/docs/altered-notice-sealed.md), [triage, sealed](tabbat/docs/evaluation-triage.md), [test sets](tabbat/scripts/eval-sets/) |
| Evidence: screenshots | ✅ 49 pictures | [screenshots/](tabbat/docs/screenshots/README.md) |
| Evidence: failure cases | ✅ | [matching-errors.md](tabbat/docs/matching-errors.md), [Main limits](#main-limits) |
| `MODEL_CARD.md` | ✅ | [model-card.md](tabbat/docs/model-card.md) |
| `SAFETY_AND_LIMITATIONS.md` | ✅ Signed 11 Dec 2026 | [safety-and-limitations.md](tabbat/docs/safety-and-limitations.md) |
| `DATASHEET.md` | ✅ | [datasheet.md](tabbat/docs/datasheet.md) |
| `ARCHITECTURE.md` and API | ✅ | [architecture.md](tabbat/docs/architecture.md), [api.md](tabbat/docs/api.md) |
| Demo video (3 min or less) | ✅ 2:53 | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4) |
| AI use declared | ✅ | [ai-assistance-disclosure.md](tabbat/docs/ai-assistance-disclosure.md) |
| Template checklist | ✅ | [template-checklist.md](tabbat/docs/template-checklist.md) |

</details>

---

## What it does

A forwarded message says *"INEC has moved the election to next week."* Is it real? Tabbat answers in three steps:

| | Question | Answer |
|:---:|---|---|
| **1** | **Was this message signed** by the body it names? | 🟢 **Official** · 🔴 **Altered**, with the changed words shown · 🟠 **Outdated**, with the newer notice |
| **2** | **Has a person already fact-checked** this claim? | 🟣 **Fact-checked**: the published fact-check and its source |
| **3** | **Neither?** | ⚪ **In review** ("Not verified, sent to fact-checkers"): no guess, a ticket for a person, and any current signed notice on the same topic |

**Only a signature can say "official". Only a person can decide that a claim is false.** The AI never calls a claim false on its own.

### What sets Tabbat apart

- **It checks signatures, not vibes.** Issuers sign each notice with Ed25519 and add it to a public, hash-chained registry ([`registry.ts`](tabbat/src/lib/registry.ts)). Anyone, including the phone apps, can re-check the whole list. (A signature is a code that only the real sender can make and that anyone can check.)
- **It catches altered copies.** A forwarded notice with one changed date or place is matched to its signed original and shown as **altered**, with the changed words highlighted.
- **Phone apps check on the device.** The iPhone and Android apps check the signatures themselves, and their release builds are pinned to the hosted demo's registry key, so they refuse any other registry. They also keep a signed copy of the registry, so they can say official, altered or outdated with no connection (English only, no fact-checks or tickets; the first check needs a connection). See [iPhone](tabbat/ios/README.md) and [Android](tabbat/android/README.md).
- **Basic phones too.** People without smartphones can check by USSD (a demo code, `*347*82#`; no real USSD code has been obtained) and SMS, in five languages. In this prototype these run in a simulator at [`/phone`](https://tabbat-production.up.railway.app/phone) and through test webhooks.
- **When unsure, a person decides.** No signature and no earlier fact-check means "In review": not verified, and a ticket for a fact-checker.
- **Results are public, weak spots included.** The [`/transparency`](https://tabbat-production.up.railway.app/transparency) page shows the headline results (what voters see on `final4`, triage, the organisers' claims), including the weak ones. Every number below is in the linked reports.

## How it works

```mermaid
flowchart LR
    M["📩 Forwarded message<br/>web · USSD · SMS · app"] --> S{"Signed notice<br/>in the registry?"}
    S -- "exact signed text" --> O["🟢 Official"]
    S -- "near copy, words changed" --> A["🔴 Altered<br/>(changed words shown)"]
    S -- "replaced by a newer notice" --> D["🟠 Outdated"]
    S -- "no" --> F{"Matches a fact-check<br/>a person approved?"}
    F -- "yes" --> C["🟣 Fact-checked<br/>(source shown)"]
    F -- "no, or unsure" --> N["⚪ In review<br/>not verified, ticket for a person"]
    N --> R["👥 Fact-checker queue<br/>(triage order)"]
    R -- "two people approve" --> F
    classDef ok fill:#c6ff3d,stroke:#4e6e00,color:#0b0f00
    classDef bad fill:#fde2e7,stroke:#c81e3a,color:#a8142e
    classDef warn fill:#fdecd3,stroke:#b45309,color:#92400e
    classDef fc fill:#e8e4fb,stroke:#5b4bc4,color:#4c3db3
    classDef nv fill:#f3f3ee,stroke:#66666c,color:#0a0a0b
    class O ok
    class A bad
    class D warn
    class C fc
    class N,R nv
```

More detail: [methodology](tabbat/docs/methodology.md) and [architecture](tabbat/docs/architecture.md). Next.js 15 and TypeScript, SQLite through Node's built-in `node:sqlite`, Ed25519 signatures, MinHash and a word diff for altered copies, and a claim matcher with abstention.

## Why it matters

Fake "INEC notices" with a changed date, a moved polling unit or a made-up postponement spread fastest in the days before a vote, and most are forwarded on WhatsApp or by SMS. Fact-checkers cannot reply to every copy, and a voter cannot tell a real notice from a well-made fake. Tabbat gives the real notice a signature anyone can check, so a copy can be proven official or altered in seconds, and it sends everything it cannot prove to a person. It covers Track 1 problems **1C** (provenance), **1B** (claim matching) and **1A** (claim triage). Full statement: [problem-statement.md](tabbat/docs/problem-statement.md).

## Results

All numbers come from **sealed test sets**: each set was frozen, and its SHA-256 recorded, before tuning, then scored once (the altered-notice set once per code version). Every row names its source. **All test text is synthetic, and most of it was drafted by AI**, so real messages will do worse. Ranges are 95% Wilson ranges; where cases share a notice, the true ranges are wider.

| Test | Result | Source |
|---|---|---|
| **Tampered notices wrongly called official** (sealed set) | **0 of 717** (0.0%, range 0.0–0.5%). 714 of 717 answered "altered" with the right original | [altered-notice-sealed.md](tabbat/docs/altered-notice-sealed.md) |
| **Harmless forwarded copies wrongly called altered** (sealed set) | **1.3%** (14 of 1,103). Before the 12 Dec fix: 42.0% | same |
| Edited notices called official (development set, not held out) | 0 of 4,470 | [altered-notice-test.md](tabbat/docs/altered-notice-test.md) |
| **What the voter sees** (fourth sealed set, `final4`, run once on `ef81fe2`) | **6 verdicts shown, 6 right; 0 wrong on 320 texts.** Recall 3.2% (6 of 190), because only the 8 reviewed fact-checks may give a verdict. 6 answers cannot show 99% precision | [evaluation-final4.md](tabbat/docs/evaluation-final4.md) |
| **Claim matching** (third sealed set, `final3`, run once on `29fb335`) | **Recall 68.0%** (102 of 150; 60–75%), **precision 98.1%** (102 of 104; 93–99%). Beats word overlap (46.7% / 84.3%) and TF-IDF (50.0% / 88.2%) | [evaluation-final3.md](tabbat/docs/evaluation-final3.md) |
| Same, by language (recall / precision) | English 73.3% / 100% · Pidgin 86.7% / 100% · Hausa 63.3% / 100% · Yorùbá 53.3% / 94.1% · Igbo 63.3% / 95.0% | same |
| **Triage** (sealed set, run once) | **188 reads** to find 80% of harmful messages; a 7-word English keyword list needs 331, random order 334 (a low bar). On the organisers' English claims Tabbat only ties the keyword list | [evaluation-triage.md](tabbat/docs/evaluation-triage.md) |
| Organisers' 300 claims (9 sentence patterns; not held out) | 159 matched: coverage, not skill, because we wrote 5 fact-checks after reading this data. None is shown as a verdict until those fact-checks are reviewed | [evaluation-claims.md](tabbat/docs/evaluation-claims.md) |
| Load | 100 checks at once: 865–1,048 answers a second for known messages, 0 errors, on one laptop. New messages slow down as the review list grows (119 a second with 2,250 queued) | [load-test.md](tabbat/docs/load-test.md) |
| `npm audit` | 0 known problems (9 December 2026) | [security-check.md](tabbat/docs/security-check.md) |

<details>
<summary><b>Older runs and how to read these numbers</b></summary>

<br>

- **Why voter recall is low on purpose.** 45 of the 53 fact-checks were drafted with AI on 11 December. Until two editors approve one, Tabbat gives no verdict from it (`isUnreviewedDraft` in [`tabbat.ts`](tabbat/src/lib/tabbat.ts)), and the message goes to a person. That is why `final4` shows 6 verdicts, not 100.
- **Previous matcher** (second sealed set, `8e1d987`): recall 15.6% (30 of 192), precision 100% (30 of 30). Reworded and chat-style claims: 0 of 48 each. [evaluation-final2.md](tabbat/docs/evaluation-final2.md)
- **Older sealed sets re-run later are not clean**, and are kept apart: [evaluation-rerun-2026-12-11.md](tabbat/docs/evaluation-rerun-2026-12-11.md). The first sealed test: [evaluation-final.md](tabbat/docs/evaluation-final.md).
- **Sealing is enforced by `scripts/sealed.ts`**: only `scripts/eval-final.mts` may score a sealed set, and it refuses a second run unless `--again` is given, and records the run count.
- Every figure, and every caveat, is also in the [full app guide](tabbat/README.md#results).

</details>

## Security, privacy and responsible AI

| Safeguard | What it does | Proof |
|---|---|---|
| Signatures and a hash chain | Ed25519-signed notices in an append-only, hash-chained registry. Tampering with any entry breaks the chain | [registry screenshots](tabbat/docs/screenshots/README.md), [`registry.ts`](tabbat/src/lib/registry.ts) |
| Two-person rule | A verdict, AI draft or registry change needs a second person to approve it. The server refuses your own approval. On by default in production builds; off on a local copy unless `TABBAT_TWO_PERSON_RULE=true`. Two accounts held by one person would defeat it | [screenshots](tabbat/docs/screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) |
| Two-step sign-in | Authenticator (TOTP) codes and recovery codes for staff; required only when `TABBAT_REQUIRE_2FA=true` | same |
| Key pinning | Phone release builds only trust the hosted demo's registry key | [iPhone](tabbat/ios/README.md), [Android](tabbat/android/README.md) |
| Abstention | No signature and no reviewed fact-check means no verdict, only a ticket | [model card](tabbat/docs/model-card.md) |
| Privacy | No sender phone numbers or chat IDs written to the app's data files (server logs not checked). Unmatched text is partly redacted and kept 30 days by default | [name redaction](tabbat/docs/name-redaction.md), [datasheet](tabbat/docs/datasheet.md) |
| Signed callbacks | HMAC and one-time nonce checks on SMS and USSD webhooks (not yet tried with a real gateway) | [api.md](tabbat/docs/api.md) |
| Collectors off | News, X, Telegram and browser collectors exist but are off by default and in the demo, and stay off | [safety and limitations](tabbat/docs/safety-and-limitations.md#collectors-that-stay-off) |
| Threat model | What we defend against, and what we do not | [threat-model.md](tabbat/docs/threat-model.md) |

### Rules we follow

- **Nonpartisan.** Tabbat does not favour any party or candidate.
- **No contact with live electoral systems** such as INEC's IReV.
- **No scraping.** The collectors stay off for the hackathon.
- **Synthetic, public or authorised data only.** The demo notices are invented. 35 real public fact-checks are prepared but switched off until their outlets give written permission.
- **People make every decision that matters.**
- **Limits are written down.** See [safety and limitations](tabbat/docs/safety-and-limitations.md), signed by the team representative on 11 December 2026.

## Inclusion, languages and channels

| | |
|---|---|
| **Languages** | English, Nigerian Pidgin, Hausa, Yorùbá and Igbo. One native speaker per language checked every row of the review sheets on 10 December 2026 ([language review](tabbat/docs/language-review.md)); a second reviewer is still needed. Wording added later (the 45 AI-drafted fact-checks, the related-notice note) is not reviewed, and the web answer card marks it "Draft translation, not yet reviewed" |
| **Channels** | Web, USSD and SMS for basic phones (simulated in this prototype), iPhone and Android apps that work partly offline, and a simulated social feed |
| **Voice** | On the live demo, the Check page reads answers aloud: English and Pidgin with Tabbat's own self-hosted voice, Hausa, Yorùbá and Igbo with the device's voice |
| **Accessibility** | Keyboard use, screen-reader labels, contrast and text size checked with an automated tool (axe) and by reading the code; not yet tested with screen-reader users ([accessibility check](tabbat/docs/accessibility-check.md)) |
| **Weak spot** | Yorùbá matching recall is 53% against 87% for Pidgin. No test by real voters is recorded yet |

## Scalability and feasibility

- **Runs anywhere Node runs.** No paid service, database server or internet connection is needed. The live demo runs on Railway from one Docker image.
- **Measured:** 865–1,048 answers a second for known messages at 100 checks at once, with 0 errors, on one laptop. New messages slow down as the review list grows (119 a second with 2,250 queued). See the [load test](tabbat/docs/load-test.md).
- **Honest limit:** one process with SQLite. The next step to a national scale is a shared database and a queue, described in [growth-cost-pilot.md](tabbat/docs/growth-cost-pilot.md) and [architecture.md](tabbat/docs/architecture.md).
- **Rollout:** issuers can try signing in the [`/onboard`](https://tabbat-production.up.railway.app/onboard) sandbox. Real use needs election bodies to hold their own keys, which is the main adoption step ahead.

## Screenshots

Invented demo data, not an INEC service. All 49 pictures, with captions and failure cases marked: [screenshots/](tabbat/docs/screenshots/README.md).

| A changed "INEC notice" is caught, with the changed words | The real notice is official |
|---|---|
| ![Altered notice with word differences](tabbat/docs/screenshots/web-check-altered-diff.png) | ![Genuine notice verified as official](tabbat/docs/screenshots/web-check-genuine-official.png) |
| **A Pidgin rumour matched to an invented fact-check** | **No match: no verdict, handed to a person with a ticket** |
| ![Pidgin rumour matched to a fact-check](tabbat/docs/screenshots/web-check-pidgin-factcheck.png) | ![No match, ticket for a person](tabbat/docs/screenshots/web-check-no-match-ticket.png) |
| **Basic phone over USSD, in Hausa** | **Results published openly, weak spots included** |
| ![USSD check in Hausa](tabbat/docs/screenshots/web-phone-ussd-verified-hausa.png) | ![Transparency page](tabbat/docs/screenshots/web-transparency.png) |

| iPhone: official, checked on the phone | iPhone build pinned to another key: the phone refuses this server's registry | Android: a changed notice |
|---|---|---|
| ![iPhone verified](tabbat/docs/screenshots/ios-check-verified.png) | ![iPhone wrong registry](tabbat/docs/screenshots/ios-registry-wrong-key.png) | ![Android altered](tabbat/docs/screenshots/android-check-altered.png) |

<details>
<summary><b>Staff safety screenshots: two-person rule and two-step sign-in</b></summary>

<br>

| Your own approval is refused | A second person approves |
|---|---|
| ![Own approval refused](tabbat/docs/screenshots/web-review-own-approval-refused.png) | ![Second person approves](tabbat/docs/screenshots/web-review-second-person-approves.png) |
| **Two-step sign-in code** | **Audit log shows proposer and approver** |
| ![Sign-in code prompt](tabbat/docs/screenshots/web-signin-code-prompt.png) | ![Audit log](tabbat/docs/screenshots/web-review-audit-proposer-approver.png) |

</details>

A known failure, shown on purpose: on 9 December a Hausa "election postponed" rumour was **not** matched and went to a person ([picture](tabbat/docs/screenshots/web-check-hausa-rumour.png)). Since the 11 December matcher changes it is matched (checked 12 December).

## Run it

You need **Node.js 22.13 or newer** (check with `node -v`); older versions lack the built-in SQLite module. No database, paid service or internet connection is needed.

```bash
cd tabbat
npm install
npm run dev          # open http://localhost:3000/check
```

Demo data appears by itself. For the staff pages, run `npm run staff -- demo` once: it makes sample accounts and prints their passwords (local copies only).

```bash
npm test             # automatic checks
npm run typecheck
npm run build
```

<details>
<summary><b>With Docker</b></summary>

<br>

The public demo setup runs the app and Caddy (HTTPS). Staff pages, AI, voices and outside channels are off in it.

```bash
cd tabbat
echo "TABBAT_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)" > .env   # encrypts the signing keys; keep it
docker compose -f docker-compose.demo.yml up -d --build
```

Then open http://localhost/check. Docker was not installed on our laptop, so we did not run `docker compose` ourselves; the live demo is built from a near copy of the same image on Railway ([railway-deploy.md](tabbat/docs/railway-deploy.md)). Full setup: [aws-deploy.md](tabbat/docs/aws-deploy.md).

</details>

<details>
<summary><b>Pages in the app</b></summary>

<br>

| Page | Use |
|---|---|
| [`/check`](https://tabbat-production.up.railway.app/check) | Check a message or a ticket code |
| [`/phone`](https://tabbat-production.up.railway.app/phone) | Try simulated USSD and SMS |
| [`/social`](https://tabbat-production.up.railway.app/social) | Try a simulated social feed |
| [`/registry`](https://tabbat-production.up.railway.app/registry) | Re-check the signed list yourself |
| [`/transparency`](https://tabbat-production.up.railway.app/transparency) | Every result, weak spots included |
| [`/onboard`](https://tabbat-production.up.railway.app/onboard) | Issuer signing sandbox |
| `/issuer`, `/review`, `/monitor`, `/staff` | Staff tools: closed on the public demo, open on a local copy |

</details>

## Main limits

- **All test text is synthetic and mostly AI-drafted.** Real WhatsApp text will do worse.
- **Voters rarely get a fact-check verdict yet:** 3.2% recall on `final4`, because 45 fact-checks await review by two editors.
- **Signatures only help if election bodies sign.** The keys here are demo keys, and no issuer has agreed to sign yet.
- **No test with real voters, fact-checkers or an outside security expert** is recorded.
- **Some punctuation changes are still ignored** by the altered check (a full stop after a time, a colon added after a word).
- **Name redaction is partial:** about 300 common Nigerian names are removed; others get through.
- **Text only.** It does not read images, audio or video.

The full list: [app guide](tabbat/README.md#main-limits) and [safety and limitations](tabbat/docs/safety-and-limitations.md).

## AI use

The core checks (signatures, the altered check, the registry) work without generative AI. Optional AI can write drafts, and two people must approve every draft before a voter sees it (when the two-person rule is on, the default in production). AI tools also helped build Tabbat. Both are declared in [ai-assistance-disclosure.md](tabbat/docs/ai-assistance-disclosure.md).

## Team and licences

**10x Brains:** Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, evaluation and languages).

- **Tabbat (the `tabbat/` folder):** [MIT](LICENSE), also in [tabbat/LICENSE](tabbat/LICENSE), except the fonts in `tabbat/public/fonts/` (SIL Open Font License 1.1) and the npm packages, which keep their own licences.
- **Organisers' files:** this repository started from the organisers' public repository for the #AI4Elections Hackathon, run by Rise Networks. Their code is under MIT; documentation and synthetic data under CC BY 4.0. Their original README, challenge briefs and starter data: [docs/00_hackathon_template_README.md](docs/00_hackathon_template_README.md), [docs/01_technical_briefs/](docs/01_technical_briefs/), [data/synthetic/](data/synthetic/).

<p align="center"><sub>Tabbat · built for the #AI4Elections Hackathon 2026 · not an INEC service</sub></p>
