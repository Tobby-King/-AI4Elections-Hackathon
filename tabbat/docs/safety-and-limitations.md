# Safety, Privacy and Limitations Statement

This statement follows the organisers' template, `docs/05_templates/SAFETY_AND_LIMITATIONS.md` at the repository root. Sections 1 to 6 match the template. Section 5 adds a list of what is needed before any real-world testing.

Tabbat is a prototype with invented data. It is not an INEC service, and INEC has not endorsed it. **It must not be used in a real election in its current state.**

**About the numbers.** All evaluations were run on 9 December 2026, on commit `8e1d987`. The load test is the exception: it ran on `cd7f94f` (before) and `a8b2dd6` (after). Since then, the code has changed in what the app shows (the transparency page and Ask Tabbat, first in `a1a1eba`), in a code comment in `matcher.ts`, in the report scripts, and in one safety change to the claim check (`8c104c4`). `git diff 8e1d987 -- tabbat/src/lib` lists every change. That change makes the check stricter. A fact-check's doubt flag now comes from its claim only, and laughing signs (😂 😆 💀) count as doubt, like 🤣. It can only hold back answers, never add one. On the development set (validation) it cost 3 true matches (recall 72.5% to 70.6%) and added no wrong ones. We did not re-run the sealed sets, so their recall on today's code may be a little lower than shown. All test data is synthetic. For claim matching see [evaluation-final2.md](evaluation-final2.md) (the clean sealed test) and [evaluation-final.md](evaluation-final.md). For the other parts see [evaluation-report.md](evaluation-report.md) and [altered-notice-test.md](altered-notice-test.md). If this page and a report disagree, the report is right.

## 1. Compliance with hackathon rules

We ticked each box after checking the code and documents on 8 December 2026. The evidence is under each box. The team representative confirms the team's own conduct by signing section 6.

- [x] **No live/institutional system accessed or tested.**
  The code has no connection to INEC, IReV or any other electoral system. The only INEC address in the code is a link for users to open themselves (`src/lib/scope.ts`); the app never fetches it. Live X and live news search are off unless an operator switches them on (`MONITOR_LIVE_SEARCH`), and even then they read public news and posts, not electoral systems.
- [x] **Only synthetic, public or authorised data.**
  Every notice, post, account and test message is invented, and so are the archive's 8 fact-checks. 35 real public fact-checks (22 CDD, 13 DUBAWA) are prepared but switched off: neither outlet publishes terms that clearly allow a stored archive, and the Track 1 rule says real fact-checks may be used only if the licence permits. They turn on only after an outlet gives written permission. The organisers' synthetic claims are used for testing under CC BY 4.0. Full list: [datasheet.md](datasheet.md). We did not run a separate scan for personal data.
- [x] **Nonpartisan; no persuasion or microtargeting.**
  Tabbat checks messages about the voting process. It follows claims, not people or parties. It has no feature for sending messages to chosen groups of voters. It only replies to the person who asked. Monitoring refuses partisan topics with a word list (`src/lib/monitor/safety.ts`), which can miss names.
- [x] **Human oversight for consequential decisions.**
  Only a person with the approver role, signed in with their own account, can publish a verdict. Only a signed-in issuer can sign or withdraw a notice. Each action is logged with the person's name. When Tabbat is unsure, it gives no verdict and makes a ticket for a person. **One exception:** when a new message matches a fact-check a person already published, Tabbat shows that fact-check without a fresh human review.

## 2. Risk register

Likelihood and impact are our own judgement, not measurements. Rates come from the reports linked in each row.

