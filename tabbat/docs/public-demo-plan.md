# Public demo plan

**The public demo is online at https://tabbat-production.up.railway.app/check** (team-approved, 9 December 2026). It runs on Railway: see [railway-deploy.md](railway-deploy.md). The team pays for it; the hackathon gives only Azure credits. Any other deployment also costs money. See the estimate in [growth-cost-pilot.md](growth-cost-pilot.md).

## What visitors may do

| Open | Closed |
|---|---|
| Check a message, look up a ticket | Staff sign-in, signing and publishing |
| Try the SMS and USSD simulator | Posting on the simulated feed |
| Read the registry and the results | Monitoring and paid AI. Tabbat's own model and voices are on in the hosted demo (`TABBAT_DEMO_OWN_AI=true`) |

`TABBAT_PUBLIC_DEMO=true` closes the second column. It is on by default in Docker. Staff pages send visitors to `/staff-closed`, and WhatsApp and Telegram are off. `docker-compose.demo.yml` runs the public demo with this forced on; the steps are in [aws-deploy.md](aws-deploy.md#deploy-the-public-demo). We called the sign-in and posting routes directly with it on: both were refused, and checking messages still worked. We did not test Docker. Staff screens are shown in the video and the live demo on our own laptop.

## Rules

- Every page says "Demo. Synthetic data."
- Say plainly: "Not an INEC service. Do not use it for real voting decisions."
- Ask visitors not to paste private details. Their text can be stored as a ticket.
- Delete unreviewed messages after a short time. We suggest `TABBAT_RETENTION_DAYS=2`.
- Never set `MONITOR_LIVE_SEARCH=true`. Never connect real SMS, WhatsApp, X or Telegram.

**Open decision:** the sample notice says voting is on 20 February 2027. **That date is made up and is NOT the real one.** For now the team keeps it, with warnings. Voice of Nigeria reported that INEC moved it to [16 January 2027](https://von.gov.ng/inec-issues-revised-timetable-for-2027-general-election/) (opened 3 December 2026; we did not open INEC's own page). A public page must not show a wrong voting date next to the word "Official". Before opening the site, use a clearly invented election or put this beside the answer: "Demo only. This date is made up. Check with INEC." The app does not show that line yet.

## Steps

| # | Do this | Pass if | Done by |
|---|---|---|---|
| 1 | Team approves address, cost, dates and owner | Written yes | |
| 2 | All tests and a clean build | Tests pass, `/api/health` says ok | |
| 3 | Use an empty data folder, new keys and no AI key | Registry holds demo notices only | |
| 4 | Set the domain and HTTPS. Keep only ports 80 and 443 open. Limit port 22 to the owner | Outside port check is clean | |
| 5 | Keep `TABBAT_PUBLIC_DEMO=true` and `TABBAT_TRUSTED_PROXY_HOPS=1` | Staff sign-in is refused | |
| 6 | Check limits from two networks | Each gets its own limit of 60 a minute | |
| 7 | Add a cost alarm and a daily backup. Restore the backup once | Both work | |
| 8 | Name two people who watch the site | Names and hours filled in | |
| 9 | Open the link to the judges | | |

Docker was not installed on our test laptop, so `docker compose` was **not tested** there. Railway builds a near copy of the image (`tabbat/Dockerfile.railway`) and it runs. Use a machine that has Docker. The full setup is in [aws-deploy.md](aws-deploy.md).

## Switch it off when

- Anything unsigned shows as official.
- Anyone gets into a staff page.
- Private details show on a public page.
- The bill passes the monthly limit. On Railway: an email at $40 and a hard stop at $60 ([railway-deploy.md](railway-deploy.md#cost)). The cost estimate is in [growth-cost-pilot.md](growth-cost-pilot.md).

How: on Railway, remove the app service's deployment (or delete the project); with Docker, `docker compose stop caddy app`. Save the logs. Tell the team. Put up a short notice. Do not restart until two people agree.

## Closing

Planned last day: not set yet. The hosted demo has been running since 9 December 2026; the team sets the last day and writes it here. On that day, delete the server, backups and data, remove the domain record, and check that the bill is zero.

## Team approval

| Name | Decision | Date |
|---|---|---|
| | | |
| | | |
