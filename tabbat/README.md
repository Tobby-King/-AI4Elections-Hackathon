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

A known failure, shown on purpose: the same "election postponed" rumour in Hausa is **not** matched and goes to a person ([picture](docs/screenshots/web-check-hausa-rumour.png)).

## Results

Measured on 9 December 2026, on commit `8e1d987`. Since then, the code has changed in what the app shows (the transparency page and Ask Tabbat, first in `a1a1eba`), in a code comment in `matcher.ts`, in the report scripts, and in one safety change to the claim check (`8c104c4`). `git diff 8e1d987 -- tabbat/src/lib` lists every change. That change makes the check stricter. A fact-check's doubt flag now comes from its claim only, and laughing signs (😂 😆 💀) count as doubt, like 🤣. It can only hold back answers, never add one. On the development set (validation) it cost 3 true matches (recall 72.5% to 70.6%) and added no wrong ones. We did not re-run the sealed sets, so their recall on today's code may be a little lower than shown.

All test data is synthetic (invented). Precision means how many answers were right. Recall means how many known claims were found. Ranges are 95% ranges.

| Test | Result | What it means |
|---|---|---|
| Signature check | Only the signed text is called official. A short list of harmless forwarding changes is allowed (spacing, capitals, forwarding banners, common emoji added when forwarding, *bold* marks, date and time formats, a dropped correct weekday). Automatic tests cover signing, the hash chain, key rotation and withdrawal | The main check. It does not guess. Some punctuation changes are still ignored (see [Main limits](#main-limits)) |
| Edited notices wrongly called official | **0 of 4,470** scripted edits (range 0–0.1%). 1,407 before the fix | The fix was written while seeing these cases. Some punctuation changes are still ignored |
| Harmless changes wrongly called altered | **103 of 1,006** (10.2%, range 8.5–12.3%). 88 before | More false alarms than before |
| **Claim matching, second sealed test (clean, run once)** | **30 of 192 known claims found (15.6% recall, range 11–21%). All 30 answers right (100% precision, range 89–100%).** 0 wrong answers on 192 texts that should get none, 144 of them hard negatives | Careful, but misses most rumours |
| Same test, recall by language | English 15.6%, Pidgin 34.4%, Hausa 15.6%, Yorùbá 7.8%, Igbo 12.5% | Every language found some, but all are low |
| Same test, by kind of text | Word-for-word claims: 22 of 48. **Reworded: 0 of 48. Chat style: 0 of 48** | New wording is not found |
| Same test, simple word overlap | 21.9% recall, 48.8% precision | Finds more, but half its answers are wrong |
| First sealed test, run 2 (**not a clean test**) | 13 of 144 found (9.0% recall, range 5–15%); 13 of 13 right (100% precision, range 77–100%) | The matcher was changed after run 1's totals were known |
| First sealed test, run 1 (3 December, clean) | 11 of 144 found (7.6% recall); 11 of 11 right; Pidgin and Igbo 0 | History: the earlier code |
| Older held-out matching test | 0 of 160 found, before and after the new phrasings | The new phrasings were tuned on the validation set and do not reach new text |
| Organisers' 300 claims | 0 answered from the archive; 300 sent to people | No wrong matches, and no help from matching |
| Triage (reading order) | 184 messages to find 80% of false claims; a keyword list needs **136** | The simple list wins. Triage is a secondary helper |
| Text cleaning | 92.3% of 196 cases | Target of 100% missed |
| Load test, JSON file before (`cd7f94f`) and SQLite after (`a8b2dd6`) | 100 checks at once: 297 / 232 answers a second before, 1,048 / 865 after (two runs each). 0 errors in every row | Faster under load, on one busy laptop. Fit for a demo, not a national election |
| `npm audit` | 0 known problems | Libraries checked on 9 December 2026 |

The fact-check archive holds 8 invented fact-checks. 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission. No test set covers them.

Sources: [second sealed test](docs/evaluation-final2.md), [first sealed test](docs/evaluation-final.md), [older and organisers' tests](docs/evaluation-claims.md), [matching errors](docs/matching-errors.md), [edited notices](docs/altered-notice-test.md), [text cleaning and triage](docs/evaluation-report.md), [load test](docs/load-test.md) (before: `cd7f94f`, after: `a8b2dd6`), [security check](docs/security-check.md).

## Main limits

- Recall is far too low: 30 of 192 known claims on the clean sealed test. Reworded and chat-style claims were never found (0 of 96). Thirty right answers are too few to promise high precision.
- "0 of 4,470" does not prove every edit is caught. A full stop after a time, brackets, colons and quote marks are still ignored.
- The Pidgin, Hausa, Yorùbá and Igbo text the app shows was drafted with AI. On 10 December 2026 native speakers (names withheld) checked every row of the [review sheets](docs/language-review.md) and found it correct. The test texts were AI-drafted and were not part of that review.
- No test by a voter, fact-checker or outside security expert is recorded.
- Staff safety is built but must be switched on. The two-person rule (one person proposes a verdict, AI draft or registry change, a different person approves; the proposer's own approval is refused by the server) is on when `NODE_ENV=production` and off on a local copy unless `TABBAT_TWO_PERSON_RULE=true`. Two-step sign-in (authenticator code or recovery code) is optional unless `TABBAT_REQUIRE_2FA=true`. One person holding two accounts defeats the two-person rule. There are no hardware keys, and people cannot change their own password. The public demo has no staff sign-in, so judges cannot try either there: see the [screenshots](docs/screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) and the "How staff safety works" panel on `/transparency`.
- Keys are encrypted on the server, with the encryption key in the same server's settings (the path to a key store or KMS is in the [security check](docs/security-check.md#moving-the-encryption-key-off-the-server)).
- Redaction is partial. About 300 common Nigerian names are removed, but names not on that list, names typed in lower case, street addresses, voter card numbers and some links and numbers get through ([name redaction](docs/name-redaction.md)).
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
