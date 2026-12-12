# Security check, 3 December 2026 (updated 11 December 2026)

**The public demo lock worked in our tests. Finish the checks in [public-demo-plan.md](public-demo-plan.md) before opening one. Tabbat is not ready for real elections.** We tested only our own copy on one computer. No outside expert has reviewed it.

## Public demo mode

Set `TABBAT_PUBLIC_DEMO=true`.

| Strangers can | Strangers cannot |
|---|---|
| Check messages on the website, SMS and USSD | Sign in, even with the right password |
| Look up a ticket | Sign, withdraw or publish anything |
| Read the registry, totals and simulated posts | Add simulated posts |
| Ask dashboard questions (answered by built-in rules) | See staff data, or use paid AI. Tabbat's own model and server voices are off too, unless `TABBAT_DEMO_OWN_AI=true` (the hosted demo sets it) |

- **Local default:** off, so staff screens can be shown.
- **Container default:** on. Only `false`, `0`, `no`, `off` or an empty value turns it off, so a typing mistake leaves it on.
- **How paid services stop:** the app removes their keys and addresses from its own memory at start. Keys can stay in `.env`.
- **There is no reset button** in the web app. Reset is a command on the server.
- WhatsApp and Telegram are off in public demo mode: their webhooks answer 403, so nothing comes in and no reply goes out.

## Faults found and fixed

"Before" results came from a copy of the app before the fixes. Each fix has a test in `tests/security.test.ts`, except where noted.

| Fault | Before | Now |
|---|---|---|
| Faked address dodged the sign-in limit | 40 of 40 wrong passcodes were tried | 10 tried, 30 refused |
| One passcode shared by all staff, with a default in the code | `tabbat-demo` opened every account | One account per person, scrypt-hashed password, no default. Tests in `tests/accounts.test.ts` |
| Any fact-checker could publish | Publish worked for every fact-checker | Only the approver role can publish; the log names the person |
| SMS and USSD callbacks were open | Anyone could send one | Signed with HMAC-SHA256, 5-minute window, nonce used once |
| Telegram open on a local copy without a secret | Answered | Closed unless the local-test flag is set |
| Private keys in a plain file | Readable in `keys.json` | AES-256-GCM in `keys.db` with `TABBAT_KEY_ENCRYPTION_KEY`; production will not start without it. Tests in `tests/key-encryption.test.ts` |
| Cookie still worked after signing out | Staff page opened | Refused |
| Size limit skipped when size was not declared | A 5 MB message was accepted | Refused |
| Another website could post | Accepted | Refused |
| Private keys copied into the production build | `data/keys.json` was in the build folder | Not there. Checked by building, plus a settings test |
| A chosen passcode was shown on the sign-in page | Shown unless hidden | There is no passcode to show |
| Telegram accepted anyone in production | Answered | Closed until a secret is set |
| Made-up picture names filled the disk | 10 requests made 20 files | 0 files |
| Ticket lookup showed someone's message | Text returned | Text left out |
| Bad input showed program errors | "Cannot read properties of null" | Plain message |
| Saved state readable by other users | Open to all users | Server's user only |
| Queue, posts and log | Queue and posts grew without limit; strangers could push out staff log entries | Capped; staff entries protected |
| Old messages deleted only when someone looked | Could stay longer | Hourly and on every save |
| Old WhatsApp messages could be replayed | Accepted | Refused after 24 hours |
| A WhatsApp error could log a phone number | Reply text logged | Only the status number |

Also added: a content security policy, checks on published fields, and limits on live connections.

## Checked and found sound

- **Roles:** every staff route refuses strangers (401) and every test account without the role (403). A test fails if a new route is not on a list.
- **Accounts:** wrong passwords, unknown usernames and accounts that are off all get the same 401. A new password or turning an account off ends its sessions. The last admin cannot be removed. Password hashes never reach the public state or any reply.
- **Cookies:** forged, edited and expired cookies are refused.
- **File paths:** picture routes refuse names outside their folder.
- **HTML:** no page inserts message text as HTML.
- **WhatsApp signatures:** wrong, missing and changed signatures are refused.
- **Pages:** 10 pages opened in a browser, in normal and demo mode, with no content-policy error.
- **Server requests (SSRF):** live search is off, so no saved link is fetched. See below before turning it on.

## Library check (`npm audit`)

