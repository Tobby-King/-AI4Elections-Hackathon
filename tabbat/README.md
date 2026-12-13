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

A "Not verified" answer about the election date, polling hours, PVC collection or a polling unit's location may also show **what the signed registry currently says on this topic**. This is the current signed notice from the named or likely issuer, with its check code and dates. It is context, not a verdict on the message ([related notice](docs/related-notice.md)).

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

`npm run reset` deletes your local demo data. We develop on macOS. On every push and pull request that changes the app, CI runs the tests, typecheck, build and a Docker image build on Ubuntu Linux ([tabbat-ci.yml](../.github/workflows/tabbat-ci.yml)). Windows has not been checked.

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

Invented demo data, not an INEC service. All 49 pictures, with captions and failure cases marked: [docs/screenshots/](docs/screenshots/README.md).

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

A known failure, shown on purpose: on 9 December the same "election postponed" rumour in Hausa was **not** matched and went to a person ([picture](docs/screenshots/web-check-hausa-rumour.png)). Since the matcher changes of 11 December the live demo matches it (checked 12 December). Hausa recall was 15.6% on the second sealed set and 63.3% on the third, so one fixed sample says little.

## Results

Claim matching was re-measured on 11 and 12 December 2026, and **each row names its commit**. Recall was **68% on the 45 new fact-checks (AI-written test, `final3`) and 15.6% on the original 8 (second sealed set)**. The 45 new fact-checks, the development sets and the sealed sets `final3` and `final4` were all drafted by AI in the same two days, so these are upper bounds for that kind of text. No person has reviewed the 45 new fact-checks, so **the app never shows a verdict from them** (`isUnreviewedDraft` in `src/lib/tabbat.ts`). A message that matches one goes to a fact-checker with a ticket. Older rows: 9 December 2026, commit `8e1d987`. The altered-notice test was re-run on the new code and gave the same counts.

All test data is synthetic (invented) and AI-drafted. Precision means how many answers were right. Recall means how many known claims were found. Ranges are 95% Wilson ranges.

