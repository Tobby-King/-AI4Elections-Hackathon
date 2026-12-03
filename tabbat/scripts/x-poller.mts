/**
 * Polls X for @TabbatCheck mentions by calling the running Tabbat server.
 *   X_POLL_SECRET=... TABBAT_URL=http://localhost:3000 npm run x:poll
 */
const url = `${process.env.TABBAT_URL ?? "http://localhost:3000"}/api/x/live/poll`;
const secret = process.env.X_POLL_SECRET;
const every = Number(process.env.X_POLL_INTERVAL_SECONDS ?? 90) * 1000;
if (!secret) {
  console.error("Set X_POLL_SECRET (same value as the server).");
  process.exit(1);
}
for (;;) {
  try {
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    console.log(new Date().toISOString(), res.status, await res.text());
  } catch (e) {
    console.error(new Date().toISOString(), (e as Error).message);
  }
  await new Promise((r) => setTimeout(r, every));
}