| Library | Level | Can it be reached? | Fix (done) |
|---|---|---|---|
| `postcss` 8.4.31, inside Next.js | High | No. Runs only at build time on our own CSS | An `overrides` entry in `package.json` gives Next.js 8.5.34, the same major version |
| `next` | Moderate | No. Listed only because of `postcss` | Same |
| `zod` 3.25.76 | High | No. No file of ours uses it | Moved to 4.6.7. Only the Anthropic library uses it, and it accepts zod 3 or 4 |

`npm audit` now reports 0 problems (9 December 2026). `npm audit fix` alone changed nothing, and `--force` was not used: it would have moved to Next.js 16. Tests, type check and build pass with the new versions. The container moves from Node 22.15.0 to 22.23.5, which has later security fixes.

## Secrets search

We searched 258 files and 393 saved versions across 69 commits for 15 kinds of secret. One match: `tests/channels.test.ts`, rule `secret-assign`. It is X's published example. No `.env`, key or password file was ever committed.

Not searched: `.env` files, ignored folders (`data/`, `node_modules`, builds) and the three sealed test sets. Pattern search can miss secrets.

## Still unsafe for real use

1. **Two-step sign-in is optional unless switched on.** It exists (TOTP with recovery codes), but only `TABBAT_REQUIRE_2FA=true` makes approvers, issuers and admins use it; without that flag a stolen password is enough for anyone who has not turned it on. The TOTP secret is stored with the password hash, so whoever reads `keys.db` and its encryption key gets both. There are no hardware keys (WebAuthn). Admins set other people's passwords, and people cannot change their own yet. An admin resetting a lost phone is trusted to check who is asking.
2. **Keys are still on the server.** They are encrypted at rest, but the encryption key is in the server's settings. Anyone who gets into the running server can sign as an issuer. There is no command to change the encryption key. After a move from JSON, the old plain `keys.json` stays in the backup folder until someone deletes it.
3. **The two-person rule is only on in production by default.** On a local copy, unless `TABBAT_TWO_PERSON_RULE=true`, one approver can still publish and one issuer account can still sign. With the rule on, two accounts held by the same person defeat it, and an admin can create such accounts. Dismissing a queue item and monitoring replies that are only copied by hand still need one person.
4. **Redaction misses things.** Foreign numbers and addresses still get through. Names are caught only from a list of about 300 common Nigerian names, after a listed name, or after a title; other names, lower-case names and nicknames get through, and a few streets named after people are removed by mistake. See [name-redaction.md](name-redaction.md). The Nigerian number forms and the `t.me/` and `x.com/` links we first found are now removed.
5. **Monitoring keeps pictures.** Post text and titles are redacted, but saved pictures are not deleted with their posts.
6. **SMS and USSD need a signing proxy.** Real gateways do not add our signature headers by themselves. Not tried with a real gateway. A gateway also looks like one caller, so a busy gateway would hit the limit. Used nonces are kept in memory only.
7. **Anyone can fill the queue.** At 2,000 items the least risky are dropped. A determined flood could push out real tickets.
8. **Sign-in can be blocked on purpose.** 200 wrong tries in 15 minutes stops everyone's sign-in.
9. **One program, one data folder.** Limits and sessions are lost on restart and do not work across several servers. Only the private keys and password hashes are encrypted by the app; the public state and backups are not. Accounts added with `npm run staff` while the server runs are not seen until it restarts, and could be overwritten by the server's next key save.
10. **Live search is not safe to turn on.** A picture link could redirect, or change address, to reach a private server.
11. **Inline script is still allowed** by the content policy.
12. **Wrong "official" answers** have their own section in [safety-and-limitations.md](safety-and-limitations.md).

## Added on 11 December 2026

| Gap | Before | Now | Tests |
|---|---|---|---|
| One approver could publish alone | One person's click published a verdict, signed a notice or approved an AI draft | With `TABBAT_TWO_PERSON_RULE` on, one person proposes and a different person approves; the proposer's own approval is refused with 403 in the server code (not only on the page); the log records `actor` and `proposer` and the audit pages show both names | `tests/two-person.test.ts` (8) |
| No two-step sign-in | Password only | TOTP (RFC 6238) on node:crypto, no outside service; recovery codes hashed; used codes refused; 5 wrong codes per account per 15 minutes; required for approvers, issuers and admins with `TABBAT_REQUIRE_2FA=true` | `tests/two-step.test.ts` (7), including the RFC 6238 test vectors |
| Names stored in queue text | Kept as sent | Common Nigerian names replaced with `[name]` before storage; another name makes another ticket | `tests/names.test.ts` (5) |

