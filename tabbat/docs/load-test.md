# Load test

We sent many made-up messages to one copy of Tabbat and timed the answers. All numbers here are in [load-test.json](load-test.json).

**Result:** Tabbat handled every request without errors, even with 100 at once. It is ready for a demo, not for a national election.

## 11 December 2026: local build again, and the live demo

Two runs on the same day. Numbers for both are in [load-test-2026-12-11.json](load-test-2026-12-11.json).

### A. Full test on a local production build

- Code: `main` at `04e9153` plus the onboarding branch. That branch does not change how messages are checked or saved.
- Same laptop as before: Apple M1, 8 cores, 16 GB, Node 22.23.2. Load average 4.1 to 4.7 (quieter than on 9 December, so these numbers are not a fair before-and-after with that run).
- Same script and settings: `scripts/load-test.mts`, 600 requests per row, 2,250 new messages.

| Requests at once | Known checks a second | 95% within | Home page a second | 95% within | Errors |
|---:|---:|---:|---:|---:|---:|
| 1 | 714 | 2.4 ms | 294.1 | 4.5 ms | 0 |
| 10 | 934.1 | 18.2 ms | 408 | 29.3 ms | 0 |
| 50 | 1,011 | 52.8 ms | 416.6 | 146.3 ms | 0 |
| 100 | 1,048.7 | 97.3 ms | 401 | 1,199.2 ms | 0 |

| New messages so far | Answers a second | Half within | 95% within |
|---:|---:|---:|---:|
| 250 | 468.9 | 18.6 ms | 37.9 ms |
| 1,000 | 230.7 | 39.7 ms | 76.7 ms |
| 2,250 | 119.4 | 74.9 ms | 149.6 ms |

- No errors in any row. The rate limiter gave the same answers as before (60 answered, 140 told to wait).
- **Still slows down as the review list grows**, as before: each new message is compared with every open message.
- **Memory peaked at 501.7 MB**, above the 472.7 MB we saw on 3 December. A 2 GB server still has room, but the "2 GB is enough" guess in [growth-cost-pilot.md](growth-cost-pilot.md) has less margin than we said.

### B. Polite test of the live demo on Railway

`https://tabbat-production.up.railway.app`, the public demo that deploys from `main`. We ran this once, on purpose small, so judges using the demo were not slowed down.

- Script: `scripts/load-test-live.mts`. It has hard caps in the code: at most 20 requests a second, 30 seconds, 20 in flight.
- Mix per second: 18 page loads (`/`, `/check`, `/registry`, `/transparency`), 1 health check, 1 check of a notice already in the registry. The checks add no review items and nothing to the registry. They did add 30 to the public check counters.
- From the same laptop, over an ordinary internet connection, so the times include the internet and Railway's proxy. We do not know the size of Railway's machine.

| Where | Requests | OK | Half within | 95% within | 99% within | Slowest | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| Railway demo, all | 600 | 600 | 198.3 ms | 405.6 ms | 542.1 ms | 756 ms | 0 |
| Railway demo, checks only | 30 | 30 | 192 ms | 493.8 ms | 507.8 ms | 507.8 ms | 0 |
| Same script, local build | 600 | 600 | 6.6 ms | 20.6 ms | 27.4 ms | 60.6 ms | 0 |

What this shows, and what it does not:

- The live demo answered every request at 20 a second, with no errors and nothing told to wait. Most of the time is the network.
- **20 a second is not a capacity figure.** We did not push the live demo to its limit, and will not: it is shared with judges.
- One client, one place. Not tested: many places at once, phones, slow networks.

## SQLite store: before and after (9 December 2026)

We moved the data from one JSON file to SQLite (a small database in one file, built into Node). We ran the same test on both, twice each, on the same day.

- **Before:** commit `cd7f94f`. One JSON file, `state.json`, written again in full on every save.
- **After:** commit `a8b2dd6`. SQLite in WAL mode ("write-ahead log": new changes go to a side file first, so reading never waits). A save writes only the rows that changed.
- Laptop: Apple M1, 8 cores, 16 GB memory, macOS (Darwin 25.5.0), Node 22.23.2. Production build of a scratch copy, run on this computer only.
- **The laptop was busy** with other work. Its load average was between 9 and 25. Small differences are noise.
- Each cell shows **run 1 / run 2**. Runs went in this order: before 1, after 1, before 2, after 2.
- 600 requests per row, except the "new rumours" table, where each row is 250 new messages, 10 at once.

