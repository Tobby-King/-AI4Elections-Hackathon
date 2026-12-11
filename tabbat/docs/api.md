# API reference: Tabbat v0.1.0

Local base URL: `http://localhost:3000`. Most replies are JSON in UTF-8. This list was checked against all 43 files named `src/app/api/**/route.ts` on 3 December 2026.

## Conventions

- **Versioning:** paths do not contain `/v1`. The organisers' template does; we did not change the app for this.
- **Times:** ISO 8601.
- **Languages:** `en`, `pcm`, `ha`, `yo`, `ig`.
- **Errors:** most are `{"error":"message"}`. Some routes return plain text.
- **Sign-in:** session cookie with role `issuer` or `reviewer`. The word "reviewer" means fact-checker.
- **Limits:** per client per minute, held in memory. They reset when the program restarts. `TABBAT_TRUSTED_PROXY_HOPS` is the number of our own proxies. At 0 (the default) all callers share each limit; Compose sets 1.
- **Public demo:** `TABBAT_PUBLIC_DEMO` is on in Docker and off locally. When on, sign-in and posting return 403, and paid services are off. Tabbat's own model and voices are off too, unless `TABBAT_DEMO_OWN_AI=true` (the hosted demo sets it).
- **Other websites:** a browser request that changes data from another site gets 403.
- **Size:** input is counted as it arrives. The limit is 64,000 bytes; WhatsApp allows 256,000 and monitoring import 12,000,000. Leaving out the size header does not avoid it.

Common codes: 200 OK; 400 bad input or unknown item; 401 wrong username or password, or sign in first; 403 forbidden, or your account lacks the role; 404 not found; 413 too large; 429 too many requests; 503 unavailable.

## Public: check messages

### `POST /api/verify`

Limit: 60 a minute.

```json
{"text":"New rumour: voters must bring two passport photos to vote in Kano","lang":"en"}
```

| Field | Type | Required | Meaning |
|---|---|---|---|
| `text` | string | yes | Message; only the first 4,000 characters are checked |
| `lang` | string | no | Answer language; detected if missing |
| `channel` | string | no | `telegram` or treated as `web` |
| `rerender` | boolean | no | Show an answer again without counting it or adding a ticket |
| `ticket` | string | no | Earlier ticket, used with `rerender` |

Shortened reply to that message on an empty install:

```json
{"outcome":"unverified","lang":"en","headline":"Not verified, sent to fact-checkers","ticket":"TQ-W9JK"}
```

The ticket differs each time. `outcome` is `verified`, `altered`, `outdated`, `factcheck` or `unverified`. Always present: `outcome`, `lang`, `detected`, `headline`, `body`, `short`, `trace`, `disclaimer`. Depending on the answer: `checkCode`, `message`, `current`, `outdatedReason`, `diff`, `similarity`, `factCheck`, `ticket`, `claimedIssuer`, `triage`.

### Other public routes

| Route | Input | Reply | Limit a minute |
|---|---|---|---:|
| `GET /api/ticket/{code}` | Optional `?lang=` | `found`, and if found its `status` and any published `answer`. Never the message text | 30 |
| `GET /api/registry` | none | All registry `entries`, `issuers` and chain `report` | 120 |
| `GET /api/issuers` | none | Issuers and public keys | none |
| `GET /api/transparency` | none | Totals and evaluation; groups under 5 are `null` | 120 |
| `GET /api/trends` | none | Fast-spreading tickets: `ticket`, `region`, `lastHour` | 120 |
| `GET /api/channels` | none | Channel status; missing setting names, never values | none |
| `GET /api/health` | none | `ok`, `registryEntries`, `model`, `voices`; 503 if the chain is broken | none |

## Public: phone and chat channels