| Risk | Who could be harmed | Likelihood | Impact | Mitigation | Residual |
|---|---|---|---|---|---|
| **False positive** (e.g. legitimate content flagged): a genuine notice called "altered" | Voters and issuers | Medium. Some harmless changes are flagged ([altered-notice-test.md](altered-notice-test.md)) | Medium | The original signed text and the changed words are shown, so a person can judge | Lost trust in real notices |
| **False positive:** a true message or a denial matched to a false-claim fact-check | Voters and honest speakers | Low in tests: 0 of 192 should-not-match texts in the clean sealed test, 144 of them hard negatives ([evaluation-final2.md](evaluation-final2.md)), but that does not prove zero | High | Strict check of subject, action, place and time; the source is shown | New wording may still fool it |
| **False negative:** a known rumour not matched | Voters and fact-checkers | Very high. 162 of 192 known claims were missed in the clean sealed test ([evaluation-final2.md](evaluation-final2.md)) | Medium | No verdict; sent to a person with a ticket | Slow answers when people are busy |
| **False negative:** an edited notice called "official" | Voters | Low on tested edits; unknown on new ones | High | Strict exact-copy check | Some punctuation edits are ignored. See section 4 |
| **Bias against language/group** | Pidgin, Hausa, Yorùbá and Igbo speakers | High | High | Results published by language; asks when unsure of the language; one native speaker per language checked every voter string on 10 December 2026 | One reviewer per language, names withheld. Region, gender and disability not tested |
| **Privacy breach / re-identification** | Anyone named in a message | Medium | High | Partial redaction; queue text kept 30 days; ticket lookups never show the text | Names not on the list of about 300, addresses and some numbers are not removed |
| **Misuse by bad actors:** used against opponents | Candidates, campaigners, the public | Medium | High | Follows claims, not accounts; partisan topics refused; staff actions logged | Names missing from the word list; one reviewer can publish |
| **Misuse by bad actors:** stolen password or signing key | Everyone | Medium | High | One account per person, with roles; passwords of 12 or more characters, hashed with scrypt; lock after wrong tries; keys encrypted at rest (AES-256-GCM); public demo closes staff tools; issuers can withdraw keys and notices | Two-step sign-in is optional unless `TABBAT_REQUIRE_2FA=true`; the encryption key sits in the same server's settings |
| **Adversarial manipulation:** changed wording, spelling, images | Voters | High | Medium | Text cleaning; no verdict when unsure | Reworded text, images and voice notes get through |
| **Adversarial manipulation:** fake SMS, USSD, WhatsApp or Telegram callbacks | Fact-checkers | Medium | Medium | Each callback must carry a signature: HMAC-SHA256 with a 5-minute window and one-time nonce (SMS, USSD), Meta's signature (WhatsApp) or the webhook secret (Telegram). Unsigned ones are refused outside a local test copy; rate and size limits | Real SMS gateways need a small signing proxy, not yet tried. Used nonces are kept in memory, so a restart forgets them |
| **Adversarial manipulation:** queue flooding | Fact-checkers | Medium | High | Rate limits; copies grouped; at most 2,000 queue items | A flood can push out real tickets |
| **Over-reliance by users** | Voters | Medium | High | Plain notes, sources shown, "no verdict when unsure" | People may trust a green answer too much |
| **Wrong demo date believed** | Voters | Medium | High | A demo warning on every page of the web app, in both READMEs, the model card and this statement, and on the phone apps' About screens | Screenshots can travel without the warning |
| **Reviewer error** | Voters, people named | Medium | High | Drafts must be edited before publishing; actions logged | No second check and no public appeal route |

## 3. Privacy and data protection

- **Personal data collected:** the text of messages people send to be checked. The app is designed so voters do not sign up.
- **Not written to the app's data files:** sender phone number, chat ID, IP address. Server and provider logs were not checked.
- **Lawful basis and consent:** not decided, because the demo uses invented data only. A Nigeria Data Protection Act 2023 (NDPA) assessment is needed before any real message is used. See section 5.
- **Minimisation:** queue text is partly redacted before it is saved. Redaction removes common Nigerian mobile number formats, emails, @handles, 11-digit numbers, and Telegram, WhatsApp and X links, and replaces about 300 common Nigerian names with `[name]` ([name redaction](name-redaction.md)). **It misses** names not on that list or typed in lower case, street addresses, voter card numbers, other links and some foreign numbers.
- **Retention:** queue text is kept for 30 days by default, checked hourly and on every save. Approved fact-checks, the signed list and totals stay. Simulated social posts are capped at 1,000 and are not redacted. Monitoring post text and titles are redacted, but saved pictures may stay. See [architecture.md](architecture.md), section 3.
- **Deletion:** there is no self-service deletion. An operator must edit the data files.
- **Access controls:** staff pages need a role and a sign-in. A ticket lookup never shows the message text. Each person has their own account and role (see section 4).
- **Anonymisation:** dashboard groups under 5 are hidden. No other anonymisation method is used, because the data is invented.
- **Voice questions:** the browser's speech feature is used when available. The browser maker may process the sound on its own servers. We did not check those services.
- **Outside services, only when switched on:** messages may go to WhatsApp, Telegram, X, an SMS provider or an AI service. No data transfer agreement or review is recorded.

