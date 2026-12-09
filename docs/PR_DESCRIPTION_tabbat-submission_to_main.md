# Merge tabbat-submission into main

**Title:** Add Tabbat, the 10x Brains entry for Track 1 (Information Integrity)

## What this adds

Tabbat checks whether an election message was really signed by the body it names. If it cannot tell, it hands the message to a person.

- `tabbat/`: the whole app. A Next.js web app, an iPhone app (`tabbat/ios/`), an Android app (`tabbat/android/`), Docker files and deploy notes.
- `README.md` (root): now opens with Tabbat, how to run it, and links to every part of the submission package.
- `docs/00_hackathon_template_README.md`: the organisers' original root README, moved here unchanged except for one line saying it moved.

Nothing else from the organisers' files is changed.

## Main parts

- **Signed notices.** Issuers sign notices. Anyone can check a message against the signed list (the registry). Answers: official, altered or outdated.
- **Fact-check matching.** If a person has already fact-checked the same claim, Tabbat shows that fact-check and its source.
- **Human review.** Anything else is "not verified" and goes to a fact-checker as a ticket. Tabbat never calls a claim false on its own.
- **Channels.** Web checker at `/check`, home page at `/`, simulated SMS and USSD at `/phone`, simulated X feed, and optional WhatsApp, Telegram and X webhooks (off by default).
- **Phone apps.** The iPhone and Android apps check signatures on the device. A build can carry the registry operator's public key, so a fake server's list is refused ("Wrong registry"). The builds in this repo have no key set yet; `tabbat/scripts/pin-operator-key.mts` sets it.
- **Staff security.** One account per person, with roles (fact-checker, approver, issuer, admin), scrypt-hashed passwords and an audit log with names. Private keys are encrypted at rest (AES-256-GCM, key from `TABBAT_KEY_ENCRYPTION_KEY`). SMS, USSD, WhatsApp and Telegram callbacks must be signed. `npm audit`: 0 known problems.
- **Storage.** SQLite in WAL mode (Node's built-in `node:sqlite`), with a one-time move from the old JSON file.
- **Fact-check archive.** 8 invented fact-checks plus 35 real, public ones from CDD West Africa and DUBAWA (our own summary, verdict, outlet, date and link only). The outlets' reuse terms are not yet confirmed.
- **Languages.** English, Nigerian Pidgin, Hausa, Yorùbá and Igbo. Non-English text is an AI draft, marked "not yet reviewed" in the app. Review sheets for native speakers are in `tabbat/docs/kits/sheets/`.
- **Public demo mode.** `TABBAT_PUBLIC_DEMO=true` closes staff pages and staff API routes for everyone, switches off AI, voices and outside channels, and keeps per-visitor rate limits. `tabbat/docker-compose.demo.yml` forces it on.
- **Documents.** Problem statement, methodology, model card, datasheet, safety and limitations, threat model, evaluation reports, load test, demo script and kit. All in `tabbat/docs/`.

## How to test

```bash
cd tabbat   # needs Node.js 22.13 or newer
npm install
npm test
npm run typecheck
npm run build
```

Seven tests are marked "TODO KNOWN FAULT". They are expected to fail and show known weak spots. They are listed in the test output.

## Limits (read before merging)

- Prototype with invented data. Not an INEC service, and INEC has not endorsed it. The demo election date, 20 February 2027, is made up.
- No contact with live electoral systems such as IReV. All test data is synthetic.
- Fact-check matching finds only a small share of known claims. Second sealed test, run once on 9 December 2026: 30 of 192 known claims found (15.6%), 30 of 30 answers right, 0 wrong answers. Reworded and chat-style claims: 0 of 96. See `tabbat/docs/evaluation-final2.md`.
- Triage is a secondary helper: a simple keyword list did better on the organisers' claims.
- The Docker image has not been built on our own laptop, because Docker was not installed. The public demo is not deployed yet.
- No test by real voters, fact-checkers or outside security experts is recorded yet.
- Screenshots are in `tabbat/docs/screenshots/`. The demo video is still to be recorded.
- One approver can still publish alone, and there is no two-step sign-in.

## Rules

Nonpartisan. Synthetic, public or authorised data only. People make every decision that matters. Limits are stated in `tabbat/docs/safety-and-limitations.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
