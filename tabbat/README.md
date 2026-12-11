# Tabbat

**Tabbat helps people check whether an election message was signed by the body it names. If it cannot tell, it sends the message to a person.**

The name comes from the Hausa *tabbata*: "to be certain". Built by 10x Brains for the AI4Elections Hackathon, Track 1.

Judges: the [repository README](../README.md) lists every part of the submission package.

> **Prototype with invented data.** It is not an INEC service, and INEC has not endorsed it. The demo's election date, 20 February 2027, is made up and is **not the real date**. Do not use Tabbat for real voting decisions.

## How it works

| Step | Question | Possible answer |
|---|---|---|
| 1 | Was this message signed? | Official, altered or outdated |
| 2 | Has a person already fact-checked this claim? | The published fact-check and its source |
| 3 | Neither? | "Not verified", with a ticket for a person |

Only a signature can say "official". Only a person can decide that a claim is false. A computer may match a new message to that person's earlier verdict.

## Try it

You need Node.js 22.13 or newer (check with `node -v`). Older versions lack the built-in SQLite module the app uses. You do not need a database or a paid service.

```bash
cd tabbat
npm install
npm run dev
```

Open http://localhost:3000. The checker is at http://localhost:3000/check. Demo data appears by itself. For the staff pages, run `npm run staff -- demo` once: it makes sample accounts and prints their passwords (local copies only).

```bash
npm test       # automatic checks
npm run eval   # rebuild the main evaluation reports
```

`npm run reset` deletes your local demo data. We have checked the code on macOS only, not on Windows or Linux.

## Screens

| Screen | Path | Use |
|---|---|---|
| Home | `/` | What Tabbat does, in three steps |
| Check | `/check` | Check a message or ticket |
| Phone | `/phone` | Try simulated SMS and USSD |
| Social | `/social` | Try a simulated X feed |
| Issuers | `/issuer` | Sign and withdraw notices |
| Fact-checkers | `/review` | Review messages and publish answers |
| Monitoring | `/monitor` | Follow sample voting rumours |
| Registry | `/registry` | Check the signed list |
| Dashboard and Ask | `/dashboard`, `/ai` | See totals |
| Transparency | `/transparency` | See public results |

### Screenshots

Invented demo data, not an INEC service. All 36 pictures, with captions and failure cases marked: [docs/screenshots/](docs/screenshots/README.md).

| A changed "INEC notice" is caught, with the changed words | The real notice is official |
|---|---|
| ![Altered notice with word differences](docs/screenshots/web-check-altered-diff.png) | ![Genuine notice verified as official](docs/screenshots/web-check-genuine-official.png) |
| **A Pidgin rumour matched to an invented fact-check** | **No match: no verdict, handed to a person with a ticket** |
| ![Pidgin rumour matched to a fact-check](docs/screenshots/web-check-pidgin-factcheck.png) | ![No match, ticket for a person](docs/screenshots/web-check-no-match-ticket.png) |
| **Phone over USSD, in Hausa** | **Results published openly, weak spots included** |
| ![USSD check in Hausa](docs/screenshots/web-phone-ussd-verified-hausa.png) | ![Transparency page](docs/screenshots/web-transparency.png) |

| iPhone: official, checked on the phone | iPhone test build pinned to another key: this server is refused | Android: a changed notice |
|---|---|---|
| ![iPhone verified](docs/screenshots/ios-check-verified.png) | ![iPhone wrong registry](docs/screenshots/ios-registry-wrong-key.png) | ![Android altered](docs/screenshots/android-check-altered.png) |

Release builds are pinned to the hosted demo's key and open that demo by default, so they refuse another registry as in the middle picture. Debug builds are unpinned for local testing and trust the key the server sends. Another operator re-pins with [`scripts/pin-operator-key.mts`](scripts/pin-operator-key.mts).

Until 11 December 2026 the same "election postponed" rumour in Hausa was **not** matched and went to a person ([picture of that failure](docs/screenshots/web-check-hausa-rumour.png)). It is matched now: the claim check learned the Hausa opener "hukumar zabe ta ce" ("the electoral commission says").

## Results

Claim matching was re-measured on 11 December 2026, on commit `29fb335`: the archive grew from 8 to 53 invented fact-checks and a slot check was added ([evaluation-final3.md](docs/evaluation-final3.md)). The other rows are from 9 December 2026, commit `8e1d987`; the altered-notice test was re-run on today's code with the same counts.

All test data is synthetic (invented) and AI-drafted. Precision means how many answers were right. Recall means how many known claims were found. Ranges are 95% Wilson ranges.

