# Screenshots

Taken on 9 December 2026 from commit `990efd4`, on a freshly seeded local copy, except the staff safety pictures (12 December 2026, see their section).

> **Invented demo data, not an INEC service.** Every notice, key, issuer, date and staff account in these pictures is made up, including the election date (20 February 2027). INEC has not endorsed Tabbat. Real public fact-checks (CDD West Africa, DUBAWA) are switched off until an outlet gives written permission, so none appears here.

How they were made:

- **Web:** production build (`npm run build`, `next start`) with a scratch data folder, captured with headless Chrome at 1440 × 900 (desktop) and 390 × 844 (mobile). Messages are the sample buttons on `/check` and the texts in [demo-video-script.md](../demo-video-script.md). Staff pages were signed in with the sample accounts from `npm run staff -- demo`. No password appears in any picture.
- **iPhone:** Xcode iPhone 17 Pro simulator, Debug build, opened with launch arguments (`-server`, `-intro NO`, `-tab`, `-check`). The "Wrong registry" pictures come from a build pinned to a random public key that is not the server's. The pin was removed afterwards and was never committed.
- **Android:** emulator (Android 16, API 36, Google APIs image), `./gradlew assembleDebug`, opened with intent extras (`server`, `intro`, `tab`, `check`). The "Wrong registry" picture comes from a debug build pinned to a random public key that is not the server's (`-Ptabbat.operatorKey=…`, so `pinning.properties` was not changed). The key was never committed.

**About the "Wrong registry" pictures.** Release builds in this repository are pinned to the hosted demo's key and refuse any other registry. Debug builds are unpinned for local testing, so they trust whatever key the server sends. The pictures show a debug build given a different key for the test, which is what a release build does when pointed at a server other than the hosted demo. Another operator re-pins with [`scripts/pin-operator-key.mts`](../../scripts/pin-operator-key.mts).

Ticket codes (`TQ-…`) are random and will differ on your copy.

**Failure / limit** means the picture shows Tabbat saying no, not knowing, catching tampering, or missing something it should have found.

## Web

