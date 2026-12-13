# Architecture and technical design

## 1. Overview

Tabbat checks election messages. Its users are voters, fact-checkers and bodies that sign notices. It runs as one Next.js program on Node.js 22.13 or newer. Nothing outside is needed for the demo.

```mermaid
flowchart LR
  subgraph Issuers
    IC[Issuer Console] -->|Ed25519 sign| REG[(Hash-chained registry)]
  end
  subgraph Channels
    W[Web] & P[SMS and USSD] & TG[Telegram] & WA[WhatsApp] & X[Simulated X]
  end
  Channels --> GW[API routes]
  GW --> L1{1. Signed?}
  L1 -->|exact, close copy or code| REG
  L1 -->|no proof| L2{2. Fact-checked?}
  L2 --> FC[(Fact-check archive)]
  L2 -->|not clearly the same| L3[3. Triage queue]
  L3 --> R[Fact-checker]
  R -->|approved verdict| FC
  R -->|approved reply| X
  GW -->|answer| Channels
```

The web page and simulators work in the demo. WhatsApp and live X need keys that are not in the repository. SMS, USSD and Telegram have working endpoints, but no live provider account is connected in this repository.

## 2. Components

No owner per component is recorded. Until the team assigns one, both team members, Jhmeel Mikail and Oluwatobi Olatunji, are responsible for every component. "Team" below means both.

| Component | Job | Code | Owner |
|---|---|---|---|
| Pipeline | Runs the three steps and all changes | `src/lib/tabbat.ts` | Team |
| Text cleaning | Removes forwarding marks; makes dates alike | `src/lib/normalize.ts` | Team |
| Registry | Signs, chains and checks notices | `src/lib/registry.ts`, `crypto.ts` | Team |
| Close-copy search | MinHash search and word differences | `src/lib/similarity.ts` | Team |
| Claim matcher | TF-IDF search, then a strict meaning check; optional embedding service | `src/lib/matcher.ts`, `claim-check.ts`, `services/embeddings` | Team |
| Triage (secondary helper) | Ranks the queue, two stages with reasons. Sealed set: 188 reads to find 80% of harmful messages, 7-word English keyword list 331 (random 334, so a low bar); ties the keyword list on the organisers' claims ([evaluation-triage.md](evaluation-triage.md)) | `src/lib/triage.ts`, `triage-data.ts` | Team |
| Languages | Detects the language; holds translated text | `src/lib/langid.ts`, `i18n.ts` | Team |
| Channels | SMS, USSD, WhatsApp and X | `src/lib/channels.ts`, `whatsapp.ts`, `x-live.ts` | Team |
| Drafting | Optional AI drafts; template otherwise | `src/lib/debunk.ts`, `src/lib/llm.ts` | Team |
| Dashboard questions | Plans charts; the server computes numbers | `src/lib/insights.ts`, `scope.ts` | Team |
| Monitoring | Follows voting rumours; sample data by default | `src/lib/monitor/` | Team |
| Sign-in | One account per person, with roles (reviewer, approver, issuer, admin). Passwords hashed with scrypt; HMAC-signed session cookies | `src/lib/accounts.ts`, `passwords.ts`, `auth.ts` | Team |
| Storage | SQLite files (`state.db`, `keys.db`) in WAL mode, using Node's built-in `node:sqlite` | `src/lib/store.ts`, `doc-file.ts` | Team |
| Browser check of the registry | Recomputes hashes and signatures | `src/app/registry/RegistryClient.tsx` | Team |

API list: [api.md](api.md).

## 3. Data flow

1. A message arrives. It is cut to 4,000 characters and its language is guessed.
2. Tabbat checks signed notices, then published fact-checks.
3. If neither answers, the text is redacted and put in the queue. The same message shares one ticket.
4. A fact-checker may approve a verdict. Later copies can then match it.

**Where personal data could appear.** Message text can contain names or addresses. Redaction removes common Nigerian mobile formats, emails, @handles, 11-digit numbers, and Telegram, WhatsApp and X links. It does **not** remove names, street addresses, voter card numbers, other links or some foreign numbers. Phone numbers and chat IDs are used to reply, not stored.

**Kept and deleted.**

