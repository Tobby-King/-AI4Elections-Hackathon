<p align="center">
  <img src=".github/readme/logo.svg" width="96" alt="Tabbat logo">
</p>

<h1 align="center">Tabbat</h1>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/tagline-dark.png">
    <img src=".github/readme/tagline-light.png" width="560" alt="Did INEC really send this?">
  </picture>
</p>

<p align="center">Tabbat lets anyone check an election message before they forward it.<br>If the body it names really signed it, Tabbat says so. If not, it doesn't guess: a person checks it.</p>

<p align="center"><a href="https://tabbat-production.up.railway.app/check"><strong>Try the live demo</strong></a></p>

<p align="center">
  <a href="https://tabbat-production.up.railway.app/phone">Basic phone (USSD and SMS)</a> ·
  <a href="https://tabbat-production.up.railway.app/registry">The signed list</a> ·
  <a href="https://tabbat-production.up.railway.app/transparency">Our results</a> ·
  <a href="#submission-documents">Submission documents</a>
</p>

<p align="center">
  <a href="https://tabbat-production.up.railway.app/video/tabbat-demo.mp4"><img src=".github/readme/video-poster.jpg" width="720" alt="Tabbat in under three minutes: a changed INEC notice caught, the real notice shown as official, a Pidgin rumour already fact-checked, a Hausa check on a basic phone"></a>
  <br>
  <sub>Tabbat in 2 minutes 48 seconds. Click to watch with sound. The voice is a computer voice.</sub>
</p>

<div align="center">

<table>
  <tr>
    <td align="center"><img src="tabbat/docs/screenshots/ios-check-verified.png" width="220" alt="iPhone: a notice shown as official, checked on the phone"><br><sub>Sent by INEC</sub></td>
    <td align="center"><img src="tabbat/docs/screenshots/ios-check-altered.png" width="220" alt="iPhone: a notice shown as altered"><br><sub>Someone changed it</sub></td>
    <td align="center"><img src="tabbat/docs/screenshots/ios-check-no-match-ticket.png" width="220" alt="iPhone: no match, sent to a person with a ticket"><br><sub>Not sure, so a person checks</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="tabbat/docs/screenshots/android-check-verified.png" width="220" alt="Android: a notice shown as official"><br><sub>Android too</sub></td>
    <td align="center"><img src="tabbat/docs/screenshots/android-registry-tampering.png" width="220" alt="Android: the signed list has been tampered with"><br><sub>Tampering is caught</sub></td>
    <td align="center"><img src="tabbat/docs/screenshots/ios-registry-wrong-key.png" width="220" alt="iPhone: the app refuses a list it does not trust"><br><sub>Only trusts the real list</sub></td>
  </tr>
</table>

</div>

> [!IMPORTANT]
> **This is a test version with made-up data.** Tabbat is not from INEC, and INEC has not approved it. The election date in the demo (20 February 2027) is made up, and the signing keys are test keys. Please don't use it to make real voting decisions.

<p align="center"><b>Contents:</b> <a href="#try-it">Try it</a> · <a href="#the-problem">The problem</a> · <a href="#how-a-check-works">How a check works</a> · <a href="#basic-phones">Basic phones</a> · <a href="#the-phone-apps">The phone apps</a> · <a href="#for-election-bodies">For election bodies</a> · <a href="#for-fact-checkers">For fact-checkers</a> · <a href="#test-results">Test results</a> · <a href="#languages-and-access">Languages and access</a> · <a href="#privacy-and-safety">Privacy and safety</a> · <a href="#hackathon-rules">Hackathon rules</a> · <a href="#can-it-grow">Can it grow?</a> · <a href="#what-it-cant-do-yet">What it can't do yet</a> · <a href="#questions">Questions</a> · <a href="#ai-declaration">AI declaration</a> · <a href="#submission-documents">Submission documents</a> · <a href="#development">Development</a> · <a href="#team-and-licences">Team and licences</a></p>

<details>
<summary><h2><a id="try-it"></a>Try it</h2></summary>

