# Deploying Tabbat on AWS EC2

> **`docker compose` was not tested.** The live demo on Railway builds a near copy of the image ([railway-deploy.md](railway-deploy.md)). Read [public-demo-plan.md](public-demo-plan.md) first. The team must approve the cost and deployment. The election date in the demo is made up.

One machine runs everything: the web app, Tabbat's own model (Qwen3 via llama.cpp), the read-aloud voices (Kokoro), and Caddy for HTTPS. Only ports 80 and 443 are public; the model and voice servers sit on Docker's internal network and need a shared key.

## Deploy the public demo

**The user runs these steps. Nothing has been deployed on AWS.** The live demo runs on Railway instead: see [railway-deploy.md](railway-deploy.md). Docker was not installed on our test laptop, so the image has not been built there. We checked the same settings by running the built app with `TABBAT_PUBLIC_DEMO=true` (see "What we checked" below).

The public demo needs no model and no voices. Its only secret is `TABBAT_KEY_ENCRYPTION_KEY`, made on the machine in step 2. It runs only the app and Caddy (for HTTPS) from `docker-compose.demo.yml`. That file forces public demo mode on, so it cannot be switched off by mistake in `.env`.

What visitors get:

- No sign-in. Anyone can check a message, look up a check code, use the SMS and USSD simulator, and read the registry.
- Invented demo data only: the seed notices. Every page shows "Demo. Made-up data, dates too. Not INEC."
- Staff pages (`/issuer`, `/review`, `/monitor`) send visitors to `/staff-closed`. Staff API routes and sign-in return 403. This holds even for someone who has an account.
- AI, voices, WhatsApp, Telegram, X and live monitoring are off. Their keys are removed from the app at start.
- Rate limits per visitor on every public route (for example, 60 checks a minute). Caddy is the one trusted proxy, so each visitor gets their own limit.
- Messages visitors paste are deleted 2 days after anyone last sent them.

### Cost (estimate, check before you start)

One `t4g.small` (2 vCPU, 2 GB, Arm) in `eu-west-1` (Ireland), on demand, running all month:

| Item | About |
|---|---|
| `t4g.small` instance (730 hours) | $13 |
| 20 GB gp3 disk | $2 |
| Public IPv4 address (Elastic IP) | $4 |
| Data out (first 100 GB a month are free) | $0 |
| **Total** | **about $19 a month** |