| Data | File | How long |
|---|---|---|
| Queue text | `data/state.db` | 30 days after last seen (`TABBAT_RETENTION_DAYS`). Checked hourly and on every save. At most 2,000 items; handled, then low-risk ones are dropped first. |
| Approved fact-check, including the redacted message | `data/state.db` | No automatic deletion |
| Registry | `data/state.db` | Permanent by design |
| Totals by answer, channel and language | `data/state.db` | No automatic deletion |
| Staff log | `data/state.db` | Last 5,000 events |
| Simulated X posts | `data/state.db` | At most 1,000; not redacted |
| Monitoring posts | `data/monitor/` | Post text and titles are redacted. 30 days (`MONITOR_RETENTION_DAYS`). Saved pictures are **not** deleted. A rumour with an approved draft stays. |
| Keys | `data/keys.db` (owner-only file) | Until deleted |

There is no self-service deletion. An operator must remove data by hand.

## 4. Models and logic

| Part | Type | When unsure |
|---|---|---|
| Close-copy check | 128 MinHash values, exact overlap check, score at least 0.5 | Goes to step 2 |
| Claim matcher | TF-IDF finds a claim. Subject, action, place and time must agree, and every word must be understood | Goes to people |
| Triage | 7-feature logistic regression; floor of 0.8 for voting logistics | Never hides an item |
| Draft writer | Open-weight model, then Claude, then a template, depending on setup | Template |
| Dashboard planner | Built-in rules; Claude if connected; open-weight model only with `TABBAT_PLANNER=model` | Built-in rules |

Drafting instructions (prompts) are in `src/lib/debunk.ts`. They tell the model to use only supplied signed notices, stay neutral and mark the claim "missing context" if evidence is thin. A person must approve. The template draft starts as "missing context".

The optional embedding service may suggest a match, but the strict meaning check must also accept it. On the development sets it changed 0 of 440 answers, because anything that passes the strict check is already TF-IDF's top answer. See [embedding-experiment.md](embedding-experiment.md).

Full card: [model-card.md](model-card.md).

## 5. Human oversight

- Each person signs in with their own account and password. Roles decide what they can do.
- Dismiss a queue item or write a draft: the fact-checker role.
- Publish a fact-check, or approve a monitoring draft: the approver role. With the two-person rule on (the default when `NODE_ENV=production`, or `TABBAT_TWO_PERSON_RULE=true`), one person proposes and a different approver approves; the server refuses the proposer's own approval. With it off (a local copy, by default), one approver is enough.
- The 45 AI-drafted fact-checks give voters no verdict until two team members approve them in English ([kits/editor-review.md](kits/editor-review.md)).
- Sign or withdraw a notice: the issuer role, for the one issuer the account is linked to. With the two-person rule on, a second issuer account for the same issuer must approve.
- Add people and change roles: the admin role, on the Staff Accounts page. Admin gives no other power: an admin cannot change its own roles or issuer, and the Staff page greys out those boxes on your own account.
- The audit log records the person's account id and the time of each decision.
- Replace an issuer key: in the demo the issuer can do this. A real service needs an operator and a separate identity check.
- No reviewer available: the voter keeps seeing "not verified" and the ticket stays open. No verdict is made by itself.

A matched fact-check is shown without a new human check. The person approved the original verdict, not the match. That is why a wrong match is dangerous.

## 6. Security and privacy

STRIDE threat list: [threat-model.md](threat-model.md). Short form:

| Threat | Component | Mitigation | Remaining risk |
|---|---|---|---|
| Spoofing | Notices, sign-in, callbacks | Signatures; one account per person with scrypt-hashed passwords; HMAC-signed cookies; lock after wrong passwords; two-step sign-in with authenticator codes (`src/lib/two-step.ts`), required for approvers, issuers and admins when `TABBAT_REQUIRE_2FA=true`; signed SMS and USSD callbacks | Two-step sign-in is optional unless switched on; real SMS gateways need a signing proxy |
| Tampering | Registry, messages | Hash chain; strict copy check | Edits found so far are fixed, but not proven for all; punctuation changes can still be "official" |
| Repudiation | Staff actions | Log names the person's account; signatures | The log sits on the same server, so an operator could edit it |
| Information disclosure | Tickets, queue | Partial redaction, including about 300 common Nigerian names (`src/lib/names.ts`); ticket text not public; small groups hidden | Other names, street addresses and other details stay |
| Denial of service | Public API | Size limits; rate limits on main public routes; capped lists | A flood can push out real tickets; some small routes have no limit |
| Elevation of privilege | Staff API | Role check on staff routes; two-person rule (`src/lib/two-person.ts`, on by default in production): the proposer cannot approve their own verdict, AI draft or registry change | One person with two accounts defeats the two-person rule; it is off on a local copy unless `TABBAT_TWO_PERSON_RULE=true` |

