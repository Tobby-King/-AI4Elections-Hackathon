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
  <b>#AI4Elections Hackathon 2026</b> · Track 1 · Team <b>10x Brains</b><br>
  <sub>"Tabbat" comes from the Hausa word <i>tabbata</i>, which means "to be sure".</sub>
</p>

> [!IMPORTANT]
> **This is a test version with made-up data.** Tabbat is not from INEC, and INEC has not approved it. The election date in the demo (20 February 2027) is made up. The signing keys are test keys. Please don't use Tabbat to make real voting decisions.

## ▶ Watch the demo

<p align="center">
  <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4">
    <img src=".github/readme/video-poster.jpg" alt="Play the 2 minute 53 second Tabbat demo video" width="820">
  </a>
  <br>
  <sub><a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4">Play or download the video (2:53)</a> · <a href="https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09">video page with subtitles</a> · the voice is a computer voice</sub>
</p>

<!-- TODO(team): when tabbat-v4.mp4 is uploaded, replace the two video links above, the "Demo video" badge and the row in "Everything we were asked to hand in", and paste the same link into the submission form. -->

## Where to find things

<details open>
<summary><b>📋 Contents (click to open or close)</b></summary>

<br>

| Topic | Read this first | In this page |
|---|---|---|
| How it works and what it can do | [Try the checker](https://tabbat-production.up.railway.app/check), [how it is built](tabbat/docs/architecture.md) | [What Tabbat does](#what-tabbat-does) · [How it works](#how-it-works) · [Test results](#test-results) |
| Why it is useful for elections | [The problem](tabbat/docs/problem-statement.md) | [Why we built it](#why-we-built-it) |
| Safety, privacy and careful use of AI | [Safety and limits](tabbat/docs/safety-and-limitations.md), [threats](tabbat/docs/threat-model.md), [security check](tabbat/docs/security-check.md) | [Keeping it safe](#keeping-it-safe) · [Rules we follow](#rules-we-follow) |
| Languages and access | [Language review](tabbat/docs/language-review.md), [accessibility check](tabbat/docs/accessibility-check.md) | [Who can use it](#who-can-use-it) |
| Can it grow? | [Load test](tabbat/docs/load-test.md), [growth and cost](tabbat/docs/growth-cost-pilot.md) | [Can it grow?](#can-it-grow) |
| Demo and documents | [Video](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), [49 screenshots](tabbat/docs/screenshots/README.md) | [Everything we were asked to hand in](#everything-we-were-asked-to-hand-in) · [Screenshots](#screenshots) · [Run it yourself](#run-it-yourself) |

**Also:** [What it can't do yet](#what-it-cant-do-yet) · [How we used AI](#how-we-used-ai) · [Team](#team-and-licences) · [Full app guide](tabbat/README.md) · [Answers to hard questions](tabbat/docs/demo-day-kit.md)

</details>

<details>
<summary><b>Everything we were asked to hand in</b></summary>

<br>

<a id="everything-we-were-asked-to-hand-in"></a>

| Item | Where |
|---|---|
| Working app | [tabbat-production.up.railway.app/check](https://tabbat-production.up.railway.app/check) (no sign-in), or [run it yourself](#run-it-yourself) |
| Open licence | [MIT](LICENSE), see also [NOTICE](NOTICE) |
| Problem (1 page) | [problem-statement.md](tabbat/docs/problem-statement.md) |
| How we did it | [methodology.md](tabbat/docs/methodology.md) |
| Test results and test data | [Test results](#test-results), [fourth sealed test](tabbat/docs/evaluation-final4.md), [third sealed test](tabbat/docs/evaluation-final3.md), [changed notices](tabbat/docs/altered-notice-sealed.md), [reading order](tabbat/docs/evaluation-triage.md), [test sets](tabbat/scripts/eval-sets/) |
| Screenshots | [49 pictures](tabbat/docs/screenshots/README.md) |
| Where it goes wrong | [matching-errors.md](tabbat/docs/matching-errors.md), [What it can't do yet](#what-it-cant-do-yet) |
| `MODEL_CARD.md` | [model-card.md](tabbat/docs/model-card.md) |
| `SAFETY_AND_LIMITATIONS.md` | [safety-and-limitations.md](tabbat/docs/safety-and-limitations.md), signed 11 December 2026 |
| `DATASHEET.md` | [datasheet.md](tabbat/docs/datasheet.md) |
| `ARCHITECTURE.md` and API | [architecture.md](tabbat/docs/architecture.md), [api.md](tabbat/docs/api.md) |
| Demo video (3 minutes or less) | [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), 2:53 |
| How we used AI | [ai-assistance-disclosure.md](tabbat/docs/ai-assistance-disclosure.md) |
| The organisers' checklist | [template-checklist.md](tabbat/docs/template-checklist.md) |

</details>

---

## What Tabbat does

Someone forwards you a message: *"INEC has moved the election to next week."* Is it real?

You paste it into Tabbat. Tabbat asks three questions:

| | Question | What you see |
|:---:|---|---|
| **1** | **Did the body it names really send it?** | 🟢 **Official** · 🔴 **Altered**: someone changed the words, and Tabbat shows which ones · 🟠 **Outdated**: there is a newer notice |
| **2** | **Has a person already checked this claim?** | 🟣 **Fact-checked**: the earlier check and who did it |
| **3** | **Neither?** | ⚪ **In review**: Tabbat does not guess. It sends the message to a person and gives you a ticket. If there is a real notice on the same topic, it shows that too |

**Only a signed notice can be called "official". Only a person can say a claim is false.** The computer never says a claim is false by itself.

### How Tabbat knows a notice is real

- **The sender signs it.** A signature is a code that only the real sender can make, but anyone can check. Each notice is signed and added to a public list. Each entry in the list is linked to the one before, so if anyone changes an old entry, the check fails ([code](tabbat/src/lib/registry.ts)).
- **Changed copies are caught.** If someone copies a real notice and changes the date or place, Tabbat finds the real one and shows the changed words.
- **Phone apps check it themselves.** The iPhone and Android apps check signatures on the phone. They only trust our demo's list. They keep a copy, so they can check without internet (English only, no fact-checks or tickets, and the first check needs internet). See [iPhone](tabbat/ios/README.md) and [Android](tabbat/android/README.md).
- **Basic phones can use it too,** through USSD and SMS in five languages. In this test version these run in a simulator at [`/phone`](https://tabbat-production.up.railway.app/phone). The USSD code `*347*82#` is a made-up demo code.
- **Our results are public.** The [`/transparency`](https://tabbat-production.up.railway.app/transparency) page shows the main results, bad ones included. Every number below is in the linked reports.

## How it works

```mermaid
flowchart LR
    M["📩 Forwarded message<br/>web · USSD · SMS · app"] --> S{"Is there a signed notice<br/>that matches?"}
    S -- "same words" --> O["🟢 Official"]
    S -- "some words changed" --> A["🔴 Altered<br/>(changes shown)"]
    S -- "a newer notice replaced it" --> D["🟠 Outdated"]
    S -- "no" --> F{"Has a person already<br/>checked this claim?"}
    F -- "yes" --> C["🟣 Fact-checked<br/>(source shown)"]
    F -- "no, or not sure" --> N["⚪ In review<br/>ticket for a person"]
    N --> R["👥 Fact-checkers"]
    R -- "two people agree" --> F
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

More: [how we did it](tabbat/docs/methodology.md) and [how it is built](tabbat/docs/architecture.md). Built with Next.js and TypeScript, a small built-in database (SQLite), and Ed25519 signatures.

## Why we built it

Before an election, fake "INEC notices" spread fast on WhatsApp and SMS: a changed date, a moved polling unit, a made-up delay. Fact-checkers can't answer every copy, and most people can't tell a real notice from a good fake.

With Tabbat, a real notice carries a signature anyone can check. So a copy can be shown to be real or changed in seconds. Anything Tabbat can't prove goes to a person. From the Track 1 brief, it covers **1C** (where a message came from), **1B** (matching a claim to an earlier fact-check) and **1A** (which messages to read first). More: [the problem](tabbat/docs/problem-statement.md).

## Test results

We made test sets, locked them (saved a fingerprint) before changing any code, and scored each one once. The changed-notice set was scored once on the old code and once on the new code. **All test messages are made up, and AI wrote most of them,** so real messages will do worse. Numbers in brackets are 95% ranges.

| Test | Result | Report |
|---|---|---|
| Changed notices wrongly called official | **0 of 717** | [altered-notice-sealed.md](tabbat/docs/altered-notice-sealed.md) |
| Harmless forwarded copies wrongly called changed | **14 of 1,103 (1.3%).** Before the 12 December fix: 42% | same |
| Changed notices called official, practice set (we fixed code while looking at it) | 0 of 4,470 | [altered-notice-test.md](tabbat/docs/altered-notice-test.md) |
| **What a voter sees** (fourth locked test) | Out of 320 messages, Tabbat gave 6 answers, and all 6 were right. It found only 6 of 190 known claims (3.2%), because it only answers from the 8 fact-checks a person has approved. Everything else went to a person. 6 answers is too few to prove high accuracy | [evaluation-final4.md](tabbat/docs/evaluation-final4.md) |
| **Matching claims to fact-checks** (third locked test, before the approval rule) | Found 102 of 150 known claims (68%), and 102 of its 104 answers were right (98%). Simple word matching did worse | [evaluation-final3.md](tabbat/docs/evaluation-final3.md) |
| Same, by language (found / right) | English 73% / 100% · Pidgin 87% / 100% · Hausa 63% / 100% · Yorùbá 53% / 94% · Igbo 63% / 95% | same |
| **Reading order** for fact-checkers (locked test) | A fact-checker finds 80% of harmful messages after reading 188. With a simple 7-word English list it takes 331, and in random order 334. On the organisers' English claims, Tabbat only ties the list | [evaluation-triage.md](tabbat/docs/evaluation-triage.md) |
| Organisers' 300 claims (only 9 sentence types; not locked) | 159 matched, but we wrote 5 fact-checks after reading this data, so this shows coverage, not skill. None is shown to voters until a person approves those fact-checks | [evaluation-claims.md](tabbat/docs/evaluation-claims.md) |
| Speed | 865–1,048 answers a second for messages it already knows, with 100 at once and no errors, on one laptop. New messages get slower as the review list grows (119 a second with 2,250 waiting) | [load-test.md](tabbat/docs/load-test.md) |
| Known security problems in our software libraries | 0 (9 December 2026) | [security-check.md](tabbat/docs/security-check.md) |

<details>
<summary><b>More about these numbers</b></summary>

<br>

- **Why voters get few answers, on purpose.** AI drafted 45 of our 53 fact-checks on 11 December. Tabbat won't answer from one until two editors approve it. Until then the message goes to a person.
- **The old matcher** (second locked test) found 30 of 192 known claims (15.6%), and all 30 answers were right. [evaluation-final2.md](tabbat/docs/evaluation-final2.md)
- **Older locked tests scored a second time** don't count as clean, and are kept separate: [evaluation-rerun-2026-12-11.md](tabbat/docs/evaluation-rerun-2026-12-11.md). First locked test: [evaluation-final.md](tabbat/docs/evaluation-final.md).
- **How locking works:** only one script may score a locked set, and it refuses to score it twice unless you force it, which it records.
- Every number, with every caveat: [full app guide](tabbat/README.md#results).

</details>

## Keeping it safe

| Protection | What it means | Where to see it |
|---|---|---|
| Signed notices in a linked list | Nobody can secretly change a notice or an old list entry | [screenshots](tabbat/docs/screenshots/README.md), [code](tabbat/src/lib/registry.ts) |
| Two people must agree | A verdict, an AI draft or a change to the list needs a second person to approve it. You can't approve your own. On by default in the hosted version, off on a local copy unless switched on. One person with two accounts could get around it | [screenshots](tabbat/docs/screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) |
| Two-step sign-in for staff | A code from an authenticator app. Only required when switched on | same |
| Phone apps trust one list only | The released apps refuse any other list | [iPhone](tabbat/ios/README.md), [Android](tabbat/android/README.md) |
| No guessing | No signature and no approved fact-check means no answer, only a ticket | [model card](tabbat/docs/model-card.md) |
| Privacy | Sender phone numbers are not saved in the app's data (server logs were not checked). Unknown messages have some names removed and are deleted after 30 days | [name removal](tabbat/docs/name-redaction.md), [datasheet](tabbat/docs/datasheet.md) |
| Checked phone messages | SMS and USSD messages must carry a valid code from the phone company. Not yet tried with a real phone company | [api.md](tabbat/docs/api.md) |
| No collecting from websites | Code to collect from news sites, X and Telegram exists but is switched off, and stays off | [safety and limits](tabbat/docs/safety-and-limitations.md#collectors-that-stay-off) |
| Threat list | What we protect against, and what we don't | [threat-model.md](tabbat/docs/threat-model.md) |

### Rules we follow

- **No side.** Tabbat does not support any party or candidate.
- **No contact with real election systems** such as INEC's IReV.
- **No collecting data from websites.**
- **Only made-up, public or allowed data.** The demo notices are made up. We have 35 real fact-checks ready, but they stay off until their owners say yes in writing.
- **People make the important decisions.**
- **We write down what it can't do.** See [safety and limits](tabbat/docs/safety-and-limitations.md), signed by our team representative on 11 December 2026.

## Who can use it

| | |
|---|---|
| **Languages** | English, Pidgin, Hausa, Yorùbá and Igbo. On 10 December one native speaker for each language checked every line of the app's wording ([language review](tabbat/docs/language-review.md)). We still need a second checker. Text added later (the 45 AI-drafted fact-checks and the related-notice note) has not been checked, and the app labels it "Draft translation, not yet reviewed" |
| **Ways to reach it** | Website, USSD and SMS for basic phones (simulated for now), iPhone and Android apps that work partly offline, and a pretend social feed |
| **Read aloud** | On the live demo, answers can be read aloud: English and Pidgin with our own voice, Hausa, Yorùbá and Igbo with the phone's voice |
| **Accessibility** | We checked keyboard use, screen-reader labels, colour contrast and large text with a tool (axe) and by reading the code. No screen-reader users have tested it yet ([accessibility check](tabbat/docs/accessibility-check.md)) |
| **Weak spot** | Yorùbá is the weakest language: Tabbat found 53% of known Yorùbá claims, against 87% in Pidgin. No real voters have tested it yet |

## Can it grow?

- **Easy to run.** It needs no paid service, no separate database server and no internet. The live demo runs on Railway.
- **Speed:** 865–1,048 answers a second for messages it already knows, on one laptop ([load test](tabbat/docs/load-test.md)).
- **Limit:** it runs as one program with one database file. To serve the whole country it would need a shared database and a queue. That plan is in [growth-cost-pilot.md](tabbat/docs/growth-cost-pilot.md).
- **The big step:** election bodies would need to sign their own notices. They can try it in the [`/onboard`](https://tabbat-production.up.railway.app/onboard) practice page. No body has agreed to sign yet.

## Screenshots

Made-up demo data, not from INEC. All 49 pictures, with notes and failures marked: [screenshots/](tabbat/docs/screenshots/README.md).

| A changed "INEC notice" is caught, with the changed words | The real notice is official |
|---|---|
| ![Changed notice with the changed words shown](tabbat/docs/screenshots/web-check-altered-diff.png) | ![Real notice shown as official](tabbat/docs/screenshots/web-check-genuine-official.png) |
| **A Pidgin rumour matched to a made-up fact-check** | **No match: no guess, sent to a person with a ticket** |
| ![Pidgin rumour matched to a fact-check](tabbat/docs/screenshots/web-check-pidgin-factcheck.png) | ![No match, ticket for a person](tabbat/docs/screenshots/web-check-no-match-ticket.png) |
| **A basic phone using USSD in Hausa** | **Our results, shown openly** |
| ![USSD check in Hausa](tabbat/docs/screenshots/web-phone-ussd-verified-hausa.png) | ![Transparency page](tabbat/docs/screenshots/web-transparency.png) |

| iPhone: official, checked on the phone | iPhone set to trust a different list: it refuses this one | Android: a changed notice |
|---|---|---|
| ![iPhone verified](tabbat/docs/screenshots/ios-check-verified.png) | ![iPhone wrong list](tabbat/docs/screenshots/ios-registry-wrong-key.png) | ![Android altered](tabbat/docs/screenshots/android-check-altered.png) |

<details>
<summary><b>Staff safety screenshots: two people must agree, two-step sign-in</b></summary>

<br>

| You can't approve your own work | A second person approves |
|---|---|
| ![Own approval refused](tabbat/docs/screenshots/web-review-own-approval-refused.png) | ![Second person approves](tabbat/docs/screenshots/web-review-second-person-approves.png) |
| **Sign-in code** | **The log shows who proposed and who approved** |
| ![Sign-in code prompt](tabbat/docs/screenshots/web-signin-code-prompt.png) | ![Audit log](tabbat/docs/screenshots/web-review-audit-proposer-approver.png) |

</details>

A failure we show on purpose: on 9 December a Hausa "election postponed" rumour was **not** matched and went to a person ([picture](tabbat/docs/screenshots/web-check-hausa-rumour.png)). After the 11 December changes it is matched (checked 12 December).

## Run it yourself

You need **Node.js 22.13 or newer** (type `node -v` to check). No database, paid service or internet is needed.

```bash
cd tabbat
npm install
npm run dev          # then open http://localhost:3000/check
```

Demo data loads by itself. To try the staff pages, run `npm run staff -- demo` once. It makes test accounts and shows their passwords (on your own computer only).

```bash
npm test             # run the automatic checks
npm run typecheck
npm run build
```

<details>
<summary><b>With Docker</b></summary>

<br>

This runs the public demo version. Staff pages, AI, voices and outside services are off in it.

```bash
cd tabbat
echo "TABBAT_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)" > .env   # protects the signing keys; keep it safe
docker compose -f docker-compose.demo.yml up -d --build
```

Then open http://localhost/check. We didn't have Docker on our laptop, so we haven't run this ourselves. The live demo uses almost the same setup on Railway ([railway-deploy.md](tabbat/docs/railway-deploy.md)). Full setup: [aws-deploy.md](tabbat/docs/aws-deploy.md).

</details>

<details>
<summary><b>Pages in the app</b></summary>

<br>

| Page | What it's for |
|---|---|
| [`/check`](https://tabbat-production.up.railway.app/check) | Check a message or a ticket |
| [`/phone`](https://tabbat-production.up.railway.app/phone) | Try USSD and SMS (simulated) |
| [`/social`](https://tabbat-production.up.railway.app/social) | Try a pretend social feed |
| [`/registry`](https://tabbat-production.up.railway.app/registry) | Check the signed list yourself |
| [`/transparency`](https://tabbat-production.up.railway.app/transparency) | Our main results, bad ones included |
| [`/onboard`](https://tabbat-production.up.railway.app/onboard) | Practise signing a notice |
| `/issuer`, `/review`, `/monitor`, `/staff` | Staff pages: closed on the public demo, open on your own copy |

</details>

## What it can't do yet

- **All test messages are made up, mostly by AI.** Real WhatsApp messages will do worse.
- **Voters rarely get a fact-check answer yet** (3.2% in the last test), because 45 fact-checks are waiting for two editors to approve them.
- **Signatures only help if election bodies sign their notices.** These are test keys, and no body has agreed yet.
- **No real voters, fact-checkers or outside security experts have tested it.**
- **A few punctuation changes are still missed,** such as a full stop after a time, or a colon added after a word.
- **Name removal is partial.** About 300 common Nigerian names are removed. Others get through.
- **Text only.** It can't check pictures, audio or video.

Full list: [app guide](tabbat/README.md#main-limits) and [safety and limits](tabbat/docs/safety-and-limitations.md).

## How we used AI

The main checks (signatures, changed copies, the signed list) don't need AI at all. AI can write drafts, and when the two-person rule is on (it is on in the hosted version), two people must approve a draft before any voter sees it. We also used AI tools to help build Tabbat. Both are explained in [ai-assistance-disclosure.md](tabbat/docs/ai-assistance-disclosure.md).

## Team and licences

**10x Brains:** Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, testing and languages).

- **Tabbat (the `tabbat/` folder):** [MIT](LICENSE), also in [tabbat/LICENSE](tabbat/LICENSE). The fonts in `tabbat/public/fonts/` (SIL Open Font License 1.1) and the npm packages keep their own licences.
- **The organisers' files:** this repository started as a copy of the #AI4Elections Hackathon repository by Rise Networks. Their code is MIT, and their documents and made-up data are CC BY 4.0. Their original README, challenge briefs and starter data: [docs/00_hackathon_template_README.md](docs/00_hackathon_template_README.md), [docs/01_technical_briefs/](docs/01_technical_briefs/), [data/synthetic/](data/synthetic/).

<p align="center"><sub>Tabbat · made for the #AI4Elections Hackathon 2026 · not from INEC</sub></p>