**What judges see.** The public demo (`TABBAT_PUBLIC_DEMO=true`) has no staff sign-in, so neither rule can lock anyone out of it, and nobody can try them there. Its `/transparency` page has a read-only **How staff safety works** panel: it explains both rules, shows which are on for that server (the hosted demo runs with `NODE_ENV=production`, so the two-person rule is on; two-step sign-in is not required there because nobody can sign in), and shows four of the pictures below. It opens no staff tool.

**Seen working, 12 December 2026.** A production build (`next start`) with a fresh data folder, `TABBAT_TWO_PERSON_RULE=true`, `TABBAT_REQUIRE_2FA=true` and the sample accounts from `npm run staff -- demo`, driven in Chrome by [`scripts/screenshots-security.mts`](../scripts/screenshots-security.mts). The authenticator codes were made by the script from throwaway secrets, as a phone would. Secrets and recovery codes are blurred in every picture; the accounts are invented and the copy was deleted afterwards.

| Picture | What it shows |
|---|---|
| [web-account-2fa-required.png](screenshots/web-account-2fa-required.png) | `tunde` (approver) signed in without two-step sign-in: `/account` says approver tools stay closed until he turns it on |
| [web-account-2fa-setup.png](screenshots/web-account-2fa-setup.png) | Setup: the key for the authenticator app (blurred) and the first 6-digit code |
| [web-account-2fa-on.png](screenshots/web-account-2fa-on.png) | Two-step sign-in on; 10 recovery codes shown once (blurred); it cannot be turned off while required |
| [web-signin-code-prompt.png](screenshots/web-signin-code-prompt.png) | Next sign-in: after the right password, the page asks for the code |
| [web-signin-wrong-code.png](screenshots/web-signin-wrong-code.png) | A wrong code is refused: "wrong or already used code" |
| [web-review-proposal-waiting.png](screenshots/web-review-proposal-waiting.png) | `tunde` proposes a verdict: not published, "Waiting for a different approver" |
| [web-review-own-approval-refused.png](screenshots/web-review-own-approval-refused.png) | He submits the same verdict again: the server answers 403, "two-person rule: you proposed this verdict, so a different person must approve it". The script also sent `{ confirm: true }` straight to the API and got the same 403 |
| [web-review-second-person-approves.png](screenshots/web-review-second-person-approves.png) | A verdict proposed by `amina` (fact-checker), seen by `tunde` with **Approve proposal** |
| [web-review-audit-proposer-approver.png](screenshots/web-review-audit-proposer-approver.png) | Review audit log: "Tunde published a fact-check (proposed by Amina)" |
| [web-issuer-waiting-second-person.png](screenshots/web-issuer-waiting-second-person.png) | Registry: INEC HQ's first signer proposed a notice; no Approve button for him. His direct API approval got 403 |
| [web-issuer-second-signer-approved.png](screenshots/web-issuer-second-signer-approved.png) | The second signer approved it: the notice is signed (`TB-…`, #15) |
| [web-staff-audit-two-person.png](screenshots/web-staff-audit-two-person.png) | Admin audit log: "second demo signer signed a notice (proposed by … demo signer)", and each account turning on two-step sign-in |
| [web-transparency-staff-safety.png](screenshots/web-transparency-staff-safety.png) | The public panel on `/transparency`, from a copy in public demo mode |

Found and fixed while doing this (`tests/visible-security.test.ts`): the `/account` setup card overflowed its tile with the long setup link; it showed a code box with no button when two-step sign-in was required; `/account` was not in the list of staff pages the public-demo test checks (it was already closed, now it is tested); and eleven audit actions (`x.post`, three `x.live.*`, `issuer.register`, `retention.purge`, three `monitor.watchlist.*`, `monitor.rumour.view`, `seed`) showed as raw codes, and the review page showed raw codes for all of them. A test now fails if any audit action the code writes has no label.

To see them yourself, run a local copy:

```bash
TABBAT_TWO_PERSON_RULE=true TABBAT_REQUIRE_2FA=true npm run dev
npm run staff -- demo        # prints sample accounts: amina proposes, tunde approves; the first issuer has two signers
```

Then: sign in as `amina` on `/review` and press **Propose for approval**; sign in as `tunde` and press **Approve proposal**. On `/issuer`, sign a notice as the first issuer's account and approve it as its `-2` account. With `TABBAT_REQUIRE_2FA=true`, `tunde` must first open `/account` and add the key to an authenticator app.

## Moving the encryption key off the server

Today `TABBAT_KEY_ENCRYPTION_KEY` sits in the server's own settings, next to `keys.db`. Anyone who gets into the running server can read both. Not built yet; the path, in order of effort:

1. **Secret store, key fetched at start.** Keep the key in a managed secret store (AWS Secrets Manager, GCP Secret Manager, HashiCorp Vault, or Railway's sealed variables as a minimum) and give only the app's service identity read access. The app reads it once at start, as now. This stops the key from sitting in files, images and backups, but a person inside the running process can still read it from memory.
2. **Envelope encryption with a KMS.** Make a random data key for `keys.db`, encrypt that data key with a KMS key (AWS KMS, GCP Cloud KMS, Azure Key Vault) and store only the encrypted data key beside `keys.db`. At start the app asks the KMS to decrypt it. The KMS key never leaves the KMS, every decrypt is logged by the provider, and access can be withdrawn at once. `key-encryption.ts` already seals one box with one key; the change is to unwrap that key through the KMS instead of reading it from the environment. A command to re-wrap under a new KMS key would also give the missing way to change the key.
3. **Signing inside the KMS or an HSM.** Ed25519 signing keys held in the KMS or a hardware module (for example AWS KMS or a YubiHSM, where they support Ed25519), so the issuer private keys never exist in the app's memory. This is the real fix for a stolen key and needs the most work: `registry.ts` would call the KMS to sign.

Any of these also needs the two-person rule on and two-step sign-in required, so that a stolen password alone cannot make the app sign.

## Not checked

Docker and Caddy (not installed here), HTTPS, real WhatsApp, Telegram, X and SMS services, cloud settings, server logs, and load beyond one computer.

## Staff accounts

- Each person has their own username and password. There is no shared passcode and no default password.
- Make the first admin on the server: `npm run staff -- add --username <name> --name "<full name>" --roles admin`. The password is asked for and not shown.
- In Docker, where that script is not in the image: open `/staff` and type the one-time setup code from the app's log. It works once, and only while there are no accounts.
- Admins add everyone else on the Staff Accounts page and read the audit log there.
- For a local demo, `npm run staff -- demo` makes sample accounts with random passwords. It refuses in production and in public demo mode.

## Settings

| Setting | Default | Use |
|---|---|---|
| `TABBAT_PUBLIC_DEMO` | off; on in the container | Public demo mode |
| `TABBAT_KEY_ENCRYPTION_KEY` | empty; required in production and in Compose | 32 bytes in base64. Encrypts `keys.db`. Make one with `openssl rand -base64 32` |
| `TABBAT_CALLBACK_SECRET` | empty (SMS and USSD closed) | 16 or more characters. Signs SMS and USSD callbacks |
| `TABBAT_ALLOW_UNSIGNED_CALLBACKS` | off | Local tests only: unsigned SMS and USSD, and Telegram without its secret. Ignored in production |
| `TELEGRAM_WEBHOOK_SECRET` | empty (Telegram closed) | Telegram's `secret_token` |
| `TABBAT_TRUSTED_PROXY_HOPS` | 0; 1 in Compose | Number of our own proxies in front. At 0 everyone shares one limit |
| `TABBAT_PUBLIC_URL` | empty | Needed only if a proxy changes the Host header |
| `TABBAT_SESSION_SECRET` | made at first start | Used if 32 or more characters |
| `TABBAT_TWO_PERSON_RULE` | off locally; on when `NODE_ENV=production` | `true`: verdicts, AI drafts, notices, withdrawals and key changes need a second person. `false` turns it off |
| `TABBAT_REQUIRE_2FA` | off | `true`: approvers, issuers and admins must turn on two-step sign-in at `/account` before their tools open |

## Run it again

```bash
node --import tsx --test tests/security.test.ts tests/accounts.test.ts tests/key-encryption.test.ts tests/two-person.test.ts tests/two-step.test.ts tests/names.test.ts   # 85 tests, no network
npm audit
```
