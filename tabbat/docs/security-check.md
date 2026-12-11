# Security check, 3 December 2026 (updated 9 December 2026)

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

1. **No two-step sign-in.** A stolen password is enough. Admins set other people's passwords, and people cannot change their own yet.
2. **Keys are still on the server.** They are encrypted at rest, but the encryption key is in the server's settings. Anyone who gets into the running server can sign as an issuer. There is no command to change the encryption key. After a move from JSON, the old plain `keys.json` stays in the backup folder until someone deletes it.
3. **One approver can publish.** No second approval.
4. **Redaction misses things.** Foreign numbers, names and addresses still get through. The Nigerian number forms and the `t.me/` and `x.com/` links we first found are now removed.
5. **Monitoring keeps pictures.** Post text and titles are redacted, but saved pictures are not deleted with their posts.
6. **SMS and USSD need a signing proxy.** Real gateways do not add our signature headers by themselves. Not tried with a real gateway. A gateway also looks like one caller, so a busy gateway would hit the limit. Used nonces are kept in memory only.
7. **Anyone can fill the queue.** At 2,000 items the least risky are dropped. A determined flood could push out real tickets.
8. **Sign-in can be blocked on purpose.** 200 wrong tries in 15 minutes stops everyone's sign-in.
9. **One program, one data folder.** Limits and sessions are lost on restart and do not work across several servers. Only the private keys and password hashes are encrypted by the app; the public state and backups are not. Accounts added with `npm run staff` while the server runs are not seen until it restarts, and could be overwritten by the server's next key save.
10. **Live search is not safe to turn on.** A picture link could redirect, or change address, to reach a private server.
11. **Inline script is still allowed** by the content policy.
12. **Wrong "official" answers** have their own section in [safety-and-limitations.md](safety-and-limitations.md).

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

## Run it again

```bash
node --import tsx --test tests/security.test.ts tests/accounts.test.ts tests/key-encryption.test.ts   # 58 tests, no network
npm audit
```
