# Live X bot setup

The simulated feed at `/social` is what the hackathon demo uses. The live connector posts on real X and is **off** until you set `X_LIVE_ENABLED=true`.

## How it behaves
Like Grok: someone replies `@TabbatCheck is this true?` under a post (or mentions it with a message). Tabbat checks the post being replied to and answers in the thread. Unlike Grok, it only ever posts:
- a signed notice, or the changed words of an altered one;
- a published fact-check, with its source;
- otherwise "sent to human fact-checkers" with a ticket.

When a fact-checker approves a verdict, it is posted under every live post that asked.

## Hackathon rules
The rules forbid testing live systems and allow only synthetic data. So by default Tabbat answers **only** mentions from accounts in `X_LIVE_ALLOWED_AUTHOR_IDS`, which should be your team's test accounts posting clearly labelled synthetic messages. Set `X_LIVE_REPLY_SUFFIX=" [Tabbat test]"` to label every reply. Do not set `X_LIVE_OPEN=true` until an authorised pilot.

## Steps
1. Create a bot account (e.g. @TabbatCheck) and mark it as an automated account in its settings.
2. At developer.x.com create a project and app. Reading mentions needs a paid API tier (Basic or above); the free tier cannot read mentions.
3. App settings → User authentication: **Read and write**. Generate the **API key and secret** and, for the bot account, the **Access token and secret** (OAuth 1.0a).
4. Find the bot's numeric user id (`GET /2/users/me` with those credentials) and your test accounts' ids.
5. In `.env.local`:
   ```
   X_LIVE_ENABLED=true
   X_API_KEY=...
   X_API_SECRET=...
   X_ACCESS_TOKEN=...
   X_ACCESS_TOKEN_SECRET=...
   X_BOT_USER_ID=...
   X_LIVE_ALLOWED_AUTHOR_IDS=111,222
   X_POLL_SECRET=<long random string>
   ```
6. Run the server, then the poller in another terminal:
   ```
   X_POLL_SECRET=<same> npm run x:poll
   ```
7. `GET /api/x/live/poll` shows status, and the last poll. Error details stay in the server log.

Polling every 90 seconds keeps within typical rate limits; adjust `X_POLL_INTERVAL_SECONDS` to your tier.
