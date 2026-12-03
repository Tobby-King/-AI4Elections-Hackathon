# Tabbat threat model (STRIDE)

Scope: the prototype in this repository. Assets: issuer signing keys, the public registry, the fact-check archive, the review queue, and voters' trust in Tabbat's answers.

| # | Threat | STRIDE | Control in the prototype | Production step |
|---|---|---|---|---|
| 1 | Spoofed issuer: attacker writes "INEC notice: …" | Spoofing | Only an exact fingerprint match to an Ed25519-signed entry yields "verified". Unsigned messages that name an issuer are labelled "claims to be from INEC, no matching signature". | — |
| 2 | Lookalike issuer names (lNEC, I.N.E.C, Cyrillic letters) | Spoofing | Confusable folding (`skeleton()` in `src/lib/normalize.ts`) for issuer-claim detection; issuers are registered by the operator, never self-named. | Reserve lookalike names at onboarding. |
| 3 | Forged check code (TB-XXXX) on a fake message | Spoofing | Codes resolve only through the registry. Unknown codes get an explicit warning; a real code on altered text returns "altered" with the diff. | — |
| 4 | Altered genuine notice (date, place, number, negation) | Tampering | MinHash near-duplicate search plus word diff; 100% detection, 0 false "verified" on 120 scripted tamperings (`npm run eval`). | Extend tamper generator with real-world edit patterns. |
| 5 | Replay of an old genuine notice | Tampering / Repudiation | Validity windows, supersede links and revocations in the chain; outdated notices link the current one. | — |
| 6 | Registry tampering (database edit) | Tampering | Each entry signs and hashes its predecessor; `/registry` recomputes hashes, links, fingerprints and signatures in the browser; tamper simulation shows detection. | Publish head hash to independent mirrors on a schedule. |
| 7 | Stolen issuer key | Elevation / Spoofing | Operator-signed key rotation and revocation; messages signed by a revoked key show as withdrawn. Private keys stored apart from public state (`data/keys.json`, mode 600). | HSM or hardware security keys; out-of-band confirmation for key events; two-person rule. |
| 8 | Issuer denies sending a notice | Repudiation | Signatures and timestamps on an append-only chain. | — |
| 9 | Leak of voter identity | Information disclosure | No phone numbers, names, chat IDs or IP addresses stored. Queue text is redacted (phones, emails, handles, 11-digit numbers) before storage and deleted after `TABBAT_RETENTION_DAYS`. Rate limiter keys are salted hashes held in memory. Aggregates under 5 are suppressed. | DPIA under the Nigeria Data Protection Act 2023. |
| 10 | Denial of service on the verify channel | Denial of service | Token-bucket rate limits per client on every public endpoint; request size limit; USSD/SMS replies fail closed with a short message. | CDN and autoscaling; SMS provider throttling. |
| 11 | Queue flooding or misuse to target opponents | Tampering / DoS | Copies cluster into one ticket; triage scores claims, never people; trend alerts track claims, not accounts; every verdict is logged with the reviewer ID; dismissals are logged. | Reviewer rotation, second-review for high-reach verdicts. |
| 12 | Partisan or mistaken verdict | Elevation | Only humans publish verdicts; ratings include "missing context"; audit log; AI drafts use only signed evidence. | Published editorial policy; appeals route. |
| 13 | Prompt injection through rumour text into the drafting model | Tampering | Drafts are never published without human approval; the model is told to use only supplied evidence; output parsed as JSON and length-limited; template fallback. | Red-team set of injection rumours in the eval. |
| 14 | Session theft for consoles | Spoofing | HMAC-signed, HttpOnly, SameSite=Strict cookies with 8-hour expiry; constant-time comparisons. | Per-person accounts with MFA; demo passcode removed. |
| 15 | Bot replies amplifying a rumour | Information disclosure | Public replies contain only proof or "sent to fact-checkers", never "false" without an approved verdict. | — |
