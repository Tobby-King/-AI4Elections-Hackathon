/**
 * Screenshots of the staff safety features: two-step sign-in and the
 * two-person rule. For docs/screenshots/ (see its README).
 *
 * Needs a local production-like copy with fresh data, both rules on, and the
 * sample accounts from `npm run staff -- demo`:
 *
 *   export TABBAT_KEY_ENCRYPTION_KEY="$(openssl rand -base64 32)" TABBAT_DATA_DIR=/tmp/tabbat-shots
 *   npm run build && npm run staff -- demo > /tmp/tabbat-shots-staff.txt
 *   TABBAT_TWO_PERSON_RULE=true TABBAT_REQUIRE_2FA=true npx next start -p 3100 -H localhost
 *
 *   # the sample passwords as JSON: {"tunde": "...", "amina": "...", ...}
 *   BASE=http://localhost:3100 PASSWORDS=/tmp/pw.json npx tsx scripts/screenshots-security.mts
 *
 * Uses the installed Google Chrome (playwright-core has no browser of its own;
 * set CHROME to another path). The authenticator codes are made here from the
 * throwaway secrets with src/lib/totp.ts, as a phone would. Secrets and
 * recovery codes are blurred in every picture, even though they belong to
 * sample accounts on a copy that is deleted afterwards.
 */
import { readFileSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";

const { stepAt, totp } = await import("../src/lib/totp");

const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = process.env.OUT ?? "docs/screenshots";
const PW: Record<string, string> = JSON.parse(readFileSync(process.env.PASSWORDS ?? "", "utf8"));
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const secrets: Record<string, string> = {};
const BLUR = `.tw-secret, a[href^="otpauth:"], pre.mono { filter: blur(7px); user-select: none; }`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A code from a step the server has not seen yet: waits for the next 30-second step when needed. */
const lastStep: Record<string, number> = {};
async function freshCode(user: string): Promise<string> {
  while (stepAt(Date.now()) <= (lastStep[user] ?? -1)) await sleep(1000);
  lastStep[user] = stepAt(Date.now());
  return totp(secrets[user]);
}

async function api(page: Page, path: string, json?: unknown): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ([p, j]) => {
      const r = await fetch(p as string, j === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(j) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [path, json] as const,
  );
}

async function newPage(browser: Browser): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/check`);
  return { ctx, page };
}

/** Signs in through the API (with a fresh code once two-step sign-in is on). */
async function signIn(page: Page, user: string): Promise<void> {
  const code = secrets[user] ? await freshCode(user) : undefined;
  const r = await api(page, "/api/session", { username: user, password: PW[user], ...(code ? { code } : {}) });
  if (r.status !== 200) throw new Error(`sign-in ${user}: ${r.status} ${JSON.stringify(r.body)}`);
}

/** Turns on two-step sign-in through the API, as the /account page does. */
async function enrol(page: Page, user: string): Promise<void> {
  const s = await api(page, "/api/account/two-step", { action: "start" });
  secrets[user] = (s.body as { secret: string }).secret;
  const c = await api(page, "/api/account/two-step", { action: "confirm", code: await freshCode(user) });
  if (c.status !== 200) throw new Error(`enrol ${user}: ${c.status} ${JSON.stringify(c.body)}`);
}

async function shot(page: Page, name: string, opts: { fullPage?: boolean } = {}) {
  await page.addStyleTag({ content: BLUR });
  await sleep(400);
  await page.screenshot({ path: `${OUT}/${name}`, fullPage: opts.fullPage ?? false });
  console.log(`saved ${name}`);
}

const browser = await chromium.launch({ executablePath: CHROME });

// 1. Tunde (approver) must set up two-step sign-in before his approver tools open.
{
  const { ctx, page } = await newPage(browser);
  await signIn(page, "tunde");
  const closed = await api(page, "/api/queue");
  console.log(`tunde before two-step: /api/queue → ${closed.status} ${JSON.stringify(closed.body)}`);
  await page.goto(`${BASE}/account`);
  await page.getByText("It is required for your roles").waitFor();
  await shot(page, "web-account-2fa-required.png");
  await page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  const key = page.locator("code.mono");
  await key.waitFor();
  await key.evaluate((el) => el.classList.add("tw-secret"));
  secrets.tunde = ((await key.textContent()) ?? "").replace(/\s+/g, "");
  await page.getByLabel("Code from the app").fill(await freshCode("tunde"));
  await shot(page, "web-account-2fa-setup.png");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByText("Recovery codes: save them now").waitFor();
  await shot(page, "web-account-2fa-on.png");
  await ctx.close();
}

// 2. Signing in again asks for the code after the password.
{
  const { ctx, page } = await newPage(browser);
  await page.goto(`${BASE}/review`);
  await page.getByLabel("Username").fill("tunde");
  await page.getByLabel("Password", { exact: true }).fill(PW.tunde);
  await page.getByRole("button", { name: /Sign In/ }).click();
  const code = page.getByLabel("Code from your authenticator app, or a recovery code");
  await code.waitFor();
  await shot(page, "web-signin-code-prompt.png");
  await code.fill("000000");
  await page.getByRole("button", { name: /Sign In/ }).click();
  await page.getByText("wrong or already used code").waitFor();
  await shot(page, "web-signin-wrong-code.png");
  await ctx.close();
}

// 3. Verdicts: Amina (fact-checker) proposes; Tunde (approver) cannot approve his own, but approves hers.
{
  const amina = await newPage(browser);
  await signIn(amina.page, "amina");
  const tunde = await newPage(browser);
  await signIn(tunde.page, "tunde");

  // Two invented rumours that match nothing, so they go to the queue (as on /check).
  for (const text of [
    "URGENT!!! INEC says all polling units in Surulere have been moved to the LGA secretariat for Saturday. Forward to everyone before it is deleted",
    "Breaking: voting in Ogun has been moved to Sunday because of a curfew, INEC staff told us. Share widely",
  ]) await api(amina.page, "/api/verify", { text });
  const q = (await api(amina.page, "/api/queue")).body as { items: { id: string; ticket: string; status: string; text: string }[] };
  const open = q.items.filter((i) => i.status === "open");
  if (open.length < 2) throw new Error("need two open queue items");
  const first = open.find((i) => i.text.includes("Surulere"))!;
  const second = open.find((i) => i.text.includes("Ogun"))!;
  const verdict = {
    claim: "INEC has moved polling units in Surulere",
    rating: "false",
    summary: { en: "No signed INEC notice moves polling units in Surulere. Check your unit with INEC's official channels." },
    reply: "No signed INEC notice says this. Check with INEC's official channels.",
  };
  const p = await api(amina.page, `/api/queue/${first.id}/approve`, verdict);
  console.log(`amina proposes ${first.ticket}: ${p.status} ${JSON.stringify(p.body).slice(0, 120)}`);

  // Tunde proposes a verdict on the second item in the page, then presses the button again.
  const page = tunde.page;
  await page.goto(`${BASE}/review`);
  await page.getByText(second.ticket).first().click();
  const claim = page.getByLabel("Claim (neutral)");
  await claim.waitFor();
  await claim.fill("Voting in Ogun has been moved to Sunday");
  await page.getByRole("button", { name: "False", exact: true }).click().catch(() => undefined);
  await page.getByLabel("Voters will read, English").fill("No signed INEC notice moves voting in Ogun. Check INEC's official channels.");
  await page.getByRole("button", { name: "Propose for approval" }).click();
  await page.getByText("Waiting for a different approver.").waitFor();
  await shot(page, "web-review-proposal-waiting.png");
  await page.getByRole("button", { name: "Propose for approval" }).click();
  const refused = page.getByText("you proposed this verdict");
  await refused.waitFor();
  await sleep(5000); // let the "proposed" toast go, so it does not cover the refusal
  await refused.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "web-review-own-approval-refused.png");
  // The same refusal straight from the API, without the page.
  const own = await api(page, `/api/queue/${second.id}/approve`, { confirm: true });
  console.log(`tunde approves his own proposal: ${own.status} ${JSON.stringify(own.body)}`);

  // Tunde opens Amina's proposal and approves it.
  await page.goto(`${BASE}/review`);
  await page.getByText(first.ticket).first().click();
  await page.getByRole("button", { name: "Approve proposal" }).waitFor();
  await page.getByRole("button", { name: "Approve proposal" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "web-review-second-person-approves.png");
  await page.getByRole("button", { name: "Approve proposal" }).click();
  await page.getByText(`${first.ticket} published`).waitFor({ timeout: 10_000 });
  await sleep(5000);
  const fold = page.locator("details.rv-audit summary");
  await fold.click();
  await page.locator(".rv-log").first().waitFor();
  await fold.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -90));
  await shot(page, "web-review-audit-proposer-approver.png");
  await amina.ctx.close();
  await tunde.ctx.close();
}

// 4. The registry: one signer for INEC HQ proposes a notice, the second signer approves it.
{
  const one = await newPage(browser);
  await signIn(one.page, "inec-hq");
  await enrol(one.page, "inec-hq");
  const two = await newPage(browser);
  await signIn(two.page, "inec-hq-2");
  await enrol(two.page, "inec-hq-2");

  const r = await api(one.page, "/api/issuer/sign", {
    title: "Demo: collection of voter cards extended",
    text: "DEMO ONLY. Collection of voter cards at INEC local government offices continues until 30 January 2027, 9am to 3pm daily, including weekends.",
    lang: "en",
    validFrom: "2026-12-11T00:00:00+01:00",
    validUntil: "2027-01-30T23:59:59+01:00",
  });
  console.log(`inec-hq proposes a notice: ${r.status}`);
  const pend = (await api(one.page, "/api/issuer/pending")).body as { pending: { id: string }[] };
  const own = await api(one.page, "/api/issuer/pending", { id: pend.pending[0].id, decision: "approve" });
  console.log(`inec-hq approves own proposal: ${own.status} ${JSON.stringify(own.body)}`);
  await one.page.goto(`${BASE}/issuer`);
  await one.page.getByText("Waiting for a second person").waitFor();
  await shot(one.page, "web-issuer-waiting-second-person.png");

  await two.page.goto(`${BASE}/issuer`);
  await two.page.getByText("Waiting for a second person").waitFor();
  await two.page.getByRole("button", { name: "Approve", exact: true }).click();
  await two.page.getByText("Approved and done").waitFor();
  await shot(two.page, "web-issuer-second-signer-approved.png");
  await one.ctx.close();
  await two.ctx.close();
}

// 5. The admin's audit log names the proposer and the approver.
{
  const { ctx, page } = await newPage(browser);
  await signIn(page, "admin");
  await enrol(page, "admin");
  await page.goto(`${BASE}/staff`);
  const h = page.getByRole("heading", { name: "Audit log" });
  await h.waitFor();
  await h.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await shot(page, "web-staff-audit-two-person.png");
  await ctx.close();
}

await browser.close();