### Collectors that stay off

The Monitoring code ships with collectors that would read outside websites. **All of them are off by default, off in the hosted demo, and must stay off for the hackathon.** They run only if an operator sets `MONITOR_LIVE_SEARCH=true` (that exact value). In public demo mode the app deletes that setting and the worker secret at start, so they stay off even if it is set by mistake. Nothing here has been run against a real site for this submission.

| Collector | Code | What it would collect |
|---|---|---|
| News feeds (RSS) | `src/lib/monitor/sources.ts` | Headline, short description, link, date and picture link from the public feeds of 12 Nigerian outlets (Premium Times, Punch, Vanguard, Channels TV, Daily Trust, TheCable, The Guardian Nigeria, ThisDay, and BBC Pidgin, Hausa, Yorùbá and Igbo) |
| Google News search | `src/lib/monitor/sources.ts` | The same fields from Google News search results for the watchlist's terms, kept to those outlets |
| X search | `src/lib/monitor/sources.ts` | Recent public posts that match the terms, through X's official API: post text, link, date, like and repost counts, picture links. No author fields are asked for, but post text can name people |
| Public Telegram channels | `src/lib/monitor/sources.ts` | Posts on public channel preview pages (`t.me/s/<channel>`): text, date, view count, photos |
| Browser worker (Playwright) | `scripts/monitor-worker.mts` | Runs site searches in a real browser, opens each result, and sends the page text, pictures and a screenshot to Tabbat. It obeys robots.txt and never signs in |

