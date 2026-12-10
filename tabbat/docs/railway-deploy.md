# The hosted demo on Railway

**Live demo:** https://tabbat-production.up.railway.app/check

> **Prototype with invented data.** Not an INEC service. The election date in the demo is made up.

The team pays for this hosting itself. The hackathon gives only Azure credits, and it does not repay other hosting.

## What runs

Three Railway services in one project, `tabbat-demo`. They talk over Railway's private network, so only the app is public.

- **tabbat**: the app, built from this GitHub repository, branch `main`.
- `railway.json` at the repo root tells Railway to build `tabbat/Dockerfile.railway`. It redeploys only when something under `tabbat/` changes.
- `Dockerfile.railway` is the same as `tabbat/Dockerfile`, with three differences. It builds from the repo root, so its paths start with `tabbat/`. It has no build-secret mount and no `VOLUME` line, because Railway's builder refuses them.
- A Railway volume is mounted at `/app/data`. It holds `state.db` and the encrypted `keys.db`.
- **ollama**: Tabbat's own model, Qwen3 4B instruct, served by Ollama at `http://ollama.railway.internal:11434/v1`. A 5 GB volume at `/root/.ollama` keeps the downloaded model between restarts.
- **kokoro**: Tabbat's own voices, image `ghcr.io/remsky/kokoro-fastapi-cpu:v0.10.0`, at `http://kokoro.railway.internal:8880/v1`. Its `API_KEYS` must match the app's `TABBAT_TTS_API_KEY`.

### Model setup, once

Ollama counts the host's CPUs (48), not the container's (8), and starts too many threads. That made it about 800 times slower (0.04 tokens a second). The fix is a model variant pinned to 8 threads, created once over `railway ssh` into the ollama service:

```bash
ollama pull qwen3:4b-instruct
printf 'FROM qwen3:4b-instruct\nPARAMETER num_thread 8\n' > /tmp/Modelfile
ollama create tabbat-qwen3-4b -f /tmp/Modelfile
```

It now answers at about 33 tokens a second. The variant lives on the volume, so restarts keep it.

## Settings (Railway variables)

| Variable | Value | Why |
|---|---|---|
| `TABBAT_PUBLIC_DEMO` | `true` | Closes staff pages and staff APIs, paid AI and outside channels |
| `TABBAT_DEMO_OWN_AI` | `true` | Keeps Tabbat's own model and voices on in demo mode. Paid services (Claude, X, WhatsApp) stay off |
| `TABBAT_LLM_URL` | `http://ollama.railway.internal:11434/v1` | Tabbat's own model |
| `TABBAT_LLM_MODEL` | `tabbat-qwen3-4b` | The 8-thread variant above |
| `TABBAT_LLM_TIMEOUT_MS` | `120000` | Room for a cold start |
| `TABBAT_TTS_URL` | `http://kokoro.railway.internal:8880/v1` | Tabbat's own voices |
| `TABBAT_TTS_API_KEY` | random | Shared with the kokoro service. Kept only in Railway |
| `TABBAT_KEY_ENCRYPTION_KEY` | random, 32 bytes | Encrypts `keys.db`. It is kept only in Railway. If it is lost, the keys in the volume cannot be opened, and the demo must start again from new data |
| `TABBAT_DATA_DIR` | `/app/data` | The volume |
| `TABBAT_TRUSTED_PROXY_HOPS` | `1` | Railway's edge proxy is the one proxy in front of the app, so rate limits apply per visitor |
| `TABBAT_RETENTION_DAYS` | `2` | Pasted messages are deleted after 2 days |
| `MONITOR_LIVE_SEARCH`, `X_LIVE_ENABLED` | `false` | No live outside feeds |
| `TABBAT_PUBLIC_FACTCHECKS` | unset | Real public fact-checks stay off. No outlet has given written permission yet. On the next deploy the app also removes any it loaded before |
| `RAILWAY_RUN_UID` | `0` | Railway volumes belong to root, so the app runs as root here. In `tabbat/Dockerfile` it runs as a normal user |
| `PORT` | `3000` | The port the app listens on |

On the **ollama** service: `OLLAMA_HOST=[::]:11434` (Railway's private network is IPv6), `OLLAMA_KEEP_ALIVE=24h`, `OLLAMA_NUM_PARALLEL=1`. On the **kokoro** service: `PORT=8880`, `HOST=::`, `API_KEYS`.

`TABBAT_CALLBACK_SECRET` is not set, so `/api/sms` and `/api/ussd` answer 503. The in-app phone simulator at `/phone` still works.

## What we checked (9 December 2026)

- `/`, `/check`, `/transparency`, `/phone` and `/api/health` answer 200.
- `/issuer`, `/review`, `/monitor` and `/staff` send visitors to `/staff-closed`.
- `/api/staff/users` and `/api/queue` answer 403. `POST /api/sms` answers 503.
- The results page shows the clean sealed test (30 of 192 found, 0 wrong).

## What we checked (10 December 2026)

- `/api/health` answers `{"ok":true,"model":"connected","voices":"28 available"}`.
- Ask Tabbat answers with its built-in rules. Qwen3 4B scored below them (evaluation report, section 6), so the model is not used for planning.
- The Check page reads answers aloud with Tabbat's own voices.
- All three services are running.

## Cost

About $9 a month for all three services (Railway's estimate on 10 December 2026: $2.89 used so far this month). Railway emails at $40 and stops the project at a hard limit of $60.

## Change or stop it

- A merge to `main` that touches `tabbat/` redeploys the app.
- To turn the model and voices off without a deploy, set `TABBAT_DEMO_OWN_AI=false`. The app falls back to its built-in planner and the visitor's device voices.
- To stop all charges, delete the `tabbat-demo` project in Railway. That also deletes the volume and its data.