| Image | What it shows | Failure / limit |
|---|---|---|
| [web-home.png](web-home.png) | Home page, with the demo banner "Made-up data, dates too. Not INEC." and the signed-list status | |
| [web-home-mobile.png](web-home-mobile.png) | Home page at phone width (390 px) | |
| [web-check-altered-diff.png](web-check-altered-diff.png) | A forwarded "INEC notice" with the date changed from 20 to 27 and a line added. Answer: **Altered**, with the two changed words shown against the signed original (`TB-K4Z3`) | Yes: altered message caught |
| [web-check-altered-mobile.png](web-check-altered-mobile.png) | The same altered notice at phone width, showing the word-level changes | Yes: altered message caught |
| [web-check-genuine-official.png](web-check-genuine-official.png) | The genuine notice, forwarded with a flag emoji and the date written as 20/02/2027. Answer: **Official**, signed by INEC Headquarters (demo key) | |
| [web-check-outdated-replaced.png](web-check-outdated-replaced.png) | A real-but-old Lagos PVC notice. Answer: **Outdated**: signed on 1 October 2026 but replaced by the newer notice `TB-JB72` | Yes: genuine but no longer current |
| [web-check-no-match-ticket.png](web-check-no-match-ticket.png) | A new unsigned rumour (polling units in Surulere "moved"). Tabbat gives no verdict: **In review**, sent to people with ticket `TQ-MW75` | Yes: abstains, hands to a person |
| [web-check-no-match-ticket-mobile.png](web-check-no-match-ticket-mobile.png) | The same "In review" answer at phone width | Yes: abstains |
| [web-check-pidgin-factcheck.png](web-check-pidgin-factcheck.png) | A Pidgin rumour ("INEC don shift presidential election") matched to an invented fact-check, answered in Pidgin and marked "Draft translation, nobody don review am yet" | Limit at the time: the Pidgin wording was reviewed by a native speaker on 10 December, after this picture |
| [web-check-hausa-rumour.png](web-check-hausa-rumour.png) | The same "election postponed" rumour in Hausa. It is **not** matched to the fact-check that caught the Pidgin version; it goes to people as "Ana dubawa" (in review), answered in Hausa | Yes: cross-language match missed; Hausa is an unreviewed AI draft. Taken 9 December. Since the matcher changes of 11 December the live demo matches it to the same fact-check (checked 12 December) |
| [web-check-language-picker-ai-draft.png](web-check-language-picker-ai-draft.png) | Tabbat is unsure of the language of a short message and asks. Every language except English is labelled "AI draft, not yet reviewed" | Limit: translations not yet reviewed |
| [web-registry-chain-check.png](web-registry-chain-check.png) | Public registry checked in the browser: all 15 entries match, "Chain intact" | |
| [web-registry-tampering-detected.png](web-registry-tampering-detected.png) | "Simulate tampering" on: the date in entry #9 is changed in the browser's copy, and the check reports **Chain broken** (hash, signature and fingerprint all fail) | Yes: tampering detected |
| [web-transparency.png](web-transparency.png) | Transparency page. It shows the weak spots openly: only 30 of 192 known claims found in the clean sealed test (15.6% recall, all 30 answers right) and 0 of 300 organisers' claims answered. Retaken at `338c828` after the headline moved to the clean test. Out of date: since 12 December the page leads with the fourth sealed test (6 of 190 known claims found, 6 of 6 answers right) | Yes: low matching recall published |
| [web-phone-ussd-menu-hausa.png](web-phone-ussd-menu-hausa.png) | Basic-phone simulator: USSD `*347*82#` menu in Hausa | |
| [web-phone-ussd-verified-hausa.png](web-phone-ussd-verified-hausa.png) | USSD: option 1, code `TBSW6S`. Reply in Hausa: genuine signed message from INEC Kano (demo key), with the start of the signed words | |
| [web-phone-sms-ticket-status.png](web-phone-sms-ticket-status.png) | SMS `STATUS TQ-MW75`: "still with fact-checkers. Rely on official INEC channels until then." | Yes: no answer yet |
| [web-phone-sms-unknown-code.png](web-phone-sms-unknown-code.png) | SMS with a code that does not exist (`TB-ZZZZ`). Reply in Hausa: no signed message has this code | Yes: unknown code refused |
| [web-review-queue.png](web-review-queue.png) | Fact-checker review queue, signed in as the sample account "Tunde (fact-checker and approver, demo)". Shows a "possible match, below public threshold" that Tabbat did not show to the voter, and a paraphrase of a CDD claim ("No PVC? … VIN") that was not matched (CDD fact-checks are now switched off) | Yes: missed matches wait for a person |
| [web-staff-accounts.png](web-staff-accounts.png) | Staff accounts page, signed in as the sample admin. All accounts are invented sample accounts | |
| [web-staff-audit-log.png](web-staff-audit-log.png) | Audit log: who added which account, and when | |
| [web-staff-closed-public-demo.png](web-staff-closed-public-demo.png) | With `TABBAT_PUBLIC_DEMO=true`, staff pages are closed: "Staff tools are off" | Yes: staff tools refused in public demo |

## Staff safety: two-person rule and two-step sign-in

Taken on 12 December 2026 from branch `sprint-visible-security` (on top of `cb42835`), with [`scripts/screenshots-security.mts`](../../scripts/screenshots-security.mts): production build (`next start`), fresh scratch data folder, **`TABBAT_TWO_PERSON_RULE=true` and `TABBAT_REQUIRE_2FA=true`**, sample accounts from `npm run staff -- demo`, headless Chrome at 1440 × 900. Neither rule can be tried on the hosted demo, because it has no staff sign-in. The authenticator codes were made by the script from throwaway secrets. **Secret keys and recovery codes are blurred** in every picture; they belonged to invented sample accounts on a copy that was deleted afterwards. No password appears.