| Route | Input | Reply | Limit a minute |
|---|---|---|---:|
| `POST /api/sms` | Form `text`, or JSON `text`, `lang` | `{"reply":"..."}`, up to 459 characters | 30 |
| `POST /api/ussd` | Form or JSON `text` | Plain text starting `CON` or `END` | 60 |
| `POST /api/phone` | JSON `channel` (`sms` or `ussd`), `text`, optional `lang` | `{"reply":"..."}`. The basic-phone simulator page; no signature | 30 |
| `POST /api/telegram` | Telegram update | Telegram `sendMessage` JSON. Wrong secret: 403. Without `TELEGRAM_WEBHOOK_SECRET`: 503 (a local copy can set `TABBAT_ALLOW_UNSIGNED_CALLBACKS=true` to test) | 20 a chat; 600 in all |
| `GET /api/whatsapp` | Meta handshake | Challenge text, or 403 | none |
| `POST /api/whatsapp` | Meta message with `X-Hub-Signature-256` | `{"ok":true}`; 401 if signature is bad. Messages over 24 hours old are ignored | none |

SMS and USSD callbacks must be signed. Each call carries three headers:

- `X-Tabbat-Timestamp`: seconds since 1970. More than 5 minutes off: 401.
- `X-Tabbat-Nonce`: 8 to 64 letters, digits, `-` or `_`, new for every call. A repeat: 409.
- `X-Tabbat-Signature`: `sha256=` and the hex HMAC-SHA256 of `<timestamp>.<nonce>.<raw body>`, keyed with `TABBAT_CALLBACK_SECRET` (16 or more characters). HMAC is a keyed hash: only someone with the secret can make it.

Missing or wrong: 401 (USSD answers `END ...`). No secret set: 503. For local tests only, `TABBAT_ALLOW_UNSIGNED_CALLBACKS=true` lets unsigned calls through; it never works in production. Real gateways do not send these headers by themselves: put a small signing proxy in front, which only the gateway can reach. We have not tried this with a real gateway. The in-app basic-phone simulator uses `POST /api/phone`, which needs no signature and has the normal per-caller limits.

## Public: simulated X

| Route | Input | Reply | Limit a minute |
|---|---|---|---:|
| `GET /api/x` | none | All simulated posts | none |
| `POST /api/x` | `text`, optional `replyTo` | `post`, and `reply`, `result` when `@TabbatCheck` is mentioned | 20 |
| `POST /api/x/{id}/check` | none | `ask`, `reply`, `result` | 30 |
| `GET /api/x/live/poll` | none | Live connector status without error details; off by default | none |
| `POST /api/x/live/poll` | `Authorization: Bearer` poll secret | Poll report; 403 without a secret of 16 or more characters, or in public demo mode; 503 if not ready | none |

## Public: dashboard and voice

| Route | Input | Reply | Limit a minute |
|---|---|---|---:|
| `GET /api/insights` | none | `suggestions`, `defaultPins` | none |
| `POST /api/insights` | `question` | Planned and computed answer | 20; 120 in all |
| `POST /api/insights/stream` | `question`, optional `lang`, `regenerate` | One JSON object per line, as it is made | 20; 120 in all |
| `POST /api/insights/render` | `plans` | Up to 16 computed charts | 60 |
| `GET /api/tts/voices` | none | `available`, `voices`, `defaultVoice` | none |
| `POST /api/tts` | `text`, `voice`, optional `speed` | Audio, or 503 so the browser uses its own voice | 30; 120 in all |

## Sign-in

| Route | Input | Reply |
|---|---|---|
| `GET /api/session` | none | `session` (id, username, name, roles, issuer), `noAccounts` (true until the first admin is made), `publicDemo` |
| `POST /api/session` | `username`, `password` | `session` and cookie. Wrong username or password: 401, the same answer for both. 10 tries a minute; 10 wrong tries from one caller, or 200 in all, within 15 minutes: 429 |
| `DELETE /api/session` | none | `{"session":null}` |
| `POST /api/staff/setup` | `code`, `username`, `name`, `password` | Makes the first admin, only while there are no accounts. The one-time `code` is printed in the server log. Wrong code: 401, counted like a wrong password |

Each person has their own account. Roles: `reviewer` (fact-checker), `approver`, `issuer` and `admin`. A person can have several. Signed in without the needed role: 403.

## Admin (role `admin`)

| Route | Input | Reply |
|---|---|---|
| `GET /api/staff/users` | none | `users` (never password hashes), `roles`, `issuers` |
| `POST /api/staff/users` | `username`, `name`, `roles`, `password` (12 or more characters), `issuerId` for issuers | New account |
| `PATCH /api/staff/users/{id}` | Any of `name`, `roles`, `issuerId`, `disabled`, `password` | Changed account. A new password or turning it off ends its sessions. The last admin cannot be removed |
| `GET /api/audit` | none | Last 200 log events with `actorName`. Also open to fact-checkers |

