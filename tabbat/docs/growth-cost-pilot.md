# Growth, cost and pilot plan

This is a plan. Nothing here has been bought, agreed or started. No partner has signed up. Tabbat has no link to INEC.

## 1. Database plan

### Today

Everything public is in one file, `state.json`. Keys are in `keys.json`. Monitoring has its own file. See `src/lib/store.ts` and `src/lib/monitor/store.ts`.

| Good | Problem |
|---|---|
| Nothing to install | One server only. Two would overwrite each other |
| A new file replaces the old one in one step | Every check writes the whole file again |
| Lists have limits | 2,000 review messages at most, then some are dropped |
| Private keys are in a separate file | They are still on the server |

In our test, 10 new messages at once took 97.6 ms (half) with a short list and 1,180.6 ms with a full one. See [load-test.md](load-test.md).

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
| `keys.json` | **not in the database** | Use a key service or hardware key |
| Rate limits and open sign-ins (in memory) | Shared store with expiry | Needed for more than one server |

Two rules:

- Adding to the registry must be done one at a time, with a lock. Two entries must never follow the same entry.
- A list of similar messages must be found by index, not by comparing with all of them.

**This is more than a swap.** The code changes lists in memory and calls `save()`, which does not wait. Most functions in `src/lib/tabbat.ts` must change to wait for a database.

Order of work:

1. Add a storage layer and tests, with the JSON store still behind it.
2. Move fact-checks, review items and counts.
3. Move the registry. Check that every hash matches before and after.
4. Move the keys out of the server.
5. Run the load test again. Try restoring a backup. Only then add a second server.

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
- [ ] Matching meets the target on a new test. Today's recall does not: 7.6%, with 100% precision on only 11 answers.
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
| Wrong fact-check shown | Stop after the first harmful one | 0 wrong in the final test, which gave only 11 answers for 144 known claims |
| High-risk message seen by a person | Within 2 hours in working hours | Not measured |
| Answers people say they understood | 80% or more, per language | Not measured |
| Site up during working hours | 99% | Not measured |

A person, not Tabbat, decides every verdict. If the pilot stops, unreviewed messages are deleted and a notice stays on the site.

### Who pays later

Not decided. Any funder must be named in public. No party, candidate or campaign may pay for, run or sign anything.
