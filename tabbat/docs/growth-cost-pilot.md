# Growth, cost and pilot plan

This is a plan. Nothing here has been bought, agreed or started. No partner has signed up. Tabbat has no link to INEC.

## 1. Database plan

### Today

The public data is in one SQLite file, `state.db`. Keys are in a second file, `keys.db`. SQLite is a small database kept in a file. It is built into Node 22.13 and newer, so there is nothing to install. Monitoring still has its own JSON file. See `src/lib/store.ts`, `src/lib/doc-file.ts` and `src/lib/monitor/store.ts`.

| Good | Problem |
|---|---|
| Nothing to install | One server only. A second server would have its own copy of the data in memory |
| A save writes only the rows that changed, in one step (a transaction) | All data is still loaded into memory at start |
| WAL mode: reading never waits for a save | New messages are still compared with every open message |
| Several processes can save to the same file without losing rows (tested) | Plain settings and totals: the last save wins |
| Lists have limits | 2,000 review messages at most, then some are dropped |
| Private keys are in a separate file, encrypted at rest (AES-256-GCM) | The encryption key lives on the same server. There is no key rotation or key service (KMS) yet |
| Old `state.json` and `keys.json` are moved in once, and kept as a backup | |

In our test, with 10 new messages at once and 2,000 already waiting, half the answers came within about 73 to 77 ms with SQLite, against 113 to 135 ms with the old JSON file (two runs each). See [load-test.md](load-test.md).

### Move to PostgreSQL

| Now | New table | Why |
|---|---|---|
| `registry` | `registry_entries`, unique order number, unique hash | Nobody may edit or delete. The app gets add-only permission |
| `factChecks` | `fact_checks`, `fact_check_wordings` | Find wordings by language |
| `queue` | `review_items`, `sightings` | Search by status, risk and date |
| `xPosts` | `social_posts` | Simulated posts |
| `audit` | `audit_events`, add-only | Staff actions must never be lost |
| `metrics` | `daily_counts` | Add 1, instead of writing a whole file |
| `monitor.json` | five tables: watchlists, findings, rumours, alerts, runs | Keep staff data apart from public data |
| `keys.db` | **not in the database** | Use a key service or hardware key |
| Rate limits and open sign-ins (in memory) | Shared store with expiry | Needed for more than one server |

Two rules:

- Adding to the registry must be done one at a time, with a lock. Two entries must never follow the same entry.
- A list of similar messages must be found by index, not by comparing with all of them.

**This is more than a swap.** The code changes lists in memory and calls `save()`, which does not wait. Most functions in `src/lib/tabbat.ts` must change to wait for a database.

Order of work:

1. Add a storage layer and tests, with the SQLite store still behind it.
2. Move fact-checks, review items and counts.
3. Move the registry. Check that every hash matches before and after.
4. Move the keys out of the server.
5. Run the load test again. Try restoring a backup. Only then add a second server.

The SQLite store already writes one row per item, with one transaction per save. Each list maps to one table above, so moving the rows is a copy, not a redesign.

### First step done: copying the data out (11 December 2026)

We did not build a PostgreSQL storage adapter. The store is synchronous: the app changes lists in memory and calls `save()` without waiting. A PostgreSQL client always waits. Doing it properly means changing most of `src/lib/tabbat.ts`, which is more than the 4 hours we had, and a half-done version would put the live demo at risk. What we built instead is the data copy, step 3 above, with tests:

- `scripts/export-sql.mts` reads `state.db` and writes plain SQL, one table per list: `registry_entries`, `fact_checks`, `review_items`, `social_posts`, `audit_events`, `counts`. It checks the registry chain first and refuses a broken one. **It never exports `keys.db`.**
- Registry entries keep their body as the exact JSON text, so every hash and signature can be checked again after the move.
- The two rules above are enforced by the database, not by trust: `prev_hash` is `UNIQUE`, so two entries can never follow the same entry; on PostgreSQL a trigger refuses any `UPDATE` or `DELETE` of `registry_entries` and `audit_events`.
- Tests (`tests/sql-export.test.ts`, run in CI with SQLite as the stand-in): every row arrives, the registry re-verifies hash for hash, a forked entry is refused, quotes in messages cannot break out of the SQL, no key material is in the file.
- **Tried once on a real PostgreSQL 16.14** on a laptop (not in CI): loaded a 15-entry registry, 8 fact-checks and 2 review items; read the registry back and re-verified the whole chain (same head hash); `UPDATE` and `DELETE` were refused by the trigger; a second entry with the same `prev_hash` was refused by the unique constraint.