## Issuer (role `issuer`)

| Route | Input | Reply |
|---|---|---|
| `GET /api/issuer/messages` | none | Own `messages` and `issuer` |
| `POST /api/issuer/sign` | `title`, `text` (20 to 1,500 characters), `validFrom`, `validUntil`, optional `lang`, `supersedes` | Signed notice |
| `POST /api/issuer/revoke` | `messageId`, `reason` | Withdrawn notice |
| `POST /api/issuer/rotate` | optional `compromised` | New `keyId` |

An issuer account signs for the one issuer it is linked to. The log records the person; the public registry records only the issuer.

## Fact-checker (role `reviewer`)

| Route | Input | Reply |
|---|---|---|
| `GET /api/queue` | `?status=open`, `resolved`, `dismissed` or `all` | `items`, `trends`, `audit` |
| `POST /api/queue/{id}/draft` | none | Draft; may use optional AI |
| `POST /api/queue/{id}/approve` | `claim`, `rating`, `summary.en`; optional other summaries, `reply`, `sourceName` | Published fact-check. Role `approver` only. Records the approver's account id |
| `POST /api/queue/{id}/dismiss` | optional `note` | `{"ok":true}` |
| `GET /api/audit` | none | Last 200 log events |

Valid ratings are `false`, `misleading`, `missing-context` and `true`.

## Monitoring (role `reviewer` unless stated)

Live search is off by default. See [monitoring.md](monitoring.md).

| Route | Input | Reply |
|---|---|---|
| `GET /api/monitor` | Optional `?watchlist=` | Overview |
| `GET /api/monitor/stream` | none | Live server-sent events |
| `GET /api/monitor/alerts` | none | `unread`: an object with `count` and `critical` |
| `POST /api/monitor/alerts` | `ids`: list or `"all"` | `marked` |
| `POST /api/monitor/watchlists` | Watchlist | Saved watchlist |
| `PUT /api/monitor/watchlists/{id}` | Watchlist | Saved watchlist |
| `DELETE /api/monitor/watchlists/{id}` | none | `{"ok":true}` |
| `POST /api/monitor/run` | Optional `watchlistId` | `started`, `live` |
| `GET /api/monitor/rumours/{id}` | none | Rumour, posts, map and suggested actions |
| `POST /api/monitor/rumours/{id}` | `status`: `new`, `reviewing`, `actioned` or `dismissed`; optional `note` | `{"ok":true}` |
| `POST /api/monitor/rumours/{id}/drafts` | `action`, optional `lang`, `tone`, `length`, `instructions`, `previous` | Draft |
| `PATCH /api/monitor/rumours/{id}/drafts/{draftId}` | `title`, `body` | Edited draft |
| `POST /api/monitor/rumours/{id}/drafts/{draftId}` | Optional last edits | Approved draft. Role `approver` only |
| `GET /api/monitor/image/{file}` | none | Saved image |
| `POST /api/monitor/ingest` | `watchlistId`, `items`; 12,000,000-byte limit, 100 items | Import result. Fact-checker, or worker secret when live search is on |
| `GET /api/monitor/worker` | Worker bearer secret, 16 or more characters | Collection jobs; none while live search is off |
| `GET /api/monitor/sample/{kind}/{file}` | none; public | Generated sample picture, or 404 |

## Privacy notes

The app does not write sender numbers, chat IDs or addresses into its data files. Queue text is partly redacted and can still contain names. A ticket lookup does not return the message. Optional AI and channel providers receive the text needed for their job. Server, proxy and provider logs are outside this statement and were not checked. Retention: [architecture.md](architecture.md), section 3. There is no deletion request route.

## Changelog

| Version | Date | Change |
|---|---|---|
| 0.1.0 | 2026-12-03 | Limits, errors and public demo mode updated |
| 0.1.0 | 2026-12-03 | First API reference; the app already existed |

## How this was checked

We read every route. We also called public handlers directly in a throwaway data folder. Staff routes need a web request cookie, so they were read but not called. No web server was started for this document.
