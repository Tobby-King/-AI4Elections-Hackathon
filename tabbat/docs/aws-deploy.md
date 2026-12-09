# Deploying Tabbat on AWS EC2

> **Docker was not tested.** Read [public-demo-plan.md](public-demo-plan.md) first. The team must approve the cost and deployment. The election date in the demo is made up. Package fixes in [security-check.md](security-check.md) are not applied yet.

One machine runs everything: the web app, Tabbat's own model (Qwen3 via llama.cpp), the read-aloud voices (Kokoro), and Caddy for HTTPS. Only ports 80 and 443 are public; the model and voice servers sit on Docker's internal network and need a shared key.

## 1. Pick an instance

| Instance | Memory | What fits |
|---|---|---|
| `m7i-flex.large` or `c7i-flex.large` | 8 GB / 4 GB | 8 GB: Qwen3-4B (Q4) + voices. 4 GB: Qwen3-1.7B + voices |
| `t3.small` / `t4g.small` | 2 GB | App and voices only. Leave the model off; the built-in planner answers |
| `t3.micro` | 1 GB | App only |

Which types count as free tier depends on your account and when it was opened, so check the **Free tier eligible** filter on the EC2 launch page. Use Ubuntu 24.04, give the disk **30 GB** (the model and voice images take about 8 GB), and in the security group allow inbound **22** (your IP only), **80** and **443**.

## 2. Install Docker

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER && newgrp docker
```

On an 8 GB machine, add swap so the first model load never runs out of memory:

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Configure

```bash
git clone <your-repo-url> ai4e && cd ai4e/tabbat
cp .env.example .env
```

Edit `.env`:

- `TABBAT_LLM_API_KEY` and `TABBAT_TTS_API_KEY`: run `openssl rand -hex 24` once for each.
- `TABBAT_PUBLIC_DEMO`: keep it `true` for a public site. It closes staff tools, posting, AI and voices. It is on in Docker and off locally.
- Staff accounts: to open staff tools, set `TABBAT_PUBLIC_DEMO=false`, open `/staff`, and make the first admin with the one-time setup code from the app's log. There is no shared passcode.
- `TABBAT_KEY_ENCRYPTION_KEY`: 32 random bytes in base64 (`openssl rand -base64 32`). Required in production. Keep it in the secret store, not in the data volume.
- `TABBAT_CALLBACK_SECRET`: 16 or more characters, for signed SMS and USSD callbacks.
- `TABBAT_TRUSTED_PROXY_HOPS`: Compose sets 1 for Caddy. At 0, all visitors share each limit.
- `TELEGRAM_WEBHOOK_SECRET`: Telegram needs it. Without it, the route returns 503.
- Do not connect real SMS or USSD: those callbacks are not verified.
- `TABBAT_DOMAIN`: your domain (for example `tabbat.example.ng`), once its DNS A record points at the instance's Elastic IP. Leave it empty for a first test over plain HTTP.
- `TABBAT_LLM_THREADS`: the number of vCPUs.
- On a 4 GB instance: `TABBAT_LLM_HF=Qwen/Qwen3-1.7B-GGUF:Q8_0`, `TABBAT_LLM_MODEL=qwen3-1.7b`, `TABBAT_LLM_MEM=2500m`, `TABBAT_TTS_MEM=1g`.
- On an 8 GB instance: `TABBAT_LLM_MEM=4g`, `TABBAT_TTS_MEM=1500m`.

Never commit `.env`.

## 4. Start

```bash
docker compose up -d --build
docker compose logs -f llm    # the first start downloads the model (a few minutes)
```

Open `https://<your domain>/api/health`. It reports whether the model and the voices are reachable. Both are off in public demo mode. Until the model is ready, Ask Tabbat uses its built-in planner and nothing breaks. If the voice server is down, read-aloud uses the voices on the visitor's own device.

## 5. Check the model on this machine

```bash
docker compose --profile tools run --rm bench
```

This measures planning accuracy and speed on the held-out questions. Keep the model on only if it beats the built-in planner and answers within `TABBAT_LLM_TIMEOUT_MS`.

## Running without the model or voices

To save memory, remove the `llm` and/or `tts` services from `docker-compose.yml`, along with their entries under `depends_on` and the matching `TABBAT_*_URL` lines. Everything keeps working: Ask Tabbat uses the built-in planner, and read-aloud uses device voices.

## Updating and backups

```bash
git pull && docker compose up -d --build
docker run --rm -v tabbat_tabbat-data:/d -v $PWD:/b alpine tar czf /b/tabbat-data-$(date +%F).tgz -C /d .
```

The data volume holds the registry, signing keys and review queue, so back it up regularly and keep copies off the machine. These backups are not encrypted and contain private keys, so protect them.
