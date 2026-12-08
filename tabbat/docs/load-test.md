# Load test

We sent many made-up messages to one copy of Tabbat and timed the answers. All numbers here are in [load-test.json](load-test.json).

**Result:** Tabbat handled every request without errors, even with 100 at once. It got much slower as the list of unreviewed messages grew. It is ready for a demo, not for a national election.

## How to read these numbers

- The test ran on 3 December 2026 on one laptop: Apple M1, 8 cores, 16 GB memory, Node 22.23.2.
- Other people's work was running on the same laptop. Times are a **rough floor**: a quiet machine should do better.
- There was no internet, no phone network and no web proxy in the test. A real user would wait longer.
- It tested a production build of a scratch copy, taken while other fixes were still being made. Run it again on the final code.
- "Half within" means half of the answers came back within that time. "95%" and "99%" work the same way.
- 1,000 ms is one second.

## Checking messages Tabbat already knows

Signed notices, check codes, changed notices and known rumours. 600 requests per row.

| Requests at once | Answers per second | Half within | 95% within | 99% within | Errors |
|---:|---:|---:|---:|---:|---:|
| 1 | 421.5 | 2.1 ms | 4.3 ms | 6.5 ms | 0 |
| 5 | 493.3 | 8.4 ms | 20.5 ms | 25.1 ms | 0 |
| 10 | 680.1 | 13.2 ms | 26.6 ms | 32.5 ms | 0 |
| 25 | 557 | 36.6 ms | 97.1 ms | 106.1 ms | 0 |
| 50 | 771.6 | 61.4 ms | 86.2 ms | 121.6 ms | 0 |
| 100 | 876.4 | 110.6 ms | 122.1 ms | 125.8 ms | 0 |

## Opening the check page

600 requests per row. This ran on 3 December 2026, when the checker was the first page at `/`. It now lives at `/check`, and the script asks for `/check`.

| Requests at once | Pages per second | Half within | 95% within | 99% within | Errors |
|---:|---:|---:|---:|---:|---:|
| 1 | 179.9 | 4.4 ms | 12 ms | 18.1 ms | 0 |
| 5 | 305.8 | 15.3 ms | 25.3 ms | 30.5 ms | 0 |
| 10 | 281.1 | 29.7 ms | 52.2 ms | 163.1 ms | 0 |
| 25 | 208.8 | 81.6 ms | 287.9 ms | 383.5 ms | 0 |
| 50 | 330.3 | 128.4 ms | 246.6 ms | 884.8 ms | 0 |
| 100 | 394.9 | 161.6 ms | 1,181.2 ms | 1,495 ms | 0 |

## Many new rumours: the weak spot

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
2. The whole data file is written again for every check, and twice for each new message. Nothing else runs during a write.

The slow part also affects easy checks. With the full list, known messages took 69.4 ms for half and 145.5 ms for 95% (10 at once). Before, it was 13.2 ms and 26.6 ms.

**The list stops at 2,000 messages.** After that, every new message pushes out an old one. Handled messages go first, then the ones with the lowest risk. This protects the disk, but a flood can remove real messages. The file did not grow after 2,000.

Each new message added about 653 bytes: (1,328,191 − 22,602) ÷ 2,000.

## Memory

- Start: 167 MB. After the pages and checks: 470.2 MB. Highest reading: 472.7 MB. End: 437.2 MB.
- It rose and then went up and down. This run was too short to prove there is no slow memory leak.

## Rate limiter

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

Phones, slow networks, HTTPS, the AI model, voices, WhatsApp, Telegram, sign-in, live monitoring, two servers together, power loss, a full disk, or runs longer than a few minutes.

## Run it again

The script refuses any address that is not this computer. Use a production build in a scratch copy, never the repository folder.

```bash
# In the scratch copy, after npm run build. Two servers, two ports.
TABBAT_TRUSTED_PROXY_HOPS=1 TABBAT_DATA_DIR=$PWD/d1 PORT=3321 HOSTNAME=127.0.0.1 node .next/standalone/server.js
TABBAT_DATA_DIR=$PWD/d2 PORT=3322 HOSTNAME=127.0.0.1 node .next/standalone/server.js

# PID is the process number of the first server.
npx tsx scripts/load-test.mts --url http://127.0.0.1:3321 --limit-url http://127.0.0.1:3322 --pid PID --data-dir /full/path/to/d1 --out docs/load-test.json
```
