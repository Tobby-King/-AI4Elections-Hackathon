# Judge Q&A

Short, honest answers for Demo Day and live judging (15 to 16 December 2026). Written 11 December 2026 against main at `04e9153`. If you do not know, say so. Do not give numbers from memory: `{{...}}` placeholders are filled from the final main the day before (see [demo-script.md, "Placeholders to fill"](demo-script.md#placeholders-to-fill)). If a doc linked here and this page disagree, the linked doc is right.

**1. Has INEC adopted this? What if it never signs?**
No. We have no agreement with INEC, and every key and notice in the demo is invented. Without real signers Tabbat cannot say "official" about an INEC notice, and that is our biggest risk. But signing does not have to start with INEC: any body that issues notices (a state electoral commission, a CSO situation room, a newsroom, an observer network) can sign its own today, and unsigned rumours still go to fact-checkers. Adoption path and costs: [growth-cost-pilot.md](growth-cost-pilot.md).

**2. Why signing instead of AI detection of fakes?**
A detector guesses, and a forger can keep editing until it guesses wrong. A signature proves: if one word of a signed notice changes, the check fails, every time, and the voter sees the exact words that changed. On `{{ALTERED_N}}` changed notices none was called official. The cost is false alarms on harmless changes such as reformatting, `{{ALTERED_FALSE_ALARM}}`, and we show the original so a person can judge ([altered-notice-test.md](altered-notice-test.md)).

**3. How good is the rumour matching?**
On a sealed test frozen before tuning, Tabbat found `{{CLAIM_RECALL}}` of known claims, with `{{CLAIM_PRECISION}}` of its answers right, and abstained on `{{ABSTENTION_RATE}}`. On the organisers' 300 claims it answered `{{ORGANISER_ANSWERED}}`. It is tuned to prefer no answer over a wrong one, because a wrong answer to a voter does harm; the cost is that it misses many reworded and chat-style rumours. Per-language results and confidence intervals: the newest `evaluation-final*.md` and `/transparency`.

**4. Who reviewed the four non-English languages?**
One native speaker each for Pidgin, Hausa, Yorùbá and Igbo, on 10 December 2026. They checked every row of the app's voter wording and found it correct. They asked not to be named, so the filled sheets stay outside the public repo; we can show them to the organisers on request. Limits: one reviewer per language, and the test texts were not part of the review ([language-review.md](language-review.md)).

**5. There is scraping code in the repo. Do you scrape?**
No. Collectors for news feeds, X, Telegram and websites ship with the monitoring module, but they run only if an operator sets `MONITOR_LIVE_SEARCH=true`, which is off in the default, local and public demo configurations and must stay off for the hackathon. Turning them on would need written permission, a legal check of each platform's terms and a data-protection assessment, because posts contain personal data ([monitoring.md](monitoring.md)). Every message in the demo is invented.

**6. What data do you use, under what licence?**
Our own invented notices, posts and fact-checks (MIT), and the organisers' synthetic claims for testing (CC BY 4.0). We also prepared summaries of 35 real CDD West Africa and DUBAWA fact-checks, but neither outlet publishes terms that clearly allow a stored archive, so they are switched off until an outlet gives written permission. Details: [datasheet.md](datasheet.md).

**7. What about privacy and retention?**
Voters do not sign up. The sender's phone number, chat ID and IP address are not written to Tabbat's data files. Queue text is partly redacted (Nigerian phone numbers, emails, @handles, WhatsApp, Telegram and X links) and kept for 30 days by default. Honest gaps: redaction misses names and street addresses, there is no self-service deletion, and a Nigeria Data Protection Act assessment is needed before any real message is used ([safety-and-limitations.md](safety-and-limitations.md), section 3).

**8. What happens when it is wrong?**
It can be wrong in two ways: calling a harmless reformat "altered", or matching a rumour to the wrong fact-check. In both cases it shows its source (the signed original or the fact-check), so the reader can see why. When unsure it gives no verdict and opens a ticket for a person. Only a signed-in approver can publish a verdict, every action is logged, and issuers can withdraw a notice or a key. With the two-person rule on (the default in production), one person proposes a verdict, AI draft or registry change and a different person approves it; the log names both. Two-step sign-in (authenticator app codes) can be required for approvers, issuers and admins. Both are off on a local copy unless switched on, and the public demo has no staff sign-in, so they are shown on a local copy ([security-check.md](security-check.md)). Still missing: a public appeal route.

**9. What does it cost, and does it scale?**
The public demo is estimated at about $13 a month and a one-month pilot at about $117 without SMS, from public price lists; these are estimates, not quotes ([growth-cost-pilot.md](growth-cost-pilot.md)). One server with SQLite answered about 860 to 1,050 known-message checks a second at 100 at once, with 0 errors, on one laptop ([load-test.md](load-test.md)); that is ready for a demo, not a national election. Signature checks run on the user's phone, so the server mostly serves a small signed list. The real limits are people (fact-checkers) and SMS costs.

**10. How is this different from Ẹ̀rí?**
They are complementary. Ẹ̀rí traces where a *photo* came from. Tabbat proves whether a *text notice* came from the body it names, in five languages, offline and over USSD. A newsroom could use both: Ẹ̀rí for a reused picture, Tabbat for a forwarded notice. *(Say "offline" only as shown in the demo: the signature checks run on the device once the signed list is downloaded. The phone apps keep no offline copy yet.)*

**11. Is it nonpartisan?**
Yes, by design. It follows claims about the voting process (dates, places, PVCs, procedures), not people or parties, and it only replies to the person who asked; it cannot send messages to chosen groups of voters. Monitoring refuses partisan topics with a word list, which can miss names. No party, candidate or campaign may pay for it or run it ([growth-cost-pilot.md](growth-cost-pilot.md)).

**12. Is AI deciding what is true?**
No. "Official" comes from a signature check, not a model. A fact-check verdict is published only by a signed-in person with the approver role. The optional AI writes a first draft for a fact-checker, who must edit and approve it. One honest exception: when a new message matches a fact-check a person already published, Tabbat shows it without a fresh human check.