- **Public demo:** `TABBAT_PUBLIC_DEMO` closes staff tools and posting, and paid and outside services. Tabbat's own model and voices are off too, unless `TABBAT_DEMO_OWN_AI=true` (set on the hosted demo). On in Docker, off locally.
- **Proxy:** `TABBAT_TRUSTED_PROXY_HOPS` says how many proxies are ours.
- **Cookies:** 8 hours, HttpOnly, SameSite=Strict, and Secure in production.
- **Secrets:** environment variables; `.env` files are ignored by git. Demo private keys are on the server.
- **In transit:** Caddy provides HTTPS when a domain is set. A plain local run uses HTTP.
- **At rest:** the private key file `data/keys.db` is encrypted with AES-256-GCM when `TABBAT_KEY_ENCRYPTION_KEY` is set; production will not start without it. The encryption key sits in the same server's settings, and there is no key rotation or key service (KMS) yet. `data/state.db` is not encrypted.
- **Dependencies:** direct package versions are pinned, except `zod` (`^4.6.7`); the lock file fixes what is installed. `npm audit` reported 0 known problems on 9 December 2026: [security-check.md](security-check.md).

## 7. Deployment and operations

Local use: Node.js 22.13 or newer, `npm install`, then `npm run dev`. It needs no database or key and answers offline once installed. A voter's own browser still needs to reach the server.

Docker Compose can add an open-weight model, voices and HTTPS. See [aws-deploy.md](aws-deploy.md). Memory sizes there are planning figures, not results from this submission.

`GET /api/health` reports whether the registry chain checks out. There is no outside alert system.

## 8. Scalability and sustainability

- **Limit:** one process with SQLite files in WAL mode. A save writes only the rows that changed. Use one app instance only, because SQLite is a local file. See [load-test.md](load-test.md): 865–1,048 answers a second at 100 checks at once, on one laptop.
- **Search limit:** the matcher compares a message with every archive entry.
- **Cost drivers:** server, SMS and USSD fees, optional AI and fact-checkers' time. Estimates: [growth-cost-pilot.md](growth-cost-pilot.md).
- **Next step:** a shared database such as PostgreSQL, a queue, and load tests of that setup, so more than one instance can run. The storage interface is small so it can be replaced, but this has not been done. See [growth-cost-pilot.md](growth-cost-pilot.md).
- **Handover:** no maintainer or partner has been confirmed. The code has an [MIT licence](../LICENSE).

## 9. Decisions log

The original design dates were not recorded. Commit dates show when a change was saved here, not when work began.

| Date | Decision | Alternatives | Reason |
|---|---|---|---|
| Not recorded | Only exact signed text can be "official" | Let AI decide | A signature can be checked by anyone |
| Not recorded | Give no answer below a threshold | Always give the nearest match | A wrong answer can harm a voter |
| Not recorded | TF-IDF in the app; embeddings optional | Always use a larger model | Runs with no model download |
| Not recorded | JSON files at first | PostgreSQL | Easy to run from a clean copy |
| 2026-12-03 (`56c5de9`, `1ab6f05`) | Stricter matching and altered-notice checks | Accept similar wording | A wrong answer can harm a voter |
| 2026-12-03 (`fb6f11d`) | Remove more personal details | Keep the older redaction | Privacy |
| 2026-12-03 (`87ac6d6`) | Drafts call other notices only possibly related | Quote them as proof | Avoid misleading drafts |
| 2026-12-03 (`1fa86b5`) | Monitoring neutral and live search off | Keep live search on | Hackathon data and nonpartisan rules |
| 2026-12-03 (`ab10f59`) | Keep fonts inside the app | Load fonts from another site | No outside request for fonts |
| 2026-12-03 (`83e3726`) | Show weaker fresh results beside tuning results | Show only tuning results | Avoid a misleading picture |
| 2026-12-09 (`1a61a51`) | Move storage from one JSON file to SQLite (WAL mode, Node's built-in `node:sqlite`); private keys in an encrypted `keys.db` | Keep the JSON file; PostgreSQL | The JSON file was written in full on every save. SQLite needs no extra server. See [load-test.md](load-test.md) |
| 2026-12-09 | Transparency headline uses the second sealed set, run once | Keep the first sealed set, run twice | Only a set run once is a clean test |
