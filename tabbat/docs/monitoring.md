# Monitoring: scope, safety and live search

Monitoring follows false claims about **how voting works**: polling places, voting dates, voter cards and voting rules. It is nonpartisan. It is not a campaign tool.

## What it does by default

- Uses **invented sample data only**. Links use `.example` addresses.
- Makes **no outside request**: not when someone presses the search button, adds a watchlist or pastes a post, and not for pictures or alerts. `tests/monitor.test.ts` pretends every service is configured, blocks the network, and fails if one request is attempted.
- A person must approve every draft. An unproven draft cannot be published as false.

This covers Monitoring only. Optional AI drafting sends the claim text to the AI service if an operator adds a key for it.

## Limits on use

- Watchlists that mention a campaign, party, candidate or asking for votes are refused. So are such drafting instructions.
- Every watchlist needs a voting word (for example *polling unit* or *PVC*), and a post is kept only if it mentions voting.
- It tracks claims, not people. No name, handle, photo or follower count is stored, there is no list of accounts, and the spread map does not link a person across platforms.
- Post text is partly redacted before it is saved. Titles are not redacted.
- Posts are deleted after 30 days (`MONITOR_RETENTION_DAYS`), checked when collection runs. **Saved pictures are not deleted.** A rumour with an approved draft stays.
- Public demo mode closes Monitoring.

A word list cannot recognise every politician's name. Staff must still use judgement, and changes to watchlists are in the audit log. Post text can itself mention a person. Post links can lead to a person's account.

## Live search (off)

Code exists to search news feeds, X, Telegram and websites. It runs only if an operator sets `MONITOR_LIVE_SEARCH=true`. **Do not set it for the hackathon.** Risks before anyone does:

| Risk | Needed first |
|---|---|
| Hackathon rules allow only synthetic, public or authorised data and no scraping of personal data | Written permission from the organisers |
| Platform terms may forbid automated collection | Legal check of each source |
| Posts contain personal data even without account fields; page pictures may show names | Data protection assessment (Nigeria Data Protection Act 2023) |
| Wrong or biased flags could harm real speech | Human review and an appeal route |
| A search could be used to follow opponents | Independent oversight of watchlists and the audit log |
