# The hosted demo on Railway

**Live demo:** https://tabbat-production.up.railway.app/check

> **Prototype with invented data.** Not an INEC service. The election date in the demo is made up.

The team pays for this hosting itself. The hackathon gives only Azure credits, and it does not repay other hosting.

## What runs

- One Railway service, built from this GitHub repository, branch `tabbat-submission`.
- `railway.json` at the repo root tells Railway to build `tabbat/Dockerfile.railway`. It redeploys only when something under `tabbat/` changes.
- `Dockerfile.railway` is the same as `tabbat/Dockerfile`, with three differences. It builds from the repo root, so its paths start with `tabbat/`. It has no build-secret mount and no `VOLUME` line, because Railway's builder refuses them.
- A Railway volume is mounted at `/app/data`. It holds `state.db` and the encrypted `keys.db`.

## Settings (Railway variables)

| Variable | Value | Why |
|---|---|---|
| `TABBAT_PUBLIC_DEMO` | `true` | Closes staff pages and staff APIs, AI, voices and outside channels |
| `TABBAT_KEY_ENCRYPTION_KEY` | random, 32 bytes | Encrypts `keys.db`. It is kept only in Railway. If it is lost, the keys in the volume cannot be opened, and the demo must start again from new data |
| `TABBAT_DATA_DIR` | `/app/data` | The volume |
| `TABBAT_TRUSTED_PROXY_HOPS` | `1` | Railway's edge proxy is the one proxy in front of the app, so rate limits apply per visitor |
| `TABBAT_RETENTION_DAYS` | `2` | Pasted messages are deleted after 2 days |
| `MONITOR_LIVE_SEARCH`, `X_LIVE_ENABLED` | `false` | No live outside feeds |
| `TABBAT_PUBLIC_FACTCHECKS` | unset | Real public fact-checks stay off. No outlet has given written permission yet. On the next deploy the app also removes any it loaded before |
| `RAILWAY_RUN_UID` | `0` | Railway volumes belong to root, so the app runs as root here. In `tabbat/Dockerfile` it runs as a normal user |
| `PORT` | `3000` | The port the app listens on |

`TABBAT_CALLBACK_SECRET` is not set, so `/api/sms` and `/api/ussd` answer 503. The in-app phone simulator at `/phone` still works.

## What we checked (9 December 2026)

- `/`, `/check`, `/transparency`, `/phone` and `/api/health` answer 200.
- `/issuer`, `/review`, `/monitor` and `/staff` send visitors to `/staff-closed`.
- `/api/staff/users` and `/api/queue` answer 403. `POST /api/sms` answers 503.
- The results page shows the clean sealed test (30 of 192 found, 0 wrong).

## Change or stop it

- A push to `tabbat-submission` that touches `tabbat/` redeploys. After the pull request is merged, switch the branch to `main` in the Railway service settings.
- To stop all charges, delete the `tabbat-demo` project in Railway. That also deletes the volume and its data.