| Test | Result | What it means |
|---|---|---|
| Signature check | Only the signed text is called official. A short list of harmless forwarding changes is allowed (spacing, capitals, forwarding banners, common emoji added when forwarding, *bold* marks, date and time formats, a dropped correct weekday). Automatic tests cover signing, the hash chain, key rotation and withdrawal | The main check. It does not guess. Some punctuation changes are still ignored (see [Main limits](#main-limits)) |
| Edited notices wrongly called official | **0 of 4,470** scripted edits (range 0–0.1%). 1,407 before the fix | The fix was written while seeing these cases. Some punctuation changes are still ignored |
| Harmless changes wrongly called altered | **103 of 1,006** (10.2%, range 8.5–12.3%). 88 before | More false alarms than before |
| **Claim matching, third sealed test (new, clean, run once)** | 240 texts, 5 languages, sealed (SHA-256 in the doc) before any matcher change. **102 of 150 known claims found (68.0% recall, range 60–75%). 102 of 104 answers right (98.1% precision, range 93–99%).** No answer on 56.7% of texts | Finds most rumours about the new fact-checks; 2 wrong answers, both on messages that say the opposite |
| Same test, by language (recall / precision) | English 73.3% / 100%, Pidgin 86.7% / 100%, Hausa 63.3% / 100%, Yorùbá 53.3% / 94.1%, Igbo 63.3% / 95.0% | Yorùbá is still the weakest |
| Same test, by kind of text | Direct 9 of 20, **reworded 24 of 40, chat style 33 of 45**, noisy 36 of 45. Hard negatives: 2 wrong of 50; rumours not in the archive: 0 wrong of 25 | Rewording is found now, for the new fact-checks |
| Same test, the first 8 fact-checks | 8 of 28 found | The slot check stays off for them: on our 300+ trick tests it answered 100+ messages it should not |
| Same test, scripted typos | Recall 68.0% → 39.3% | Typos still hurt |
| Same test, simple word overlap / plain TF-IDF | 46.7% / 50.0% recall, 84.3% / 88.2% precision | Tabbat finds more and is more often right |
| **Previous run (commit `8e1d987`)**: second sealed test, clean | 30 of 192 found (15.6%, range 11–21%); 30 of 30 right (100%, range 89–100%). Reworded 0 of 48, chat 0 of 48 | The old matcher |
| Second sealed test, run 2 on `29fb335` (**not clean**) | 30 of 192 found (15.6%); 30 of 31 right (96.8%) | One hard negative now gets a new fact-check |
| First sealed test, run 3 on `29fb335` (**not clean**) | 13 of 144 found (9.0%); 13 of 16 right (81.3%) | 3 wrong, all from the slot check. Two rules were fixed after seeing them, and **not** re-scored. Run 2 (`8e1d987`): 13 of 13 right |
| Older held-out matching test (`test.jsonl`) | 0 of 160 found; **2 wrong answers on 20 denials** (new fact-checks) | Its rumours are all about the first 8. The 2 errors are known and not fixed, so this set stays held out |
| Organisers' 300 claims | **Before: 0 answered. Now: 159 answered, each with the fact-check written for its pattern; 0 wrong. 141 to people: 132 labelled true or unverifiable (rightly no answer), 9 "voting app cancelled" (false) not matched** | We wrote 5 fact-checks after reading this data, so this shows coverage, not skill on new rumours. Only 9 sentence patterns |
| Triage (reading order) | 184 messages to find 80% of false claims; a keyword list needs **136** | The simple list wins. Triage is a secondary helper |
| Text cleaning | 92.3% of 196 cases | Target of 100% missed |
| Load test, JSON file before (`cd7f94f`) and SQLite after (`a8b2dd6`) | 100 checks at once: 297 / 232 answers a second before, 1,048 / 865 after (two runs each). 0 errors in every row | Faster under load, on one busy laptop. Fit for a demo, not a national election |
| `npm audit` | 0 known problems | Libraries checked on 9 December 2026 |

The fact-check archive holds 53 invented fact-checks: the first 8 (summaries reviewed by native speakers on 10 December) and 45 added on 11 December, drafted with AI and **not yet checked by an editor or native speakers** (their answers name the source "Demo Fact Desk, AI-drafted"). 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission. No test set covers them.

Sources: [third sealed test](docs/evaluation-final3.md), [second sealed test](docs/evaluation-final2.md), [first sealed test](docs/evaluation-final.md), [older and organisers' tests](docs/evaluation-claims.md), [matching errors](docs/matching-errors.md), [edited notices](docs/altered-notice-test.md), [text cleaning and triage](docs/evaluation-report.md), [load test](docs/load-test.md) (before: `cd7f94f`, after: `a8b2dd6`), [security check](docs/security-check.md).

## Main limits

- Matching: 68% recall and 98% precision on the third sealed test, but the test, the dev set and the archive were all AI-drafted, so real WhatsApp text will do worse. For the first 8 fact-checks reworded and chat-style claims are still mostly missed. 2 of 104 answers were wrong, on messages saying the opposite of the claim; such a mistake can make a true correction look false.
- "0 of 4,470" does not prove every edit is caught. A full stop after a time, brackets, colons and quote marks are still ignored.
- The Pidgin, Hausa, Yorùbá and Igbo text the app shows was drafted with AI. On 10 December 2026 native speakers (names withheld) checked every row of the [review sheets](docs/language-review.md) and found it correct. The test texts were AI-drafted and were not part of that review.
- No test by a voter, fact-checker or outside security expert is recorded.
- One account per person, with roles, but one approver can still publish alone and there is no two-step sign-in. Keys are encrypted on the server, with the encryption key in the same server's settings.
- Redaction misses names, addresses and some numbers and links.
- It reads text, not images, sound or video.

More: [safety and limitations](docs/safety-and-limitations.md), [security check](docs/security-check.md), [accessibility check](docs/accessibility-check.md).

## Privacy and public demo

Tabbat does not write sender phone numbers or chat IDs to its data files. Unmatched text is partly redacted and kept for 30 days by default. Please do not enter private details.

`TABBAT_PUBLIC_DEMO=true` closes staff tools and posting, and switches off paid and outside services (Claude, X, WhatsApp, live search). Tabbat's own self-hosted model and voices are off too, unless `TABBAT_DEMO_OWN_AI=true`. It is on in Docker and in the [hosted demo](docs/railway-deploy.md), and off locally. See the [deployment guide](docs/aws-deploy.md).

The hosted demo sets `TABBAT_DEMO_OWN_AI=true`, so its `/api/health` reports the model as connected and 28 voices available. The Check page reads answers aloud with Tabbat's own voices. Ask Tabbat still answers with its built-in rules, because the model scored below them. No public page sends text to the model.

## Collectors that stay off

The Monitoring code includes collectors for news feeds (RSS), Google News search, X search, public Telegram channel pages and a Playwright browser worker (`scripts/monitor-worker.mts`). They would collect headlines, post text, dates, view and like counts, pictures, and page text and screenshots. **They are off by default, off in the hosted demo, and must stay off for the hackathon.** They run only with `MONITOR_LIVE_SEARCH=true`, and public demo mode removes that setting. Turning them on would need written permission from the organisers, a check of each site's terms and a data protection assessment. What each collects: [safety and limitations](docs/safety-and-limitations.md#collectors-that-stay-off). Test: `tests/collectors-off.test.ts`.

## AI use

Core checks work without generative AI. Optional AI can write drafts, and a person must approve every draft. See the [AI declaration](docs/ai-assistance-disclosure.md) for what AI does in Tabbat and which AI tools helped build it.

## Documents

- **Start:** [problem](docs/problem-statement.md), [method](docs/methodology.md), [checklist](docs/template-checklist.md)
- **How it works:** [architecture](docs/architecture.md), [API](docs/api.md), [model card](docs/model-card.md), [data](docs/datasheet.md), [matching errors](docs/matching-errors.md)
- **Safety:** [limits](docs/safety-and-limitations.md), [threats](docs/threat-model.md), [monitoring](docs/monitoring.md)
- **Demo and next steps:** [script](docs/demo-script.md), [kit](docs/demo-kit.md), [public demo plan](docs/public-demo-plan.md), [growth and cost](docs/growth-cost-pilot.md), [language review](docs/language-review.md), [people kits](docs/kits/README.md)
- **Optional channels:** [WhatsApp](docs/whatsapp-setup.md), [live X](docs/x-live-setup.md)

Hosted demo: https://tabbat-production.up.railway.app/check ([how it is hosted](docs/railway-deploy.md)). Demo video (2:53): [tabbat-demo.mp4](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/download/demo-video-2026-12-09/tabbat-demo.mp4), with subtitles on the [release page](https://github.com/Tobby-King/-AI4Elections-Hackathon/releases/tag/demo-video-2026-12-09).

## Team and licence

10x Brains: Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, evaluation and languages).

Licence: [MIT](LICENSE) for our own work. Other work keeps its own licence: the fonts in `public/fonts/` (SIL Open Font License 1.1), the npm packages, and the organisers' files and data outside this folder.