### Checking messages Tabbat already knows

| Requests at once | Answers per second, before | after | 95% within (ms), before | after | Errors, before | after |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 581.9 / 414.4 | 766 / 580.7 | 2.7 / 3.8 | 2.1 / 3.5 | 0 | 0 |
| 5 | 760.6 / 555.4 | 890.3 / 802.1 | 12.2 / 16.8 | 10.7 / 12 | 0 | 0 |
| 10 | 740.8 / 625 | 911.9 / 675.2 | 22.8 / 27.3 | 18.3 / 32.9 | 0 | 0 |
| 25 | 769.6 / 537.4 | 862.2 / 678.1 | 37 / 65.7 | 51.4 / 95.3 | 0 | 0 |
| 50 | 638.5 / 320.9 | 1,003 / 884.4 | 104.5 / 331.7 | 55.6 / 72.8 | 0 | 0 |
| 100 | 296.7 / 231.5 | 1,047.9 / 864.8 | 445.4 / 2,415.5 | 108 / 160.9 | 0 | 0 |

With 50 or 100 at once, SQLite answered about 1.6 to 3.7 times as many checks a second, and the slowest answers were much faster. With 25 at once, the 95% time was worse after, in both runs.

### Opening the home page

Both runs asked for `/`, which is now the home page. The checker moved to `/check`, and the script now asks for `/check`.

| Requests at once | Pages per second, before | after | 95% within (ms), before | after | Errors, before | after |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 90.9 / 150.2 | 128.4 / 149.7 | 22.6 / 9.6 | 11.1 / 8.6 | 0 | 0 |
| 5 | 85.4 / 185.8 | 132.4 / 177.8 | 115.1 / 30.7 | 66.5 / 36 | 0 | 0 |
| 10 | 169.6 / 202 | 169.5 / 190.8 | 74.8 / 52.1 | 66.8 / 62.3 | 0 | 0 |
| 25 | 207 / 204.3 | 93.9 / 190 | 127 / 139.7 | 482.4 / 174.5 | 0 | 0 |
| 50 | 97.5 / 209.3 | 124.9 / 183.6 | 775.4 / 260.9 | 503.1 / 385 | 0 | 0 |
| 100 | 191 / 176.9 | 143.6 / 195.3 | 2,502.9 / 2,704.2 | 3,462.1 / 2,490 | 0 | 0 |

No clear change. The page does not save anything, so this was expected. The busy laptop explains the jumps.

### Many new rumours

Each message was new, so each one became a ticket and was saved.

| New messages so far | Answers per second, before | after | Half within (ms), before | after | 95% within (ms), before | after | Errors, before | after |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 250 | 168.8 / 273 | 383.2 / 488 | 51.5 / 33.1 | 22.7 / 17.5 | 117 / 65.2 | 46.3 / 36.3 | 0 | 0 |
| 500 | 195.2 / 146.3 | 244.4 / 323.7 | 45.1 / 56.1 | 35.4 / 26.7 | 88.2 / 125.5 | 73.2 / 53 | 0 | 0 |
| 750 | 164.6 / 136.4 | 202.4 / 226.3 | 56.5 / 67.5 | 44.2 / 30.6 | 99 / 137.3 | 84.9 / 100.9 | 0 | 0 |
| 1,000 | 139.1 / 119.1 | 197.2 / 235.9 | 64.2 / 78.1 | 45.8 / 38.3 | 126.6 / 148.6 | 87.2 / 77 | 0 | 0 |
| 1,250 | 57.6 / 106.3 | 172.8 / 162.5 | 149.1 / 84.3 | 52.7 / 53.6 | 364.6 / 168.6 | 99.3 / 104.9 | 0 | 0 |
| 1,500 | 80.9 / 86.7 | 148.7 / 141.1 | 99.6 / 99.2 | 61.1 / 61 | 209.5 / 216.4 | 117.6 / 119.5 | 0 | 0 |
| 1,750 | 87.1 / 73.6 | 115.2 / 147.9 | 102.1 / 123.5 | 74.6 / 59.6 | 204.1 / 243.5 | 152.7 / 118.8 | 0 | 0 |
| 2,000 | 81.4 / 65.1 | 122.5 / 114.8 | 112.5 / 135.2 | 72.6 / 77.2 | 225.3 / 268.7 | 145.5 / 145.3 | 0 | 0 |
| 2,250 | 75.3 / 68.4 | 89.2 / 109.5 | 118.2 / 129 | 92.8 / 81.3 | 236.8 / 253.5 | 202 / 163.4 | 0 | 0 |