**Why they need authorisation first.** The hackathon allows only synthetic, public or authorised data, and no scraping of personal data. Posts, pages and screenshots can contain names, faces and other personal data. Each site's terms may forbid automated collection. Before anyone turns them on, they need written permission from the organisers, a legal check of each source's terms, a data protection assessment under the NDPA 2023, and human review of every flag. Details: [monitoring.md](monitoring.md#live-search-off). The test `tests/collectors-off.test.ts` checks that they are off in the default and public demo configurations.

## 4. Known limitations

### What Tabbat cannot do

- It reads **text only**. It cannot check images, sound or video.
- It cannot say "official" unless the real issuer signs its notices. **No real issuer signs today.** The demo names INEC with demo keys; those notices are invented and are **not from INEC**.
- It cannot decide that a claim is false. Only a person can. It can only show a fact-check a person already wrote.
- It does not work offline. The phone apps need a server.

### Where it fails

- **Claim matching is weak.** On the clean sealed test it found 30 of 192 known claims (15.6% recall, 95% range 11–21%). All 30 answers were right (100% precision, 89–100%). It found **0 of 48 reworded** and **0 of 48 chat-style** claims. With typos added, recall fell to 2.1%. Treat it as a secondary helper for people, not as a check. Figures: [evaluation-final2.md](evaluation-final2.md). The first sealed set, run a second time after the matcher changed, gave 9.0% recall; that run is not a clean test ([evaluation-final.md](evaluation-final.md)).
- **Triage is weak.** On the organisers' 300 claims, a simple keyword list found harmful claims with less reading than Tabbat's ranking (136 reads against 184 to find 80% of false claims). None of those claims was answered from the archive. Figures: [evaluation-claims.md](evaluation-claims.md), Part A.
- **Edited notices.** On 3 December 2026 we found edits, such as a changed weekday, that were wrongly called "official". We fixed the tested cases. This is **not proven for all edits**:
  - The fix was written while seeing these cases.
  - A full stop after a time, brackets, colons and quote marks are still ignored.
  - The test has 7 English notices, 1 Hausa notice, and none in Pidgin, Yorùbá or Igbo.
  - After the fix, more harmless changes were wrongly called "altered": 103 of 1,006, against 88 before. 0 of 4,470 edits were wrongly called "official".
  Figures: [altered-notice-test.md](altered-notice-test.md).
- **Harmless copies not recognised.** Seven kinds of harmless change still stop a genuine notice being recognised. They are listed as known faults in `tests/altered.test.ts`, each with a recorded ceiling (today's number of misses), so the test fails if any of them gets worse: a forwarding mark such as "Fwd:" that is not on its own line, a dash used in place of a colon, invisible characters (soft hyphen, direction marks), Hausa dates, Hausa day names, Hausa typed without the hooked letters ƙ, ɓ and ɗ, and phone numbers spaced differently. These are safe, because the copy is not called "official", but they are unhelpful.
- **Text cleaning** did not reach its 100% target (92.3% of 196 cases). Figures: [evaluation-report.md](evaluation-report.md), section 1.
- **Scale.** SQLite files on one server, used by one program, cannot carry national load. See [load-test.md](load-test.md) and [growth-cost-pilot.md](growth-cost-pilot.md).

### Performance gaps by language and region

- Results differ widely by language. On the clean sealed test, recall was English 15.6%, Pidgin 34.4%, Hausa 15.6%, Yorùbá 7.8% and Igbo 12.5%. Yorùbá typed without tone marks was weakest (3.1%). Pidgin and Igbo found none in the first sealed set's clean run on 3 December. See [evaluation-final2.md](evaluation-final2.md), "By language".
- The archive has Yorùbá and Igbo text for only one claim.
- Every non-English voter answer was drafted with AI. Native speakers (names withheld) checked all of it on 10 December 2026 and asked for no changes. One reviewer per language is a small check: we will ask a second reviewer before any real use. See [language-review.md](language-review.md).
- Regions were not measured. Gender, age and disability groups were not tested.
- All numbers come from invented data. No test with real voters, fact-checkers or outside security testers is recorded.

### The demo date is not real

The demo says the election is on **20 February 2027. That date is made up.** Voice of Nigeria reported 16 January 2027; we did not open INEC's own page. See [public-demo-plan.md](public-demo-plan.md). Real dates come from INEC only.

### Security today

This is what the code does. It is a prototype, not a secure service.

- **Staff sign-in:** one account per person, with roles (fact-checker, approver, issuer, admin). Passwords need 12 or more characters and are hashed with scrypt (a slow, salted password hash). Too many wrong tries lock sign-in for 15 minutes. Only approvers can publish. Approvals, edits, rejections, signing and account changes are logged with the person's name. There is no default account or password. Two-step sign-in with an authenticator app (TOTP) and one-time recovery codes; `TABBAT_REQUIRE_2FA=true` makes it required for approvers, issuers and admins. Two-person rule (`TABBAT_TWO_PERSON_RULE`, on by default in production): one person proposes a verdict, AI draft or registry change and a different person approves it; the log names both. **Limits:** both are off on a local copy unless switched on, and the public demo has no staff sign-in, so judges cannot try them there (pictures from a local copy with both on: [screenshots](screenshots/README.md#staff-safety-two-person-rule-and-two-step-sign-in), and the "How staff safety works" panel on `/transparency`); one person with two accounts defeats the two-person rule; people cannot change their own password, so an admin knows it.
- **Signing keys:** stored in `data/keys.db`, encrypted with AES-256-GCM using `TABBAT_KEY_ENCRYPTION_KEY` from the environment. Production refuses to start without that key. **Limit:** the key sits in the same server's settings, so someone inside the running server can read it.
- **Callbacks:** SMS and USSD callbacks need an HMAC-SHA256 signature (a shared-secret stamp) with a 5-minute window and a one-time nonce. WhatsApp checks Meta's signature. Telegram needs its webhook secret. Unsigned callbacks are refused unless `TABBAT_ALLOW_UNSIGNED_CALLBACKS=true` on a local test copy; that flag never works in production. The basic-phone simulator at `/phone` needs no signature.
- **Phone apps:** the phone checks every signature itself. A build can carry the registry operator's public key (the "built-in key", also called key pinning). Then the phone accepts only a list signed with that key, and shows "Wrong registry" for any other list. Release builds in this repository carry the hosted demo's key and open the hosted demo by default. Debug builds have no key, for testing against a local server, so they trust the key the server sends. Another operator re-pins with `scripts/pin-operator-key.mts`. Details: [threat-model.md](threat-model.md), item 20.
- **Libraries:** `npm audit` reports 0 known problems on 9 December 2026. See [security-check.md](security-check.md).
- **Public demo:** staff pages are closed, outside sending is off, and each visitor is rate-limited.
- **Threats:** see [threat-model.md](threat-model.md).

## 5. Conditions for further testing

Before more testing, with or without real people:

1. **Better results on new data.** Raise matching recall, close the punctuation gaps, and test on new, unseen cases.
2. **Approvals.** Permission from the organisers, and from any issuer whose notices would be used.
3. **Independent security review.** An outside security audit. (Library fixes are applied.)
4. **User research.** Testing with voters, including people with disabilities and basic-phone users, and with working fact-checkers.
5. **Legal review.** Electoral law and data protection, including a retention and deletion plan.
6. **Partner sign-off.** A signing issuer and a fact-checking partner with written rules and trained staff.
7. **Sample size for validation.** A test plan with a sample size chosen by an evaluation expert. We have not chosen one.

### What is needed before any real-world testing

No real person, real message or real notice should go through Tabbat until all of these are in place:

| Need | Why | Status today |
|---|---|---|
| A written agreement with INEC or another electoral body to sign its notices | Without real signers, Tabbat can never say "official" | None. We have no contact with INEC |
| Native-speaker review of all Pidgin, Hausa, Yorùbá and Igbo text | Wrong translations can mislead voters | First review done on 10 December 2026: one native speaker per language, no changes asked. A second reviewer per language is still needed ([language-review.md](language-review.md)) |
| An independent security audit | Keys, sign-in and callbacks protect the word "official" | Not done. Only our own check: [security-check.md](security-check.md) |
| Ethics approval for any study with people | Testing with voters must be safe and fair | Not requested |
| A data protection assessment under the NDPA 2023 | Real messages may hold personal data | Not done |
| Informed consent from every pilot user | People must know what is kept and why | No consent process yet. Draft forms: [kits](kits/README.md) |
| A second sign-in factor, two-person approval, and a public appeal route | One person should not be able to publish alone | Two-step sign-in and the two-person rule are built and tested, and must be switched on for real use (`TABBAT_REQUIRE_2FA=true`; `TABBAT_TWO_PERSON_RULE` is on when `NODE_ENV=production`). No appeal route yet |
| A trained fact-checking team with written rules | Every verdict comes from a person | Not in place |
| Signing keys held in special hardware or a key service | A stolen key could sign false notices | Not done |

## 6. Statement

"This prototype is not approved for operational electoral deployment."

**Not yet signed.** The team representative fills in and signs this block before submission. Nobody else may sign it for them. The step is listed in [human-steps.md](human-steps.md).

| | |
|---|---|
| Name | _(team representative's full name)_ |
| Role | _(e.g. team lead, 10x Brains)_ |
| Team | 10x Brains |
| Signature | _(type your full name, or sign a printed copy)_ |
| Date | _(DD Month 2026)_ |

By signing, the team representative confirms that the boxes in section 1 are true of the team's own conduct, and that this prototype is not approved for operational electoral deployment.