Prices change and differ by region. Cape Town (`af-south-1`) costs about a third more and must be switched on in the account first. If the account is new, a `t3.micro` or `t4g.small` may be free for a time: check the "Free tier eligible" label. Confirm with the [AWS Pricing Calculator](https://calculator.aws/) before you start.

### 1. Create the machine (on your own computer, with the AWS CLI signed in)

These use the default VPC. Change `REGION` if you want.

```bash
REGION=eu-west-1
MYIP=$(curl -s https://checkip.amazonaws.com)/32

aws ec2 create-security-group --region $REGION --group-name tabbat-demo --description "Tabbat public demo"
aws ec2 authorize-security-group-ingress --region $REGION --group-name tabbat-demo --protocol tcp --port 22 --cidr $MYIP
aws ec2 authorize-security-group-ingress --region $REGION --group-name tabbat-demo --protocol tcp --port 80 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --region $REGION --group-name tabbat-demo --protocol tcp --port 443 --cidr 0.0.0.0/0

aws ec2 create-key-pair --region $REGION --key-name tabbat-demo --query KeyMaterial --output text > tabbat-demo.pem
chmod 600 tabbat-demo.pem

AMI=$(aws ssm get-parameter --region $REGION --name /aws/service/canonical/ubuntu/server/24.04/stable/current/arm64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text)
ID=$(aws ec2 run-instances --region $REGION --image-id $AMI --instance-type t4g.small \
  --key-name tabbat-demo --security-groups tabbat-demo \
  --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=20,VolumeType=gp3,Encrypted=true}' \
  --metadata-options HttpTokens=required \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=tabbat-demo}]' \
  --query 'Instances[0].InstanceId' --output text)
aws ec2 wait instance-running --region $REGION --instance-ids $ID

ALLOC=$(aws ec2 allocate-address --region $REGION --query AllocationId --output text)
aws ec2 associate-address --region $REGION --instance-id $ID --allocation-id $ALLOC
IP=$(aws ec2 describe-addresses --region $REGION --allocation-ids $ALLOC --query 'Addresses[0].PublicIp' --output text)
echo "instance $ID  address $IP  allocation $ALLOC"   # write these down for teardown
```

Set a cost alarm too (it emails you at 80% of $25):

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
aws budgets create-budget --account-id $ACCOUNT \
  --budget '{"BudgetName":"tabbat-demo","BudgetLimit":{"Amount":"25","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}' \
  --notifications-with-subscribers '[{"Notification":{"NotificationType":"ACTUAL","ComparisonOperator":"GREATER_THAN","Threshold":80},"Subscribers":[{"SubscriptionType":"EMAIL","Address":"you@example.com"}]}]'
```

If you have a domain, add a DNS A record pointing it at `$IP` now.

### 2. Start Tabbat on the machine

```bash
ssh -i tabbat-demo.pem ubuntu@$IP

# On the machine:
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER && newgrp docker
# 2 GB is tight for the build, so add swap first.
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

git clone <your-repo-url> ai4e && cd ai4e/tabbat
# Required: the key that encrypts the private keys at rest. Keep a copy somewhere safe;
# without it the data volume cannot be opened again.
echo "TABBAT_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)" > .env
chmod 600 .env
# Only if you have a domain (Caddy then gets a free HTTPS certificate):
echo "TABBAT_DOMAIN=tabbat.example.ng" >> .env
echo "TABBAT_PUBLIC_URL=https://tabbat.example.ng" >> .env
docker compose -f docker-compose.demo.yml up -d --build
```

The first build takes several minutes.

### 3. Check it

From your own computer (use `https://` and the domain if you set one):

```bash
B=http://$IP
curl -s $B/api/health                                  # {"ok":true,...,"model":"not connected",...}
curl -s -o /dev/null -w '%{http_code}\n' $B/check      # 200
curl -s -o /dev/null -w '%{http_code}\n' $B/review     # 307 (to /staff-closed)
curl -s -w ' %{http_code}\n' $B/api/queue               # 403
curl -s $B/api/session                                 # "publicDemo":true, no accounts
curl -s -X POST -H 'content-type: application/json' \
  -d '{"text":"INEC says all polling units in Surulere have moved"}' $B/api/verify   # "outcome":"unverified"
```

Then open the site in a browser and check that the "Demo. Made-up data" line shows on every page. Read the open decision about the made-up election date in [public-demo-plan.md](public-demo-plan.md) before you share the link.

### What we checked (without Docker)

On 8 December 2026 we ran `npm run build` and then `next start` with `TABBAT_PUBLIC_DEMO=true`, `TABBAT_TRUSTED_PROXY_HOPS=1` and an empty data folder, and called it with `curl`:

- `/`, `/check`, `/registry`: 200. `/issuer`, `/review`, `/monitor`, `/staff`: 307 to `/staff-closed`.
- Sign-in: 403. `/api/queue`: 403. `/api/whatsapp`: 403.
- `/api/verify` answered "unverified" and sent the message to the review queue.
- 70 checks a minute from one address: the last 10 got 429 ("too many checks"). A second address still got 200.

This did not test the Docker image, Caddy or HTTPS.

### Update

```bash
cd ai4e/tabbat && git pull && docker compose -f docker-compose.demo.yml up -d --build
```

### Switch off quickly

```bash
docker compose -f docker-compose.demo.yml stop
```

### Tear down (stops all cost)

On your own computer, with the values you wrote down:

```bash
aws ec2 terminate-instances --region $REGION --instance-ids $ID
aws ec2 wait instance-terminated --region $REGION --instance-ids $ID
aws ec2 release-address --region $REGION --allocation-id $ALLOC
aws ec2 delete-security-group --region $REGION --group-name tabbat-demo
aws ec2 delete-key-pair --region $REGION --key-name tabbat-demo && rm -f tabbat-demo.pem
aws budgets delete-budget --account-id $ACCOUNT --budget-name tabbat-demo
```

Terminating the instance deletes its disk and the demo data with it. Remove the DNS record. Check the bill a day later: it should stop growing. An Elastic IP that is not released keeps costing money.

## Full setup (staff tools, model and voices)

The steps below run everything, including Tabbat's own model and voices. Use them for a private staff setup, not for the public demo.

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
- `TABBAT_PUBLIC_DEMO`: keep it `true` for a public site. It closes staff tools, posting and paid services. Tabbat's own model and voices are off too, unless you set `TABBAT_DEMO_OWN_AI=true`. It is on in Docker and off locally.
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

Open `https://<your domain>/api/health`. It reports whether the model and the voices are reachable. In public demo mode both are off unless `TABBAT_DEMO_OWN_AI=true`, which keeps Tabbat's own model and voices on (paid outside services stay off either way). Until the model is ready, Ask Tabbat uses its built-in planner and nothing breaks. If the voice server is down, read-aloud uses the voices on the visitor's own device.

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

The data volume holds the registry, signing keys and review queue, so back it up regularly and keep copies off the machine. The backups hold the key file `keys.db`, which is encrypted, and the rest of the data, which is not. Back up `TABBAT_KEY_ENCRYPTION_KEY` separately and securely: without it the keys cannot be read, and anyone with both can read them. Keep it away from the data backups.