| Image | What it shows | Failure / limit |
|---|---|---|
| [web-account-2fa-required.png](web-account-2fa-required.png) | `/account` for "Tunde (fact-checker and approver, demo)" before setup: two-step sign-in is required for his roles, and approver tools stay closed until he turns it on | Yes: approver tools refused until set up |
| [web-account-2fa-setup.png](web-account-2fa-setup.png) | Setup: the key and `otpauth://` link for an authenticator app (blurred), and the first 6-digit code typed in | |
| [web-account-2fa-on.png](web-account-2fa-on.png) | Two-step sign-in on. Ten recovery codes shown once (blurred). It cannot be turned off while required | |
| [web-signin-code-prompt.png](web-signin-code-prompt.png) | Signing in again on `/review`: after the right password, the page asks for the code from the authenticator app | |
| [web-signin-wrong-code.png](web-signin-wrong-code.png) | A wrong code (`000000`): "wrong or already used code". Five wrong codes stop the account for 15 minutes | Yes: wrong code refused |
| [web-review-proposal-waiting.png](web-review-proposal-waiting.png) | Tunde fills in a verdict on an invented Ogun rumour and presses **Propose for approval**. It is not published: "Waiting for a different approver" | |
| [web-review-own-approval-refused.png](web-review-own-approval-refused.png) | Tunde presses it again with the same words, which would approve his own proposal. The server refuses (403): "two-person rule: you proposed this verdict, so a different person must approve it" | Yes: own approval refused |
| [web-review-second-person-approves.png](web-review-second-person-approves.png) | A verdict on the invented Surulere rumour proposed by "Amina (fact-checker, demo)", seen by Tunde with **Approve proposal** | |
| [web-review-audit-proposer-approver.png](web-review-audit-proposer-approver.png) | Review page audit log after he approves: "Tunde … published a fact-check (proposed by Amina …)", above both proposals | |
| [web-issuer-waiting-second-person.png](web-issuer-waiting-second-person.png) | `/issuer` for INEC HQ's first demo signer: his invented notice waits under "Waiting for a second person", with no Approve button for him | Yes: one signer cannot sign alone |
| [web-issuer-second-signer-approved.png](web-issuer-second-signer-approved.png) | INEC HQ's second demo signer approved it: "Approved and done", and the notice is now signed and current | |
| [web-staff-audit-two-person.png](web-staff-audit-two-person.png) | Staff Accounts audit log, as the sample admin: the second signer "signed a notice (proposed by …demo signer)", and each account turning on two-step sign-in | |
| [web-transparency-staff-safety.png](web-transparency-staff-safety.png) | The public, read-only "How staff safety works" panel on `/transparency`, taken from a copy in public demo mode: what each rule does, which are on for that server ("Staff sign-in: closed (public demo)"), and four of the pictures above | Limit: judges see pictures, not the feature |

## iPhone (simulator)

| Image | What it shows | Failure / limit |
|---|---|---|
| [ios-home.png](ios-home.png) | Home screen: "Signed list checked · 5 notices" | |
| [ios-check-verified.png](ios-check-verified.png) | The signed election notice. **Official**, "Signature and wording checked on this phone" | |
| [ios-check-altered.png](ios-check-altered.png) | The altered notice. **Altered**, with 20 struck out and 27 and the added line marked | Yes: altered message caught |
| [ios-check-no-match-ticket.png](ios-check-no-match-ticket.png) | The new Surulere rumour. **In review**, ticket saved on the phone | Yes: abstains |
| [ios-registry.png](ios-registry.png) | Registry screen: the phone itself checked all 15 entries and signatures. "Chain intact" | |
| [ios-registry-wrong-key.png](ios-registry-wrong-key.png) | A test build pinned to a different registry key, pointed at this server. **Wrong registry**: "Do not trust its answers" | Yes: a pinned build refuses a wrong server. Release builds are pinned; debug builds are not |
| [ios-check-wrong-key-not-confirmed.png](ios-check-wrong-key-not-confirmed.png) | Same pinned build, checking the genuine notice. **Not confirmed** instead of Official, because the list is not from the expected registry | Yes: refuses to say Official |

## Android (emulator)

| Image | What it shows | Failure / limit |
|---|---|---|
| [android-home.png](android-home.png) | Home screen: "Signed list checked · 5 notices" | |
| [android-check-verified.png](android-check-verified.png) | The signed election notice. **Official**, checked on the phone | |
| [android-check-altered.png](android-check-altered.png) | The altered notice. **Altered**, with the changed words marked | Yes: altered message caught |
| [android-check-no-match-ticket.png](android-check-no-match-ticket.png) | The new Surulere rumour. **In review**, ticket `TQ-MW75` | Yes: abstains |
| [android-registry.png](android-registry.png) | Registry screen: "Chain intact", 15 entries checked on the phone | |
| [android-registry-tampering.png](android-registry-tampering.png) | "Simulate tampering" on: **Chain broken** at entry #9 | Yes: tampering detected |
| [android-registry-wrong-key.png](android-registry-wrong-key.png) | A test build pinned to a different registry key, pointed at this server. **Wrong registry**: "Do not trust its answers". Taken at `81b9b6f` | Yes: a pinned build refuses a wrong server. Release builds are pinned; debug builds are not |

## Not captured

- The website's `/review` page in public-demo mode sends you to the same "Staff tools are off" page, so it has no separate picture.