| Test | Result | What it means |
|---|---|---|
| Signature check | Only the signed text is called official. A short list of harmless forwarding changes is allowed (spacing, capitals, forwarding banners, common emoji added when forwarding, *bold* marks, date and time formats, a dropped correct weekday). Automatic tests cover signing, the hash chain, key rotation and withdrawal | The main check. It does not guess. Some punctuation changes are still ignored (see [Main limits](#main-limits)) |
| Edited notices wrongly called official | **0 of 4,470** scripted edits (range 0–0.1%). 1,407 before the fix | The fix was written while seeing these cases. Some punctuation changes are still ignored |
| Harmless changes wrongly called altered | **Sealed test (new, 1,103 harmless and 717 tampered copies, 5 languages, run once): 14 of 1,103 harmless copies (1.3%, range 0.8–2.1%) wrongly called altered. Before the fix 463 (42.0%) were not called official, 458 of them called altered. 0 of 717 tampered copies called official, before and after.** First set (no longer held out): 1 of 1,006, 103 before | Forwarded copies (Fwd:, copied-chat names, "Sent from my iPhone", phone and naira formats, tone marks left out) are now recognised. Report: [altered-notice-sealed.md](docs/altered-notice-sealed.md) |
| **What the voter sees: fourth sealed test (`final4`), clean, run once on `ef81fe2` (shipped setting)** | 320 texts, 5 languages, sealed before the precision changes. 130 (40.6%) should get no answer, 50 of them near misses (right topic, wrong date, place, number or body). **6 verdicts shown, 6 right (precision 100%, range 61–100%); 0 wrong on all 320.** Recall 3.2% (6 of 190) | Only the 8 reviewed fact-checks may give a verdict, so voters rarely get one. 6 answers cannot show 99% precision: even 150 of 150 right would have a lower bound of about 97.5% |
| Matching at the shipped setting, development sets (`ef81fe2`) | dev4, dev3, validation and `test.jsonl` (931 texts): 310 right, **0 wrong**, 50.3% recall | Tuned on these sets, so not a fair test. The matcher's accuracy on the 45 drafts in `final4` was not measured |
| **Claim matching, third sealed test (`final3`), clean, run once on `29fb335`, before the review rule** | 240 texts, 5 languages, sealed (SHA-256 in the doc) before any matcher change. **102 of 150 known claims found (68.0% recall, range 60–75%). 102 of 104 answers right (98.1% precision, range 93–99%).** No answer on 56.7% of texts | Finds most rumours about the new fact-checks; 2 wrong answers, both on messages that say the opposite |
| Same test, by language (recall / precision) | English 73.3% / 100%, Pidgin 86.7% / 100%, Hausa 63.3% / 100%, Yorùbá 53.3% / 94.1%, Igbo 63.3% / 95.0% | Yorùbá is still the weakest |
| Same test, by kind of text | Direct 9 of 20, **reworded 24 of 40, chat style 33 of 45**, noisy 36 of 45. Hard negatives: 2 wrong of 50; rumours not in the archive: 0 wrong of 25 | Rewording is found now, for the new fact-checks |
| Same test, the first 8 fact-checks | 8 of 28 found | The slot check stays off for them: on our 300+ trick tests it answered 100+ messages it should not |
| Same test, scripted typos | Recall 68.0% → 39.3% | Typos still hurt |
| Same test, simple word overlap / plain TF-IDF | 46.7% / 50.0% recall, 84.3% / 88.2% precision | Tabbat finds more and is more often right |
| **Previous run (commit `8e1d987`)**: second sealed test, clean | 30 of 192 found (15.6%, range 11–21%); 30 of 30 right (100%, range 89–100%). Reworded 0 of 48, chat 0 of 48 | The old matcher |
| Older sealed sets re-run on `29fb335` (**not clean**) | Second set: 30 of 31 right (96.8%), 15.6% recall. First set: 13 of 16 right (81.3%), 9.0% recall | Not re-scored after the fixes these errors led to (`e4ce586`, `ef81fe2`). The clean reports are unchanged; re-runs are in [evaluation-rerun-2026-12-11.md](docs/evaluation-rerun-2026-12-11.md) |
| Older matching test (`test.jsonl`, no longer held out) | 0 of 160 found; 0 wrong on 20 denials (2 wrong before `ef81fe2`) | Its errors were read and used to write the denial rules, so it is now development data |
| Organisers' 300 claims | **Previous run: 0 matched. Now: 159 matched, each to the fact-check written for its pattern; 0 wrong. None is shown as a verdict yet, because those fact-checks are unreviewed.** 132 of the 300 are labelled true or unverifiable, so no answer is right for them. 9 "voting app cancelled" claims (false) were not matched | **Coverage, not skill:** we wrote 5 fact-checks after reading this data. Only 9 sentence patterns |
| Triage (reading order) | Sealed triage set (420 messages, 5 languages, scored once): **188** reads to find 80% of harmful messages; 7-word English keyword list 331, random 334. Organisers' 300 claims: 137 reads, keyword list 137 (was 184) | Beats the keyword list on the multilingual stream, but that list does about as well as random order there (331 against 334 reads), so it is a low bar; only ties it on the organisers' English claims. Synthetic, AI-drafted data; reading time simulated ([evaluation-triage.md](docs/evaluation-triage.md)) |
| Text cleaning | 93.9% of 196 cases (92.3% before). 7 of the 196 are not harmless ("Monday to Friday" with a day cut), so 100% is the wrong target; without them 184 of 189 (97.4%) | The 5 left are bold marks spanning a forwarding line or quote mark |
| Load test, JSON file before (`cd7f94f`) and SQLite after (`a8b2dd6`) | 100 checks at once: 297 / 232 answers a second before, 1,048 / 865 after (two runs each). 0 errors in every row | Faster under load, on one busy laptop. Fit for a demo, not a national election |
| `npm audit` | 0 known problems | Libraries checked on 9 December 2026 |

The fact-check archive holds 53 invented fact-checks: the first 8 (summaries reviewed by native speakers on 10 December) and 45 added on 11 December, drafted with AI and **not yet checked by an editor or native speakers** (their answers name the source "Demo Fact Desk, AI-drafted"). Two team editors can approve each one in English with the [editor review kit](docs/kits/editor-review.md); only then may it give a verdict, and its translations stay marked as drafts. 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission. No test set covers them.

Sources: [fourth sealed test](docs/evaluation-final4.md), [third sealed test](docs/evaluation-final3.md), [re-runs](docs/evaluation-rerun-2026-12-11.md), [second sealed test](docs/evaluation-final2.md), [first sealed test](docs/evaluation-final.md), [older and organisers' tests](docs/evaluation-claims.md), [matching errors](docs/matching-errors.md), [edited notices](docs/altered-notice-test.md), [text cleaning](docs/evaluation-report.md), [sealed triage test](docs/evaluation-triage.md), [sealed altered-notice test](docs/altered-notice-sealed.md), [load test](docs/load-test.md) (before: `cd7f94f`, after: `a8b2dd6`), [security check](docs/security-check.md).

## Main limits

- Matching: on the third sealed test the matcher found 68% of claims, with 98% precision. But the test, the development sets and the archive were all AI-drafted, so real WhatsApp text will do worse. For the first 8 fact-checks, reworded and chat-style claims are still mostly missed. Voters see verdicts only from those 8 reviewed fact-checks: 3.2% recall and 0 wrong on the fourth sealed test. A wrong match could make a true correction look false, so new fact-checks give verdicts only after a person reviews them.
- "0 of 4,470" does not prove every edit is caught. A full stop after a time and a colon added after a word are still ignored. Brackets or quote marks added around a date or a word are now caught as altered (checked on 12 December 2026 against every signed seed notice, and on the live demo).
- The Pidgin, Hausa, Yorùbá and Igbo text the app shows was drafted with AI. On 10 December 2026 native speakers (names withheld) checked every row of the [review sheets](docs/language-review.md) and found it correct. The test texts were AI-drafted and were not part of that review.
- No test by a voter, fact-checker or outside security expert is recorded.
- Staff safety is built but must be switched on. The two-person rule (one person proposes a verdict, AI draft or registry change, a different person approves; the proposer's own approval is refused by the server) is on when `NODE_ENV=production` and off on a local copy unless `TABBAT_TWO_PERSON_RULE=true`. Two-step sign-in (authenticator code or recovery code) is optional unless `TABBAT_REQUIRE_2FA=true`. One person holding two accounts defeats the two-person rule. There are no hardware keys, and people cannot change their own password. The public demo has no staff sign-in, so judges cannot try either there: see the [screenshots](docs/screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in) and the "How staff safety works" panel on `/transparency`.
- Keys are encrypted on the server, with the encryption key in the same server's settings (the path to a key store or KMS is in the [security check](docs/security-check.md#moving-the-encryption-key-off-the-server)).
- Redaction is partial. About 300 common Nigerian names are removed, but names not on that list, names typed in lower case, street addresses, voter card numbers and some links and numbers get through ([name redaction](docs/name-redaction.md)).
- It reads text, not images, sound or video.
- The related-notice context appears on 8.9% of "Not verified" answers on the dev sets. A person (an AI assistant, not a native speaker) judged 71 of those 77 to be on topic. In 5 cases the national notice was shown for a claim about one town. It covers 4 topics only, and its cues are AI-drafted ([related notice](docs/related-notice.md)).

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

<!-- TODO(team): replace the demo video link above with the YouTube link of tabbat-v4.mp4 and its length. -->

## Team and licence

10x Brains: Jhmeel Mikail (team lead, AI/ML) and Oluwatobi Olatunji (research, evaluation and languages).

Licence: [MIT](LICENSE) for our own work. Other work keeps its own licence: the fonts in `public/fonts/` (SIL Open Font License 1.1), the npm packages, and the organisers' files and data outside this folder.
