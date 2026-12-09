# Safety, privacy and limitations statement

Tabbat is a prototype. **It must not be used in a real election in its current state.**

## 1. Compliance with hackathon rules

The team representative should tick these after checking. They are blank on purpose.

- [ ] **No live or institutional system accessed or tested.** Code default: live X and live monitoring search are off.
- [ ] **Only synthetic, public or authorised data.** Data list: [datasheet.md](datasheet.md). The 35 public fact-checks are published articles; we keep our own summary and a link. Their reuse terms are not yet confirmed, so permission must be sought before any public launch.
- [ ] **Nonpartisan; no persuasion or microtargeting.** Code: partisan monitoring topics are refused by a word list, which is not perfect.
- [ ] **Human oversight for consequential decisions.** Code: verdicts need a fact-checker sign-in. Matching an old verdict to a new message is automatic.

## 2. Risk register

Likelihood and impact are our own judgement, not measurements.

| Risk | Who could be harmed | Likelihood | Impact | Mitigation | Remaining risk |
|---|---|---|---|---|---|
| **Wrong "official"** on an edited notice | Voters | Low on tested edits; unknown on new ones | High | Strict copy check | Punctuation gaps remain. See section 4 |
| **False positive:** a true correction matched to a false claim | Voters and honest speakers | 0 of 36 final-test denials; not proof of zero | High | Strict check; source shown | New wording may fool it |
| **False negative:** known rumour not matched | Voters, fact-checkers | Very high: 133 of 144 missed (7.6% recall; 100% precision) | Medium | Sent to people | Slow answers when people are busy |
| **Genuine notice called altered** | Voters and issuers | 103 of 1,006 harmless changes | Medium | Original and changes shown | Lost trust |
| **Wrong demo date believed** | Voters | Medium | High | Warnings in documents | The app shows no warning beside the date |
| **Fake SMS or USSD callback** | Fact-checkers | Medium | Medium | Rate and size limits | Sender is not verified |
| **Language or dialect bias** | Pidgin, Hausa, Yorùbá and Igbo speakers | High | High | Per-language results; translations marked as drafts | No native-speaker review |
| **Privacy breach** | Anyone named in a message | Medium | High | Partial redaction; 30-day queue limit; ticket text not public | Names and other details remain |
| **Misuse against opponents** | Candidates, campaigners, the public | Medium | High | Tracks claims, no account list; partisan words refused; log | Names not on the word list; one reviewer can publish |
| **Evasion:** changed wording, spelling or images | Voters | High | Medium | Text cleaning; abstention | Reworded, image and voice messages |
| **Over-reliance** | Voters | Medium | High | Plain notes and sources | People may trust a green answer too much |
| **Queue flooding** | Fact-checkers | Medium | High | Rate limits; copies grouped; 2,000 items at most | A flood can push out real tickets |
| **Stolen passcode or key** | Everyone | Medium | High | Public demo closes staff tools; lock after wrong tries; 12 or more characters in Docker; key withdrawal | Shared passcode; keys on the server |
| **Reviewer error** | Voters, people named | Medium | High | Edit before publishing; log | No second check or public appeal form |

## 3. Privacy and data protection

- **Collected:** message text people send. Queue text is stored after partial redaction. The app is designed for no sign-up by voters.
- **Not written to the app's data files:** sender phone number, chat ID, IP address. Server and provider logs were not checked.
- **Redaction removes:** common Nigerian mobile formats, emails, @handles, 11-digit numbers, and Telegram, WhatsApp and X links. **It misses:** names, street addresses, voter card numbers, other links and some foreign numbers.
- **Retention:** 30 days for queue text, checked hourly and on every save. Approved text, the registry and totals stay. Simulated posts are capped at 1,000 and not redacted. Monitoring post text and titles are redacted, but saved pictures may stay. See [architecture.md](architecture.md).
- **Access:** staff pages need a role. A ticket lookup never shows the message text.
- **Voice questions:** a browser speech feature is used when available. The browser maker may process the sound on its own servers. Voice-recognition services were not checked.
- **Outside services when switched on:** messages may go to WhatsApp, Telegram, X, an SMS provider or an AI service. No transfer agreement or review is recorded.
- **Lawful basis and consent:** not decided, because this demo uses invented data. A Nigeria Data Protection Act 2023 assessment is needed before real messages.
- **Deletion:** no self-service tool. An operator must edit the data.

## 4. Known limitations

### The demo date is not real

The demo says the election is on **20 February 2027. That date is made up.** Voice of Nigeria reported 16 January 2027; we did not open INEC's own page. See [public-demo-plan.md](public-demo-plan.md).

### Edited notices called "official"

On 3 December 2026 we found edits that were wrongly called official, such as a changed weekday. In a larger test, 1,407 of 4,470 edits got through. After the fix, **0 of 4,470** do. Our own three examples now return "altered".

This is fixed for the tested cases, **not proven for all**:

- The fix was written while seeing these cases.
- Comma and full stop edits inside a notice are now caught. A full stop after a time, brackets, colons and quote marks are still ignored.
- The test has 7 English notices, 1 Hausa notice and none in Pidgin, Yorùbá or Igbo.
- False alarms rose from 88 to 103 of 1,006 harmless changes.

Source: [altered-notice-test.md](altered-notice-test.md)

### Other limits

- The final sealed test found 11 of 144 known claims (7.6% recall). All 11 answers were right (100% precision, 95% range 74–100%). Source: [evaluation-final.md](evaluation-final.md)
- Recall by language: English 12.5%, Pidgin 0%, Hausa 4.2%, Yorùbá 14.6%, Igbo 0%.
- The older test now finds 0 of 160. It is stale: its totals were known before the matcher changed. Source: [evaluation-claims.md](evaluation-claims.md)
- None of the organisers' 300 claims was answered from the archive. For reading order, a keyword list beats Tabbat: 136 messages against 184.
- Text cleaning passed 93.9% of 196 cases; the target was 100%. Source: [evaluation-report.md](evaluation-report.md)
- Package fixes are not applied yet. Source: [security-check.md](security-check.md)
- Signatures help only if real issuers use them. None does today.
- The demo names INEC with demo keys. Those notices are invented and are **not from INEC**.
- Only text and captions are checked. Images, sound and video are not.
- Every translated voter answer awaits native-speaker review. All fact-check summaries exist in five languages, but the translations are unreviewed AI drafts.
- All numbers are from invented data. No test with real users, outside security testers or fact-checkers is recorded.
- JSON files and one program cannot carry national load.

## 5. Conditions for further testing

Before real people use Tabbat:

1. Raise recall, close the punctuation gaps, and test on new, unseen cases.
2. Permission from the organisers, and from any issuer whose notices would be used.
3. Apply the package fixes. Independent security review.
4. Legal and data-protection review, including a retention and deletion plan.
5. Native-speaker review in all five languages.
6. User testing with voters, including people with disabilities and basic-phone users.
7. Per-person sign-in with a second factor, two-person approval and an appeal route.
8. A test plan with a sample size chosen by an evaluation expert. We have not chosen one.
9. A trained fact-checking team with written rules.

## 6. Statement

"This prototype is not approved for operational electoral deployment."

Signed (team representative): ______________________________

Date: ______________________________