- SQLite was faster in every row of both runs: about 1.2 to 3 times as many answers a second.
- **It still slows down as the list grows.** Each new message is still compared with every open message. SQLite does not fix that part.
- Known messages checked after this (10 at once): before 143.4 / 126.4 a second, after 196.3 / 97.5. Mixed: run 2 after was slower.

### Size on disk and memory

- With 2,000 review messages, `state.json` was 1,331,292 bytes.
- After, `state.db` was about 1.27 MB. Its side file (`state.db-wal`) grows to about 4 MB and is then reused, so together they were 5,426,752 bytes. The app empties the side file once an hour.
- Memory at the end: before 244.9 / 188.3 MB, after 236.7 / 180.1 MB. No clear change.
- The rate limiter gave the same answers before and after (60 answered, 140 told to wait).

### Moving old data

We started the SQLite build on the JSON folder left by a "before" run (2,000 review messages, 15 registry entries). It moved the data on the first start. All 2,000 review messages and 15 registry entries were in SQLite. The old files were kept, unchanged, in a `json-backup-<time>` folder.

## Older run: 3 December 2026 (JSON store)

The sections below are from an earlier run, before the SQLite store. They are kept for comparison.

### How to read these numbers

- The test ran on 3 December 2026 on one laptop: Apple M1, 8 cores, 16 GB memory, Node 22.23.2.
- Other people's work was running on the same laptop. Times are a **rough floor**: a quiet machine should do better.
- There was no internet, no phone network and no web proxy in the test. A real user would wait longer.
- It tested a production build of a scratch copy, taken while other fixes were still being made. Run it again on the final code.
- "Half within" means half of the answers came back within that time. "95%" and "99%" work the same way.
- 1,000 ms is one second.

### Checking messages Tabbat already knows

Signed notices, check codes, changed notices and known rumours. 600 requests per row.

| Requests at once | Answers per second | Half within | 95% within | 99% within | Errors |
|---:|---:|---:|---:|---:|---:|
| 1 | 421.5 | 2.1 ms | 4.3 ms | 6.5 ms | 0 |
| 5 | 493.3 | 8.4 ms | 20.5 ms | 25.1 ms | 0 |
| 10 | 680.1 | 13.2 ms | 26.6 ms | 32.5 ms | 0 |
| 25 | 557 | 36.6 ms | 97.1 ms | 106.1 ms | 0 |
| 50 | 771.6 | 61.4 ms | 86.2 ms | 121.6 ms | 0 |
| 100 | 876.4 | 110.6 ms | 122.1 ms | 125.8 ms | 0 |

### Opening the check page

600 requests per row. This ran on 3 December 2026, when the checker was the first page at `/`. It now lives at `/check`, and the script asks for `/check`.

| Requests at once | Pages per second | Half within | 95% within | 99% within | Errors |
|---:|---:|---:|---:|---:|---:|
| 1 | 179.9 | 4.4 ms | 12 ms | 18.1 ms | 0 |
| 5 | 305.8 | 15.3 ms | 25.3 ms | 30.5 ms | 0 |
| 10 | 281.1 | 29.7 ms | 52.2 ms | 163.1 ms | 0 |
| 25 | 208.8 | 81.6 ms | 287.9 ms | 383.5 ms | 0 |
| 50 | 330.3 | 128.4 ms | 246.6 ms | 884.8 ms | 0 |
| 100 | 394.9 | 161.6 ms | 1,181.2 ms | 1,495 ms | 0 |