Open **[the checker](https://tabbat-production.up.railway.app/check)**. No sign-in is needed. Everything in it is made up for the demo.

What you can try:

- **A real notice.** Tap the *Genuine notice* sample. Tabbat shows **Official**, who signed it and when.
- **A changed notice.** Tap *Date changed*. Tabbat shows **Altered**, and highlights the words someone changed.
- **An old notice.** Tap *Old notice reshared*. Tabbat shows **Outdated**, and the notice that replaced it.
- **A rumour.** Tap *Pidgin rumour*. Tabbat shows the fact-check a person already published.
- **Something new.** Type your own message. If Tabbat can't prove it, it gives you a ticket code and sends it to a person. Check the ticket later in the same box.
- **A basic phone.** Open **[the phone simulator](https://tabbat-production.up.railway.app/phone)** and dial the demo code, or send an SMS, in any of the five languages.
- **The signed list.** Open **[the registry](https://tabbat-production.up.railway.app/registry)** and check every signature yourself.

</details>

<details>
<summary><h2><a id="the-problem"></a>The problem</h2></summary>

Before an election, fake "INEC notices" spread fast on WhatsApp and SMS. They copy INEC's wording and layout. Often the only difference is one date or one place.

| The real notice | A fake copy |
| --- | --- |
| Elections will hold on Saturday, **20** February 2027 | Elections will hold on Saturday, **27** February 2027 |

Most people can't spot that, and fact-checkers can't answer every copy. But if the real notice carries a signature, a computer can check it in a second. Read more: [problem statement](tabbat/docs/problem-statement.md).

</details>

<details>
<summary><h2><a id="how-a-check-works"></a>How a check works</h2></summary>

1. **Paste it.** Copy the message from WhatsApp, SMS or anywhere, and paste it in. On a basic phone, use USSD or SMS.
2. **Tabbat looks for the signed notice.** Election bodies sign each notice and add it to a public list. If the words match a signed notice, you see **Official**. If most words match but some were changed, you see **Altered**, with the changes. If a newer notice replaced it, you see **Outdated**.
3. **If nothing is signed, Tabbat looks for a fact-check.** If a person already checked this claim, you see **Fact-checked**, with who checked it.
4. **If there is neither, Tabbat doesn't guess.** You see **In review** and get a ticket. A fact-checker looks at it. If there is a real notice on the same topic, Tabbat shows that too.

**Only a signed notice can be called official. Only a person can say a claim is false.**

Small forwarding changes don't matter: extra spaces, capital letters, "Forwarded" banners, or a date written differently. A changed date, place, number or word does.

```mermaid
flowchart LR
    M["📩 Message"] --> S{"Signed notice<br/>that matches?"}
    S -- "same words" --> O["🟢 Official"]
    S -- "some words changed" --> A["🔴 Altered"]
    S -- "replaced" --> D["🟠 Outdated"]
    S -- "no" --> F{"Fact-check a<br/>person approved?"}
    F -- "yes" --> C["🟣 Fact-checked"]
    F -- "no" --> N["⚪ In review<br/>a person checks"]
    classDef ok fill:#c6ff3d,stroke:#4e6e00,color:#0b0f00
    classDef bad fill:#fde2e7,stroke:#c81e3a,color:#a8142e
    classDef warn fill:#fdecd3,stroke:#b45309,color:#92400e
    classDef fc fill:#e8e4fb,stroke:#5b4bc4,color:#4c3db3
    classDef nv fill:#f3f3ee,stroke:#66666c,color:#0a0a0b
    class O ok
    class A bad
    class D warn
    class C fc
    class N nv
```

More detail: [how we did it](tabbat/docs/methodology.md) and [how it is built](tabbat/docs/architecture.md).

</details>

<details>
<summary><h2><a id="basic-phones"></a>Basic phones</h2></summary>

Many voters don't have a smartphone, so Tabbat also works by USSD and SMS.

- **USSD.** Dial the code, choose a language, and type the check code printed on a notice. Tabbat says who signed it and shows the start of the signed words to compare.
- **SMS.** Send the message or a ticket code. Tabbat replies in the same language.
- **Five languages:** English, Pidgin, Hausa, Yorùbá and Igbo.

In this test version, USSD and SMS run in a simulator at [`/phone`](https://tabbat-production.up.railway.app/phone). The code `*347*82#` is a made-up demo code. We have not got a real USSD code from a phone company.

<p align="center"><img src="tabbat/docs/screenshots/web-phone-ussd-verified-hausa.png" width="720" alt="A USSD check in Hausa on the phone simulator"></p>

</details>

<details>
<summary><h2><a id="the-phone-apps"></a>The phone apps</h2></summary>

- **Checks happen on your phone.** The iPhone and Android apps check the signature themselves. They don't have to trust our server.
- **Only trusts the real list.** The released apps only accept the list signed with our demo key. A different list is refused.
- **Spots tampering.** If anyone changes an old entry in the list, the app says so.
- **Works partly offline.** The apps keep a copy of the signed list, so they can say Official, Altered or Outdated without internet. Offline is English only, with no fact-checks or tickets, and the first check needs internet.

How to build them: [iPhone](tabbat/ios/README.md) and [Android](tabbat/android/README.md). They are test builds, not in the app stores.

</details>

<details>
<summary><h2><a id="for-election-bodies"></a>For election bodies</h2></summary>

Tabbat only works if the real sender signs its notices. Here is how that works:

1. **Get a signing key.** Each body (for example, a state INEC office) gets its own key. The key stays on Tabbat's server, encrypted.
2. **Sign each notice.** On the Issuers page, write the notice and sign it. It goes into the public list, linked to the entry before it, so nobody can quietly change an old entry.
3. **A second person approves.** When the two-person rule is on, one person proposes and a different person approves. You can't approve your own.
4. **Replace or withdraw.** When a notice changes, sign the new one. The old one then shows as **Outdated**.
5. **Share the check code.** Every notice has a short code, like `TB-K4Z3`, that people can check by USSD.

Try signing a notice in the **[practice page](https://tabbat-production.up.railway.app/onboard)**. The API for other systems is in [api.md](tabbat/docs/api.md).

No election body has agreed to sign with Tabbat yet. That is the main step ahead.

</details>

<details>
<summary><h2><a id="for-fact-checkers"></a>For fact-checkers</h2></summary>

- **One queue.** Every message Tabbat can't prove comes to the Fact-Checkers page, with its ticket.
- **Most harmful first.** Tabbat sorts the queue so the messages most likely to cause harm come first, and says why.
- **You decide.** Write the answer, and a second person approves it. People who check their ticket see your answer, and so does anyone who sends the same claim later.
- **AI drafts, people approve.** Tabbat can draft a reply. A voter never sees it until two people approve it.

These staff pages are closed on the public demo. You can see them in the [screenshots](tabbat/docs/screenshots/README.md), or open them on your own copy (see [Development](#development)).

</details>

<details>
<summary><h2><a id="test-results"></a>Test results</h2></summary>

We made test sets and locked them before changing any code, then scored each one once (the changed-notice set once on the old code and once on the new code). **All test messages are made up, and AI wrote most of them.** Real messages will do worse.

| Test | Result |
| --- | --- |
| Changed notices wrongly called official | **0 of 717** |
| Harmless forwarded copies wrongly called changed | **14 of 1,103 (1.3%).** Before the 12 December fix it was 42% |
| What a voter sees | Out of 320 messages, Tabbat gave 6 answers, and all 6 were right. Everything else went to a person, because only 8 of our fact-checks have been approved so far. 6 answers is too few to prove high accuracy |
| Matching claims to fact-checks | Found 102 of 150 known claims (68%), and 102 of its 104 answers were right (98%) |
| By language (found / right) | English 73% / 100% · Pidgin 87% / 100% · Hausa 63% / 100% · Yorùbá 53% / 94% · Igbo 63% / 95% |
| Sorting the queue | A fact-checker finds 80% of harmful messages after reading 188. With a simple 7-word list it takes 331, and in random order 334 |
| Speed | 865–1,048 answers a second for messages it already knows, on one laptop |

Every number, how we got it, and the weak spots: [fourth locked test](tabbat/docs/evaluation-final4.md), [third locked test](tabbat/docs/evaluation-final3.md), [changed notices](tabbat/docs/altered-notice-sealed.md), [sorting the queue](tabbat/docs/evaluation-triage.md), [organisers' 300 claims](tabbat/docs/evaluation-claims.md), [speed](tabbat/docs/load-test.md), [where it goes wrong](tabbat/docs/matching-errors.md).

</details>

<details>
<summary><h2><a id="languages-and-access"></a>Languages and access</h2></summary>

- **Five languages.** English, Pidgin, Hausa, Yorùbá and Igbo, on the website, USSD and SMS. On 10 December one native speaker for each language checked every line of the app's wording ([language review](tabbat/docs/language-review.md)). We still need a second checker. Text added later is marked "Draft translation, not yet reviewed".
- **Read aloud.** On the live demo, answers can be read aloud: English and Pidgin with our own voice, the other three with the phone's voice.
- **Easy to read.** Large text, dark mode, keyboard use and screen-reader labels, checked with a tool and by reading the code ([accessibility check](tabbat/docs/accessibility-check.md)). No screen-reader users have tested it yet.
- **Weakest language:** Yorùbá. Tabbat found 53% of known Yorùbá claims, against 87% in Pidgin.

</details>

<details>
<summary><h2><a id="privacy-and-safety"></a>Privacy and safety</h2></summary>

- **Your number isn't kept.** Sender phone numbers are not saved in the app's data (we have not checked server logs).
- **Less personal data.** Messages Tabbat can't match have common names removed, and are deleted after 30 days.
- **Nobody can quietly change a notice.** Every entry in the list is signed and linked to the one before.
- **Two people must agree.** A verdict, an AI draft or a change to the list needs a second person. This is on by default in the hosted version. One person with two accounts could get around it.
- **Two-step sign-in for staff,** with a code from an authenticator app, when switched on.
- **No guessing.** No signature and no approved fact-check means no answer, only a ticket.
- **Checked phone messages.** SMS and USSD messages must carry a valid code from the phone company. Not yet tried with a real phone company.

Full details: [safety and limitations](tabbat/docs/safety-and-limitations.md), [threats we plan for](tabbat/docs/threat-model.md), [security check](tabbat/docs/security-check.md).

</details>

<details>
<summary><h2><a id="hackathon-rules"></a>Hackathon rules</h2></summary>

How Tabbat follows the [organisers' rules](docs/01_technical_briefs/00_general_challenge_rules.md):

| Rule | What we did |
| --- | --- |
| Nonpartisan | Tabbat does not support any party or candidate. It only checks who sent a message |
| No access to live election systems | No contact with INEC's systems, such as IReV |
| Only made-up, public or allowed data | All demo notices and test messages are made up. 35 real fact-checks are ready but switched off until their owners agree in writing |
| No scraping personal data | Code to collect from news sites, X and Telegram exists but is switched off, and stays off ([details](tabbat/docs/safety-and-limitations.md#collectors-that-stay-off)) |
| People stay in charge | Tabbat never calls a claim false. Only people do, and two must agree |
| A working app | [Live demo](https://tabbat-production.up.railway.app/check), plus [instructions to run it](#development) |
| Limits written down | [What it can't do yet](#what-it-cant-do-yet), and the [safety and limitations](tabbat/docs/safety-and-limitations.md) statement, signed by our team representative on 11 December 2026 |
| Open licence, public fork | [MIT](LICENSE) |
| AI use declared | [AI declaration](#ai-declaration) |

Track: **Track 1, Information Integrity**. Tabbat covers problems 1C (where a message came from), 1B (matching a claim to an earlier fact-check) and 1A (which messages to read first) from the [Track 1 brief](docs/01_technical_briefs/track1_information_integrity.md).

</details>

<details>
<summary><h2><a id="can-it-grow"></a>Can it grow?</h2></summary>

- **Easy to run.** No paid service, no separate database server and no internet needed. The live demo runs on Railway.
- **Fast enough for a pilot:** 865–1,048 answers a second for messages it already knows, on one laptop. New messages get slower as the review queue grows (119 a second with 2,250 waiting).
- **The limit:** it runs as one program with one database file. For the whole country it would need a shared database and a queue. Our plan and costs: [growth and cost](tabbat/docs/growth-cost-pilot.md).
- **The real step:** election bodies would need to sign their own notices.

</details>

<details>
<summary><h2><a id="what-it-cant-do-yet"></a>What it can't do yet</h2></summary>

- **All test messages are made up, mostly by AI.** Real WhatsApp messages will do worse.
- **Voters rarely get a fact-check answer yet,** because 45 of our 53 fact-checks are AI drafts waiting for two editors to approve them.
- **Signatures only help if election bodies sign.** These are test keys, and no body has agreed yet.
- **No real voters, fact-checkers or outside security experts have tested it.**
- **A few punctuation changes are still missed,** such as a full stop after a time, or a colon added after a word.
- **Name removal is partial.** About 300 common Nigerian names are removed. Others get through.
- **Text only.** It can't check pictures, audio or video.

Full list: [safety and limitations](tabbat/docs/safety-and-limitations.md).

</details>

<details>
<summary><h2><a id="questions"></a>Questions</h2></summary>

**Is Tabbat from INEC?**
No. It is a test version made for a hackathon. INEC has not approved it, and the notices in the demo are made up.

**Does AI decide whether a message is real?**
No. "Official" comes only from a signature check. "Fact-checked" comes only from a fact-check that people approved.

**Can a fraudster make a fake notice pass?**
Not by copying it. Change one date, place or number and it shows as Altered. To pass, they would need the election body's secret signing key.

**Why do I sometimes get "In review" for a known rumour?**
Because Tabbat would rather say "a person will check this" than guess. Most of our fact-checks are still waiting for two editors to approve them.

**Do I need a smartphone?**
No. Basic phones can use USSD and SMS.

**Does it read my WhatsApp messages?**
No. You choose what to paste or send. Tabbat never reads your messages on its own.

**Why "Tabbat"?**
It comes from the Hausa word *tabbata*, which means "to be sure".

More hard questions, with answers: [demo day kit](tabbat/docs/demo-day-kit.md).

</details>

<details>
<summary><h2><a id="ai-declaration"></a>AI declaration</h2></summary>

Tabbat uses AI in a few places. None of them decides whether a message is official, and none of them calls a claim false.

### Where AI is used

| Use | What the model does | What it never does |
| --- | --- | --- |
| Claim matching ([`matcher.ts`](tabbat/src/lib/matcher.ts)) | Finds which published fact-check a message repeats, even with spelling changes or Pidgin, using a text-similarity model (TF-IDF) and a strict check that subject, action, place and time all agree | Answer when it isn't sure, or answer from a fact-check two people haven't approved. It sends the message to a person instead |
| Language detection ([`langid.ts`](tabbat/src/lib/langid.ts)) | Tells English, Pidgin, Hausa, Yorùbá and Igbo apart, so Tabbat replies in the user's language | Guess when unsure. It asks the user to choose |
| Sorting the queue ([`triage.ts`](tabbat/src/lib/triage.ts)) | A small scoring model puts the most harmful rumours, such as "the vote has moved", at the top of the fact-checkers' queue, with its reasons | Hide a message, or label anyone's speech. It only sets the reading order |
| Fact-check drafts ([`debunk.ts`](tabbat/src/lib/debunk.ts)) | Writes a first draft of a correction from the evidence | Publish anything. A fact-checker edits it, picks the rating, and a second person approves it |
| Rumour replies ([`monitor/draft.ts`](tabbat/src/lib/monitor/draft.ts)) | Drafts replies, statements and platform reports about a rumour, for staff | Send anything. A person sends it |
| Staff dashboard ([`insights.ts`](tabbat/src/lib/insights.ts)) | Turns a staff question in plain words into a chart plan | See the data or write a number. The server works out every number, and very small counts are hidden |
| Read aloud ([`tts.ts`](tabbat/src/lib/tts.ts)) | Reads answers aloud, for people who can't read easily. Kokoro, an open voice model, speaks English and Pidgin. Hausa, Yorùbá and Igbo use the phone's own voice | Change the answer. It only reads it |

The drafting model is a deployment choice. Tabbat runs its own open model (Qwen 3, self-hosted), then Claude if a key is set, then fixed template text. With none, Tabbat works fully on templates and rules. The public demo never sends text to a paid AI service. An experimental embedding model for reworded claims is switched off, because it changed 0 of 440 answers ([embedding experiment](tabbat/docs/embedding-experiment.md)).

### How we keep it responsible

- **Signatures decide, AI helps.** "Official" comes only from a signature check. The AI runs afterwards and cannot change it.
- **People make the call.** Only a fact-check that people approved can give a voter an answer. AI-drafted fact-checks give no answer until two people approve them, in any language.
- **Two people, not one.** When the two-person rule is on (the default in the hosted version), one person proposes and a different person approves. You can't approve your own.
- **Fail safe.** If the model is slow, down or gives a bad answer, Tabbat uses template text or sends the message to a person. It never falls back to "true" or "false".
- **Nonpartisan by instruction.** The drafting model is told to stay neutral and never mention parties or candidates unless the claim does. A draft can only say "false" when a published fact-check rated the claim false.
- **No paid AI on the public demo.** Paid services are switched off there, and only Tabbat's own self-hosted model and voices can run.
- **Local languages are labelled.** Wording that a native speaker hasn't checked is marked "Draft translation, not yet reviewed".
- **Tested.** Automated tests check that an unreviewed draft can never give a verdict in any language, that a draft can't say "false" without a published fact-check, and that the public demo can't reach paid services.

### AI in building Tabbat

The team built Tabbat. We used AI assistants, including Claude, as a guide and a second pair of eyes along the way:

- **Code and tests.** Helped write and fix code and tests, which we checked and ran before keeping.
- **Test data.** Drafted made-up test messages and fact-checks. That is why we say our results are an upper bound, and why AI-drafted fact-checks wait for people to approve them.
- **Translations.** Drafted the Pidgin, Hausa, Yorùbá and Igbo wording. Native speakers then checked the app's wording. The 45 newer fact-checks are not checked yet.
- **Documents.** Helped structure and word our documents in plain language, and checked every number against our test reports.
- **The demo video.** Wrote the scripts that recorded the screens and put the video together. The narration is Tabbat's own Kokoro voice, a computer voice. No AI-made people or images are in it.
- **Following the rules.** Helped us read the organisers' rules and write down our limits plainly.

Every suggestion was reviewed by the team before we used it. The decisions, the safety rules and the verdict rules are our own. Commits made with AI help carry a `Co-Authored-By` line in the git history. Full details: [AI declaration](tabbat/docs/ai-assistance-disclosure.md).

</details>

<details>
<summary><h2><a id="submission-documents"></a>Submission documents</h2></summary>

Everything the organisers asked for:

| Item | Where |
| --- | --- |
| Working app | [Live demo](https://tabbat-production.up.railway.app/check), or [run it yourself](#development) |
| Demo video (3 minutes or less) | [Watch it](https://tabbat-production.up.railway.app/video/tabbat-demo.mp4) (2:48), [full quality and subtitles](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-v4) |
| Problem statement | [problem-statement.md](tabbat/docs/problem-statement.md) |
| Methodology | [methodology.md](tabbat/docs/methodology.md) |
| Evidence: results and test data | [Test results](#test-results), [test sets](tabbat/scripts/eval-sets/) |
| Evidence: screenshots | [49 screenshots](tabbat/docs/screenshots/README.md) |
| Evidence: failure cases | [where it goes wrong](tabbat/docs/matching-errors.md) |
| `MODEL_CARD.md` | [model-card.md](tabbat/docs/model-card.md) |
| `SAFETY_AND_LIMITATIONS.md` | [safety-and-limitations.md](tabbat/docs/safety-and-limitations.md) |
| `DATASHEET.md` | [datasheet.md](tabbat/docs/datasheet.md) |
| `ARCHITECTURE.md` and API | [architecture.md](tabbat/docs/architecture.md), [api.md](tabbat/docs/api.md) |
| Open licence | [MIT](LICENSE), [NOTICE](NOTICE) |
| Organisers' checklist | [template-checklist.md](tabbat/docs/template-checklist.md) |

</details>

<details>
<summary><h2><a id="development"></a>Development</h2></summary>

The app is in [`tabbat/`](tabbat/): the website and API (`src/`), the iPhone app (`ios/`), the Android app (`android/`), tests (`tests/`), test sets and scripts (`scripts/`) and the docs (`docs/`). Full guide: [tabbat/README.md](tabbat/README.md).

Needs Node.js 22.13 or newer. No database, paid service or internet needed.

```sh
cd tabbat
npm install
npm run dev              # the app on http://localhost:3000
npm run staff -- demo    # test staff accounts, to open the staff pages
npm test                 # automatic checks
npm run typecheck
npm run build
```

To run the public demo version with Docker, see [aws-deploy.md](tabbat/docs/aws-deploy.md). We didn't have Docker on our laptop, so we haven't run that ourselves. The live demo uses almost the same setup on Railway ([railway-deploy.md](tabbat/docs/railway-deploy.md)).

</details>

<details>
<summary><h2><a id="team-and-licences"></a>Team and licences</h2></summary>

**10x Brains:** Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, testing and languages).

- **Tabbat (the `tabbat/` folder):** [MIT](LICENSE). The fonts in `tabbat/public/fonts/` (SIL Open Font License 1.1) and the npm packages keep their own licences.
- **The organisers' files:** this repository started as a copy of the #AI4Elections Hackathon repository by Rise Networks. Their code is MIT, and their documents and made-up data are CC BY 4.0. Their original README: [docs/00_hackathon_template_README.md](docs/00_hackathon_template_README.md).

</details>
