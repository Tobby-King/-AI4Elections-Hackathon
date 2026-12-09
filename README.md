# Tabbat

**Tabbat checks whether an election message was really signed by the body it names.** If it cannot tell, it hands the message to a person.

- **Track:** 1, Information Integrity (AI and Trustworthy Electoral Information)
- **Team:** 10x Brains
- **Live demo:** coming soon (link added before 13 Dec)
- **Demo video:** coming soon (link added before 13 Dec)
- **App folder:** [`tabbat/`](tabbat/). Full guide: [tabbat/README.md](tabbat/README.md)

> **Prototype with invented data.** Tabbat is not an INEC service, and INEC has not endorsed it. The demo's election date, 20 February 2027, is made up. Do not use Tabbat for real voting decisions.

## What sets Tabbat apart

- **It checks signatures.** As far as we know, it is the only entry that checks whether a message really came from the electoral body, using cryptographic signatures. (A signature is a code that only the real sender can make, and that anyone can check.)
- **Native iPhone and Android apps.** The phone apps check the signatures on the device itself. They do not just trust the server. See [iPhone](tabbat/ios/README.md) and [Android](tabbat/android/README.md).
- **Feature phones too.** People without smartphones can check by USSD and SMS. In this prototype these run in a simulator at `/phone`, and through test webhooks.
- **A person decides when it is unsure.** Tabbat never calls a claim false on its own. If there is no signature and no earlier fact-check, it says "not verified" and opens a ticket for a person.

## How it works

1. **Was this message signed?** Tabbat looks for the notice in a signed list (the registry). The answer is official, altered or outdated.
2. **Has a person already fact-checked this claim?** Tabbat shows the published fact-check and its source.
3. **Neither?** Tabbat says "not verified" and sends the message to a fact-checker.

Only a signature can say "official". Only a person can decide that a claim is false.

## Run it

You need Node.js 22.13 or newer (check with `node -v`). Older versions lack the built-in SQLite module the app uses. No database, paid service or internet connection is needed.

```bash
cd tabbat
npm install
npm run dev
```

Open http://localhost:3000. The checker is at http://localhost:3000/check. Demo data appears by itself. For the staff pages, run `npm run staff -- demo` once: it makes sample accounts and prints their passwords (local copies only).

Automatic checks:

```bash
npm test
npm run typecheck
npm run build
```

### With Docker

The public demo setup runs the app and Caddy (a web server that adds HTTPS). Staff pages, AI, voices and outside channels are off in it.

```bash
cd tabbat
echo "TABBAT_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)" > .env   # encrypts the signing keys; keep it
docker compose -f docker-compose.demo.yml up -d --build
```

Then open http://localhost/check. To stop it: `docker compose -f docker-compose.demo.yml down`. We could not test the Docker image ourselves, because Docker was not installed on our laptop. See [tabbat/docs/aws-deploy.md](tabbat/docs/aws-deploy.md) for the full setup and how to put the public demo online.

## Submission package

| Item | Where |
|---|---|
| Problem statement | [tabbat/docs/problem-statement.md](tabbat/docs/problem-statement.md) |
| Methodology | [tabbat/docs/methodology.md](tabbat/docs/methodology.md) |
| Evidence and evaluation (with metrics) | [Final matching test](tabbat/docs/evaluation-final.md), [evaluation report](tabbat/docs/evaluation-report.md), [claims tests](tabbat/docs/evaluation-claims.md), [edited notices test](tabbat/docs/altered-notice-test.md), [load test](tabbat/docs/load-test.md) |
| Test sets | [tabbat/scripts/eval-sets/](tabbat/scripts/eval-sets/) and [tabbat/scripts/eval-data.ts](tabbat/scripts/eval-data.ts). All synthetic (invented) |
| Failure cases | [tabbat/docs/matching-errors.md](tabbat/docs/matching-errors.md), and "Main limits" in [tabbat/README.md](tabbat/README.md#main-limits) |
| Screenshots | [tabbat/docs/screenshots/](tabbat/docs/screenshots/) (being added) |
| Model card | [tabbat/docs/model-card.md](tabbat/docs/model-card.md) |
| Safety and limitations | [tabbat/docs/safety-and-limitations.md](tabbat/docs/safety-and-limitations.md), [threat model](tabbat/docs/threat-model.md) |
| Datasheet | [tabbat/docs/datasheet.md](tabbat/docs/datasheet.md) |
| Architecture and API | [tabbat/docs/architecture.md](tabbat/docs/architecture.md), [tabbat/docs/api.md](tabbat/docs/api.md) |
| Demo script | [tabbat/docs/demo-script.md](tabbat/docs/demo-script.md) |
| Demo video | Coming soon (link added before 13 Dec) |
| AI use | [tabbat/docs/ai-assistance-disclosure.md](tabbat/docs/ai-assistance-disclosure.md) |
| Licence | [MIT](tabbat/LICENSE) for our own work. Other files keep their own licence (see below) |

The evaluation numbers are being run again. Read them in [tabbat/docs/evaluation-final.md](tabbat/docs/evaluation-final.md), not here.

## Rules we follow

- Nonpartisan. Tabbat does not favour any party or candidate.
- No contact with live electoral systems such as INEC's IReV.
- Synthetic, public or authorised data only. The demo notices are invented.
- People make every decision that matters. Tabbat never gives a true or false verdict on its own when it is unsure.
- Limits are written down. See [safety and limitations](tabbat/docs/safety-and-limitations.md).

## The hackathon

This repository started from the organisers' public repository for the **#AI4Elections Hackathon**, run by Rise Networks. Their original README, with the challenge briefs, starter data and notebooks, is now at [docs/00_hackathon_template_README.md](docs/00_hackathon_template_README.md).

- Challenge rules: [docs/01_technical_briefs/](docs/01_technical_briefs/)
- Starter data: [data/synthetic/](data/synthetic/)

## Licences

- **Tabbat (the `tabbat/` folder):** [MIT](tabbat/LICENSE), except the fonts in `tabbat/public/fonts/` (SIL Open Font License 1.1) and the npm packages, which keep their own licences.
- **Organisers' files:** code under MIT, documentation and synthetic data under CC BY 4.0, as stated in [their README](docs/00_hackathon_template_README.md#licences).