### Many new rumours: the weak spot

Each message was new, so each one became a ticket. 10 requests at once. Each row is 250 messages.

| New messages so far | Answers per second | Half within | 95% within | 99% within | Data file | Errors |
|---:|---:|---:|---:|---:|---:|---:|
| 250 | 85.8 | 97.6 ms | 249.9 ms | 305.5 ms | 185,973 bytes | 0 |
| 500 | 36.4 | 252.2 ms | 459 ms | 591 ms | 349,169 bytes | 0 |
| 1,000 | 15.6 | 537.6 ms | 1,170 ms | 1,474.3 ms | 675,329 bytes | 0 |
| 1,500 | 11.1 | 831.6 ms | 1,579.9 ms | 1,702.7 ms | 1,001,846 bytes | 0 |
| 2,000 | 8.8 | 1,068 ms | 2,009.1 ms | 2,254.6 ms | 1,328,191 bytes | 0 |
| 2,250 | 7.9 | 1,180.6 ms | 2,273.8 ms | 2,466.8 ms | 1,328,217 bytes | 0 |

Why it slows down:

1. Each new message is compared with every open message, one by one.
2. The whole data file was written again for every check, and twice for each new message. Nothing else ran during a write. (The SQLite store, above, writes only what changed.)

The slow part also affects easy checks. With the full list, known messages took 69.4 ms for half and 145.5 ms for 95% (10 at once). Before, it was 13.2 ms and 26.6 ms.

**The list stops at 2,000 messages.** After that, every new message pushes out an old one. Handled messages go first, then the ones with the lowest risk. This protects the disk, but a flood can remove real messages. The file did not grow after 2,000.

Each new message added about 653 bytes: (1,328,191 − 22,602) ÷ 2,000.

### Memory

- Start: 167 MB. After the pages and checks: 470.2 MB. Highest reading: 472.7 MB. End: 437.2 MB.
- It rose and then went up and down. This run was too short to prove there is no slow memory leak.

### Rate limiter

The limiter allows 60 checks a minute, then says "please wait". We sent 200 checks very fast.

| Test | Answered | Told to wait |
|---|---:|---:|
| One address | 60 | 140 |
| A different address for every check, with a trusted proxy set | 200 | 0 |
| A different pretend address for every check, normal settings | 60 | 140 |

- Pretending to be someone else does not beat the limiter. It did not work in the third test.
- With normal settings **everyone shares one limit of 60 a minute**. That is fine for a laptop. A public server must set `TABBAT_TRUSTED_PROXY_HOPS` (`docker-compose.yml` sets it to 1).
- An SMS or USSD company sends all its users from a few addresses. They would share one limit. This needs its own limit before a phone pilot.
- The speed tests above used a different address for each request, so the limiter did not hold them back.

## Not tested

Phones, slow networks, heavy load over HTTPS (only the polite 20-a-second run above), the AI model, voices, WhatsApp, Telegram, sign-in, live monitoring, two servers together, power loss, a full disk, or runs longer than a few minutes.

## Run it again

The script refuses any address that is not this computer. Use a production build in a scratch copy, never the repository folder.

```bash
# In the scratch copy, after npm run build. Two servers, two ports.
TABBAT_TRUSTED_PROXY_HOPS=1 TABBAT_DATA_DIR=$PWD/d1 PORT=3321 HOSTNAME=127.0.0.1 node .next/standalone/server.js
TABBAT_DATA_DIR=$PWD/d2 PORT=3322 HOSTNAME=127.0.0.1 node .next/standalone/server.js

# PID is the process number of the first server.
npx tsx scripts/load-test.mts --url http://127.0.0.1:3321 --limit-url http://127.0.0.1:3322 --pid PID --data-dir /full/path/to/d1 --out run.json
```

The polite test of a deployed copy (hard caps: 20 a second, 30 seconds):

```bash
npx tsx scripts/load-test-live.mts --url https://your-copy.example --out live.json
```

The script writes one run. For the before-and-after table, we ran it on a build of each commit, with new, empty data folders each time, and put the four runs together in `load-test.json` by hand.