Still to do, in order: a storage layer that waits for the database (step 1), the move of the matcher to an index (so a second server helps), and keys in a key service. Until then **Tabbat runs on one server with SQLite**, and the cost tables below are for after that work.

### Cost of the PostgreSQL setup (estimate)

**These are estimates, not quotes.** Nothing has been bought.

- **Prices:** AWS on-demand prices for **Africa (Cape Town), `af-south-1`**, in US dollars before tax. We read them on **9 December 2026** from AWS's public price list files. Those files were published on 8 December 2026 (database and servers), 25 November 2026 (load balancer) and 19 November 2026 (data out). **Check them again before any decision.** Prices change.
- **Why Cape Town:** it is the only full AWS region in Africa. A European region may be cheaper or closer by network; we did not compare. There is an AWS Local Zone in Lagos, but we did not check whether it offers a managed database. Where the data may be kept must also be checked under the Nigeria Data Protection Act 2023.
- **Hours:** 730 a month. No discounts for paying ahead (reserved or savings plans); those would lower the cost.
- **Server sizes are guesses.** We have not load-tested PostgreSQL or more than one server. The matcher must first find similar messages by index (see the rules above), or more servers will not help.
- **Not included:** SMS, USSD, WhatsApp, AI, monitoring tools, domain, staff, security tests, legal advice, tax. People will likely cost the most.

