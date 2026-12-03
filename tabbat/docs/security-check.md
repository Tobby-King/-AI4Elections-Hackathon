# Security check, 3 December 2026

**The public demo lock worked in our tests. Finish the checks in [public-demo-plan.md](public-demo-plan.md) before opening one. Tabbat is not ready for real elections.** We tested only our own copy on one computer. No outside expert has reviewed it.

## Public demo mode

Set `TABBAT_PUBLIC_DEMO=true`.

| Strangers can | Strangers cannot |
|---|---|
| Check messages on the website, SMS and USSD | Sign in, even with the right passcode |
| Look up a ticket | Sign, withdraw or publish anything |
| Read the registry, totals and simulated posts | Add simulated posts |
| Ask dashboard questions (answered by built-in rules) | See staff data, or use AI or server voices |

- **Local default:** off, so staff screens can be shown.
- **Container default:** on. Only `false`, `0`, `no`, `off` or an empty value turns it off, so a typing mistake leaves it on.
- **How paid services stop:** the app removes their keys and addresses from its own memory at start. Keys can stay in `.env`.
- **There is no reset button** in the web app. Reset is a command on the server.
- WhatsApp and Telegram replies still work if an operator has set them up. Leave them unset on a public demo.

## Faults found and fixed

"Before" results came from a copy of the app before the fixes. Each fix has a test in `tests/security.test.ts`, except where noted.

| Fault | Before | Now |
|---|---|---|
| Faked address dodged the sign-in limit | 40 of 40 wrong passcodes were tried | 10 tried, 30 refused |
| Cookie still worked after signing out | Staff page opened | Refused |
| Size limit skipped when size was not declared | A 5 MB message was accepted | Refused |
| Another website could post | Accepted | Refused |
| Private keys copied into the production build | `data/keys.json` was in the build folder | Not there. Checked by building, plus a settings test |
| A chosen passcode was shown on the sign-in page | Shown unless hidden | Never shown |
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

- **Roles:** every staff route refuses strangers and the wrong role. A test fails if a new route is not on a list.
- **Cookies:** forged, edited and expired cookies are refused.
- **File paths:** picture routes refuse names outside their folder.
- **HTML:** no page inserts message text as HTML.
- **WhatsApp signatures:** wrong, missing and changed signatures are refused.
- **Pages:** 10 pages opened in a browser, in normal and demo mode, with no content-policy error.
- **Server requests (SSRF):** live search is off, so no saved link is fetched. See below before turning it on.

## Library check (`npm audit`)

| Library | Level | Can it be reached? | Fix |
|---|---|---|---|
| `postcss` 8.4.31, inside Next.js | High | No. Runs only at build time on our own CSS | Use 8.5.34 |
| `next` | Moderate | No. Listed only because of `postcss` | Same |
| `zod` 3.25.76 | High | No. No file of ours uses it | Remove it |

With both changes, a clean install in a copy reported 0 problems and the app built and ran. `--force` was not used. **The repository still has the old versions until these changes are added.** The container moves from Node 22.15.0 to 22.23.5, which has later security fixes.

## Secrets search

We searched 258 files and 393 saved versions across 69 commits for 15 kinds of secret. One match: `tests/channels.test.ts`, rule `secret-assign`. It is X's published example. No `.env`, key or password file was ever committed.

Not searched: `.env` files, ignored folders (`data/`, `node_modules`, builds) and the three sealed test sets. Pattern search can miss secrets.

## Still unsafe for real use

1. **One shared passcode.** No personal accounts or two-step sign-in, so the log cannot prove who acted.
2. **Keys are on the server in plain files.** Anyone who gets in can sign as an issuer.
3. **One person can publish.** No second approval.
4. **Redaction misses things.** Foreign numbers, names and addresses still get through. The Nigerian number forms and the `t.me/` and `x.com/` links we first found are now removed.
5. **Monitoring keeps pictures.** Post text and titles are redacted, but saved pictures are not deleted with their posts.
6. **SMS and USSD callbacks are open.** Anyone can send a fake one. A gateway also looks like one caller, so a busy gateway would hit the limit.
7. **Anyone can fill the queue.** At 2,000 items the least risky are dropped. A determined flood could push out real tickets.
8. **Sign-in can be blocked on purpose.** 200 wrong tries in 15 minutes stops everyone's sign-in.
9. **One program, one file.** Limits and sessions are lost on restart and do not work across several servers. Files and backups are not encrypted by the app.
10. **Live search is not safe to turn on.** A picture link could redirect, or change address, to reach a private server.
11. **Inline script is still allowed** by the content policy.
12. **Wrong "official" answers** have their own section in [safety-and-limitations.md](safety-and-limitations.md).

## Not checked

Docker and Caddy (not installed here), HTTPS, real WhatsApp, Telegram, X and SMS services, cloud settings, server logs, and load beyond one computer.

## Settings

| Setting | Default | Use |
|---|---|---|
| `TABBAT_PUBLIC_DEMO` | off; on in the container | Public demo mode |
| `TABBAT_REQUIRE_STRONG_PASSCODE` | off; on in the container | Refuses the demo passcode and any under 12 characters |
| `TABBAT_TRUSTED_PROXY_HOPS` | 0; 1 in Compose | Number of our own proxies in front. At 0 everyone shares one limit |
| `TABBAT_PUBLIC_URL` | empty | Needed only if a proxy changes the Host header |
| `TABBAT_SESSION_SECRET` | made at first start | Used if 32 or more characters |

## Run it again

```bash
node --import tsx --test tests/security.test.ts   # 36 tests, no network
npm audit
```
