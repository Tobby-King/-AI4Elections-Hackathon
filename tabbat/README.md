# Tabbat

**Tabbat lets any Nigerian check, in seconds and in their own language, whether an election message really came from INEC, or from whoever it claims to be from, and routes everything it cannot prove to human fact-checkers.**

From the Hausa *tabbata*, "to be confirmed, to be certain". Built for the AI4Elections Hackathon, Track 1 (AI and Electoral Information Integrity: 1C provenance, 1B claim matching, 1A triage).

> Hackathon prototype. Every issuer key, notice, fact-check and social post in this repository is **synthetic** and labelled as such. Nothing connects to live INEC systems or live social platforms.

## Run it

Requires Node.js 22 or newer. No database, no API keys, no model downloads.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Demo data seeds itself on first start into `data/`. The demo passcode for the issuer and fact-checker accounts is `tabbat-demo`.

```bash
npm test          # 43 tests: normalisation, registry, all three layers, channels, X mentions, OAuth, WhatsApp, language detection, live monitor, speech text
npm run eval      # regenerates docs/evaluation*.md and docs/evaluation*.json
npm run build     # production build
npm run reset     # wipe data/ and re-seed on next start
```

## What it does

Every message goes through three layers and stops at the first that can give a defensible answer. The AI never declares a message false on its own.

| Layer | How | Answers |
|---|---|---|
| 1. Provenance | Issuers sign broadcasts with Ed25519 in the Issuer Console. Each gets a check code (e.g. `TB-K4Z3`) and an entry in an append-only, hash-chained public registry. Forwarded text is normalised and looked up by fingerprint, then by MinHash near-duplicate search. | **Verified official** · **Altered** (with a word diff of what changed) · **Genuine but outdated** (expired, superseded or revoked, with the current notice linked) |
| 2. Claim matching | Unsigned messages are compared with published fact-checks (TF-IDF on character n-grams in process; optional multilingual-e5 embedding service). Calibrated threshold; abstains below it. | **Matches a published fact-check** (source and date) |
| 3. Triage | Logistic-regression harm ranking with a rules floor for voting-logistics claims, clustering of copies, trend alerts on claims (never accounts). Fact-checkers review, edit an AI draft, and approve. The verdict joins the archive, so every future copy is answered by layer 2. | **Not verified, sent to fact-checkers** (with a ticket) |

### Screens

| Screen | Path | For |
|---|---|---|
| Check a Message | `/` | Voters: chat-style checker that detects the language itself (asks only when unsure), ticket lookup |
| Basic Phone | `/phone` | SMS and USSD (`*347*82#`) simulator in the Africa's Talking format |
| Social Feed | `/social` | Simulated X: reply with `@TabbatCheck` like asking Grok; bot replies only with proof |
| Fact-Checkers | `/review` | Risk-ranked queue, trend alerts, AI-drafted debunks, approve and publish, audit log |
| Issuer Console | `/issuer` | Sign, supersede and revoke broadcasts; rotate or revoke keys |
| Registry | `/registry` | Public chain, verified in the browser with WebCrypto; tamper simulation |
| Dashboard | `/dashboard` | Live aggregated KPIs, answers by outcome, language and channel, queue health, connections, registry status, measured performance |

The interface follows Apple's Human Interface Guidelines on the web: system font with a Dynamic Type scale (Standard, Large, Extra large), semantic colours with dark mode and Increase Contrast, grouped inset lists, translucent bars, a sidebar on wide screens and a tab bar on phones, 44pt hit targets, sheets with focus trapping, and Reduce Motion support. Text colours are darkened from the iOS defaults so they meet WCAG 2.2 AA.

### Channels and integrations

| Endpoint | Purpose |
|---|---|
| `POST /api/verify` | `{text, lang?}` → full result with trace |
| `POST /api/sms` | Africa's Talking SMS callback (form) or JSON; replies are cut at 459 characters, which can take up to 7 SMS with accents or emoji |
| `POST /api/ussd` | Africa's Talking USSD callback; `CON`/`END` replies in five languages |
| `GET/POST /api/whatsapp` | WhatsApp Business Cloud API webhook (signature-checked; see [docs/whatsapp-setup.md](docs/whatsapp-setup.md)) |
| `POST /api/telegram` | Telegram webhook (replies inline; set `TELEGRAM_WEBHOOK_SECRET`) |
| `POST /api/x` | Synthetic post or reply; mentioning `@TabbatCheck` makes Tabbat answer in the thread |
| `GET/POST /api/x/live/poll` | Live X connector status / poll for mentions (off by default; see [docs/x-live-setup.md](docs/x-live-setup.md)) |
| `GET /api/channels` | Which channels are connected (setting names only, never values) |
| `GET /api/registry` | The whole public registry, for independent verification |
| `GET /api/ticket/:code` | Ticket status |

Optional environment variables are listed in `.env.example`. With `ANTHROPIC_API_KEY` set, debunk drafts come from Claude; without it, an offline template drafts from the same signed evidence. Either way a person edits and approves before anything is public.

## Results (synthetic sets, `npm run eval`)

| Component | Result | Target |
|---|---|---|
| Normalisation under forwarding artefacts | 100% of 196 cases | 100% |
| Altered-message detection | 100% of 120 tampered notices, 0 falsely verified, 0 unrelated messages flagged | >95%, 0 |
| Claim matching, held-out test | **59.5% precision, 13.8% recall** at threshold 0.28 (220 new cases, 5 languages, AI-drafted, not yet checked by native speakers) | >90% precision (not met) |
| Claim matching, development set | 96.9% precision, 87.5% recall (116 cases, also used to choose the threshold, so optimistic) | none |
| Organisers' 300 claims | 0 wrongly called official or altered; 82.3% sent to people; 53 answered from the archive, of which 31 used the wrong fact-check | see report |
| Triage | Top 20% of the queue is 100% harmful (random: 50%); 44% less reading to find 80% of harmful items | Beat random |

The matcher mostly recognises wording close to its archive. It also matched 9 of 20 messages that correctly deny a false claim, which could make a true correction look false; this must be fixed before any real use. Full results: [docs/evaluation-claims.md](docs/evaluation-claims.md) (organisers' claims and held-out test) and [docs/evaluation-report.md](docs/evaluation-report.md) (development sets).

## Repository map

```
src/lib/        normalize, similarity (MinHash + diff), crypto, registry, matcher,
                triage, debunk, i18n, channels, tabbat (pipeline and operations)
src/app/        pages and API routes (Next.js App Router)
src/components/ design system components
scripts/        eval.mts and its held-out test set
tests/          node:test suite
services/       optional Python multilingual embedding service
docs/           evaluation report, threat model, model card, safety note,
                datasheet, language review, demo script, screenshots
```

## Documents

- [Threat model (STRIDE)](docs/threat-model.md)
- [Model card](docs/model-card.md)
- [Safety and limitations](docs/safety-and-limitations.md)
- [Datasheet](docs/datasheet.md)
- [Language review](docs/language-review.md)
- [Demo script](docs/demo-script.md)
- [Evaluation report](docs/evaluation-report.md)

These follow the content of the organisers' templates; copy them into `docs/05_templates/` in the hackathon fork.

## Team

10x Brains: Jhmeel Mikail (team lead, AI/ML) and Oluwatobi (research, evaluation and languages).