| Price | Amount | Source |
|---|---|---|
| App server `t4g.medium` (2 CPUs, 4 GB) | $0.0434 an hour | [EC2 prices](https://aws.amazon.com/ec2/pricing/on-demand/) |
| App server `m7g.large` (2 CPUs, 8 GB) | $0.108 an hour | same |
| PostgreSQL `db.t4g.medium` (2 CPUs, 4 GB), with a standby copy in a second data centre (Multi-AZ) | $0.164 an hour | [RDS for PostgreSQL prices](https://aws.amazon.com/rds/postgresql/pricing/) |
| PostgreSQL `db.m6g.xlarge` (4 CPUs, 16 GB), Multi-AZ | $0.834 an hour | same |
| Database disk (gp3), Multi-AZ | $0.302 per GB a month | same |
| Extra backup space (beyond the free amount) | $0.113 per GB a month | same |
| Load balancer (spreads visitors across servers) | $0.03 an hour, plus $0.0095 per capacity unit an hour | [Load balancer prices](https://aws.amazon.com/elasticloadbalancing/pricing/) |
| Data sent to the internet | First 100 GB a month free (all regions together). Then $0.154 per GB for the first 10 TB | [Data transfer prices](https://aws.amazon.com/ec2/pricing/on-demand/#Data_Transfer) |

The machine-readable files we read: `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<AmazonRDS, AmazonEC2, AWSELB or AWSDataTransfer>/current/af-south-1/index.json`.

**Pilot on PostgreSQL, one month**

| Item | Sum | Cost |
|---|---|---:|
| 2 app servers `t4g.medium` | 2 × 0.0434 × 730 | $63.36 |
| PostgreSQL `db.t4g.medium`, Multi-AZ | 0.164 × 730 | $119.72 |
| Database disk, 50 GB | 50 × 0.302 | $15.10 |
| Extra backups, we guess 50 GB | 50 × 0.113 | $5.65 |
| Load balancer, we guess 1 capacity unit on average | 0.03 × 730 + 0.0095 × 730 | $28.84 |
| Data out, we guess 200 GB | (200 − 100) × 0.154 | $15.40 |
| **Total** | | **$248.07** |

**National election month, one month**

| Item | Sum | Cost |
|---|---|---:|
| 4 app servers `m7g.large` | 4 × 0.108 × 730 | $315.36 |
| PostgreSQL `db.m6g.xlarge`, Multi-AZ | 0.834 × 730 | $608.82 |
| Database disk, 200 GB | 200 × 0.302 | $60.40 |
| Extra backups, we guess 400 GB | 400 × 0.113 | $45.20 |
| Load balancer, we guess 10 capacity units on average | 0.03 × 730 + 10 × 0.0095 × 730 | $91.25 |
| Data out, we guess 2 TB (2,048 GB) | (2,048 − 100) × 0.154 | $299.99 |
| **Total** | | **$1,421.02** |

How we sized the disk: one review message took about 650 bytes in the load test. A million messages, with indexes and room to grow, fit in a few GB. 200 GB leaves a wide margin. Outside the election weeks, the national setup can shrink back to the pilot size.

For comparison, the SQLite setup today needs one server. One `t4g.large` (2 CPUs, 8 GB, $0.0867 an hour) with a 50 GB disk ($0.1047 per GB a month) in Cape Town is about 0.0867 × 730 + 50 × 0.1047 = **$68.53** a month.

## 2. Cost estimate

**All totals are estimates.** Prices are from public pages opened on **3 December 2026**. They are in US dollars before tax. No exchange rate is used.

### Prices we found

| Item | Price | Source |
|---|---|---|
| Server, 2 GB memory | $12 a month | [AWS Lightsail](https://aws.amazon.com/lightsail/pricing/) |
| Server, 8 GB memory, 160 GB disk | $44 a month | same |
| Managed database, 2 GB, encrypted | $30 a month ($60 with a standby copy) | same |
| Backup copies | $0.05 per GB a month | same |
| Database can be PostgreSQL | yes | [AWS guide](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-databases.html) |
| Server locations | No African location listed | [AWS regions](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html) |
| SMS to Nigeria | $0.3868 per part | [Twilio](https://www.twilio.com/en-us/sms/pricing/ng) |
| SMS part size | 67 characters in a long message with emoji or special letters | [Twilio](https://www.twilio.com/docs/glossary/what-sms-character-limit) |
| WhatsApp replies | First 1,000 a month per number free, then charged | [Meta](https://developers.facebook.com/docs/whatsapp/pricing) |
| Optional AI drafts (Claude Opus 5.5) | $4 per million tokens in, $20 out | [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) |

Not found: Africa's Talking prices for Nigeria (its pages refused our request), the WhatsApp price after 1,000 replies, and domain, USSD code and staff costs. Ask for written quotes.

The app used at most 472.7 MB in our test. That is why we guess 2 GB is enough for a demo without the AI model.

### Public demo, one month (estimate)

| Item | Sum | Cost |
|---|---|---:|
| Server | | $12 |
| Backups (we guess 20 GB) | 20 × $0.05 | $1 |
| SMS, WhatsApp, AI | off | $0 |
| **Total** | 12 + 1 | **$13** |

### Pilot, one month (estimate, no SMS)

| Item | Sum | Cost |
|---|---|---:|
| Server | | $44 |
| Database with standby copy | | $60 |
| Backups (we guess 160 GB) | 160 × $0.05 | $8 |
| AI drafts, optional. We guess 300 drafts of 1,500 tokens in and 600 out | 300 × (1,500 × $4 + 600 × $20) ÷ 1,000,000 | $5.40 |
| **Total** | 44 + 60 + 8 + 5.40 | **$117.40** |

Not included: fact-checkers, translators, legal advice, security test, domain and tax. **Pay for people will likely be the biggest cost.** We have no figure for it.

### SMS can cost far more than everything else

A check code reply was 459 characters in our run. At 67 characters a part, that is 7 SMS. One reply is 7 × $0.3868 = **$2.71**. So 1,000 replies could cost **$2,707.60**. A local company may charge far less, but we have no quote. Use the web and simulated USSD first. Shorten SMS replies and drop the emoji before any real SMS.

## 3. Pilot plan

**Question:** can people check notices safely, and do fact-checkers answer in time?

### Before we start, all of these

- [ ] At least one real organisation agrees in writing to sign its own notices. **None has so far.**
- [ ] A fact-checking group agrees to run the review desk. **None has so far.**
- [ ] Native speakers check every Pidgin, Hausa, Yorùbá and Igbo answer.
- [ ] Matching meets the target on a new test written by real people. On the third sealed test (AI-written, 11 December 2026) recall was 68.0% with 98.1% precision (2 wrong of 104), up from 15.6% on the previous run, but the 8 original fact-checks are still mostly missed and no test used real messages.
- [ ] Data protection check under the Nigeria Data Protection Act 2023.
- [ ] Organisers' and legal advice on timing close to an election.
- [ ] Outside security test. Personal staff accounts. Keys moved off the server.
- [ ] An editorial policy, an appeal route and a public way to fix mistakes.
- [ ] Backup and restore tried.

### Steps

| Step | Weeks | Who | Stop if |
|---|---|---|---|
| 1. Practice with made-up messages | 2 | Team, 5 to 10 invited testers | Any false "official" answer |
| 2. Small closed pilot, web only | 4 | Up to 50 invited people, 1 signer, 2 or more fact-checkers | Any target below is missed |
| 3. Review | 1 | Team and an outside adviser | People do not agree to go on |

These sizes are our proposal. They are not from a study.

### Targets

| Check | Target | Measured now |
|---|---|---|
| Unsigned message called "official" | 0 | Unrelated messages: 0 of 60. Edited notices: 0 of 4,470, but punctuation gaps remain |
| Wrong fact-check shown | Stop after the first harmful one | 0 wrong in the clean sealed test, which gave only 30 answers for 192 known claims |
| High-risk message seen by a person | Within 2 hours in working hours | Not measured |
| Answers people say they understood | 80% or more, per language | Not measured |
| Site up during working hours | 99% | Not measured |

A person, not Tabbat, decides every verdict. If the pilot stops, unreviewed messages are deleted and a notice stays on the site.

### Who pays later

Not decided. Any funder must be named in public. No party, candidate or campaign may pay for, run or sign anything.

## 4. Adoption path: signing does not wait for INEC

The fair objection: "Tabbat only works if INEC signs, and nobody signs today." The second half is true: **no organisation signs with Tabbat today, and none has agreed to.** The first half is not. Any organisation that voters already listen to can sign its own statements, and a fake that borrows its name is then caught the same way a fake INEC notice is. INEC signing would make Tabbat more useful; it is not needed to start.

**What exists now (11 December 2026):**

- `/onboard` on the site: the whole life of an invented issuer in about ten seconds, open to everyone, also in the public demo. Create the issuer, make a key, register the public key, sign a notice, publish, a voter checks it (and an edited copy and a fake), rotate the key, revoke a stolen key. It runs on a throw-away registry built with the same code as the real one (`src/lib/registry.ts`), so nothing is saved and the public registry does not change. Four invented issuers: a civil-society situation room, a state electoral commission, a newsroom and a nonpartisan polling-unit volunteer network.
- `npm run issuer -- add | rotate | revoke-key | list | sandbox` for the registry operator, then `npm run staff -- add --roles issuer --issuer <id>` for the issuer's staff, who sign on the Issuers page. The code refuses the "party" role.
- Tests: `tests/onboarding.test.ts`.

### Who signs first, and why

| Order | Who | Why they might | What makes it hard |
|---|---|---|---|
| 1 | Civil-society situation rooms and observer groups | Fake statements in their name hurt them on election day. They already publish statements often and quickly | Small teams, busy on the day. Must trust Tabbat's operator |
| 2 | Newsroom fact-check desks | Their corrections are copied and edited. A signed correction is harder to fake | Their own website already carries authority. Signing adds a step |
| 3 | State independent electoral commissions (local council polls) | Smaller, more frequent elections, fewer channels of their own | Government body: slower to decide; procurement and legal review |
| 4 | Nonpartisan polling-unit volunteer networks | Need a way to prove who is and is not their volunteer | Many people; key handling must be simple |
| Later | INEC | The most-impersonated sender | Not in our control. No contact has been made, and none is assumed |

Parties, candidates and campaigns are excluded, whatever they offer.

### What it costs them (our estimate, not measured)

- **Money:** nothing, while the registry is run on a grant or by the team. The running cost is the operator's (section 2: about $13 a month for a demo, about $117 for a one-month pilot without SMS).
- **People:** one named signer and one backup. About **2 hours** of their time to join: a call to check who they are (30 minutes), account set-up (15 minutes), training and a test notice (1 hour). Then about **1 to 2 minutes** for each notice they sign, plus adding the check code to their broadcast.
- **Elapsed time to join:** under a week, mostly waiting for the identity check and their letter. The technical part (`npm run issuer -- add`, then the staff account) takes minutes.
- **Their risk:** a signed mistake is still a mistake with their name on it. They can withdraw a notice at once; the record of it stays public.

These times are guesses. The [user test](kits/user-test.md) (task F2 and F3) is meant to check them with a real fact-checker.

### What Tabbat needs from them

1. A written, non-binding letter of interest (draft in [human-steps.md](human-steps.md)).
2. A named contact, reachable through a phone number or website they already publish, so the operator can check they are who they say.
3. A promise to sign only their own statements, and to add the check code to what they broadcast.
4. A way to report a lost or stolen key the same day, and who may report it.
5. Agreement to the rules: nonpartisan, invented or own data only, humans decide.

### What Tabbat must fix before a real issuer signs

- **Keys.** Today an issuer's private key is kept on the Tabbat server (encrypted at rest), not by the issuer. The sandbox shows the target: the issuer keeps its own key and only the public half is sent. The real path is not built yet.
- **Staff security.** Personal accounts with roles exist. Two-person approval (on by default in production) and an optional TOTP second sign-in factor (`TABBAT_REQUIRE_2FA=true`) were added on 11 December 2026 but have not been tried by a person in a browser yet; that, and each issuer having two signers, is needed before any real issuer signs (see [security-check.md](security-check.md)).
- **Operator trust.** The registry operator's key registers every issuer. A public, signed list of operators and an outside mirror of the registry are needed so one operator cannot quietly add a fake issuer.

### Pilot for the next election cycle (proposal)

Pick one off-cycle election (a governorship or local council poll) rather than a general election.

| When | What | Stop if |
|---|---|---|
| 12 weeks before | Ask 3 to 5 organisations from rows 1 and 2 above. Aim for 2 letters | No letters: report that honestly and do not run the pilot |
| 8 weeks before | Join the issuers (identity check, accounts, training). Run the user test again with their staff | Any issuer cannot sign without help after training |
| 6 to 4 weeks before | Practice: each issuer signs made-up notices; invited testers check them (section 3, step 1) | Any false "official" answer |
| 4 weeks before to 1 week after | Closed pilot: issuers sign real statements of their own; up to 50 invited voters check them (section 3, step 2) | Any target in section 3 missed |
| 2 weeks after | Review with the issuers and an outside adviser. Publish what failed | |

### Risks

| Risk | What we do about it |
|---|---|
| Nobody signs | Start with groups that gain the most (rows 1 and 2). Report "no letters" plainly if that is the result |
| Someone pretends to be an issuer during joining | Identity check through a channel they already publish, never through the request itself |
| A key is lost or stolen | Same-day revocation; everything signed with that key shows as revoked (shown in `/onboard` step 8 and tested) |
| Tabbat holds issuers' keys today | Do not start a real pilot until issuers hold their own keys, or say clearly that the operator holds them |
| Partisan capture | Party role refused in code; any funder named in public |
| Voters do not know what a check code is | Issuers explain it in their own broadcasts; the user test checks whether people understand it |
| Signed but wrong | Signing proves who sent a notice, not that it is true. Say so on every "Official" answer |
| Legal and timing | Nigeria Data Protection Act 2023 check and legal advice before any live pilot (section 3) |
