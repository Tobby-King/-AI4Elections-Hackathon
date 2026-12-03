/**
 * Tabbat browser collector.
 *
 * Runs site searches in a real browser, opens each result, and sends the
 * page text, byline, author picture, images and a screenshot to Tabbat:
 *
 *   TABBAT_URL=https://tabbat.example.ng MONITOR_WORKER_SECRET=... npx tsx scripts/monitor-worker.mts
 *
 * Browser: launches Playwright's Chromium, or connects to any browser that
 * speaks the Chrome DevTools Protocol with BROWSER_CDP_URL (for example
 * Lightpanda, Browserless or Steel: ws://host:9222).
 *
 * Manners: obeys robots.txt, identifies itself, waits between requests to
 * the same site, never signs in, never solves captchas, and stops on a page
 * that asks for a login or a challenge.
 */
import { chromium, type Browser, type Page } from "playwright-core";

const APP = (process.env.TABBAT_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SECRET = process.env.MONITOR_WORKER_SECRET ?? "";
const UA = process.env.MONITOR_USER_AGENT ?? "TabbatMonitor/1.0 (+election misinformation monitoring)";
const PER_SITE_DELAY = Number(process.env.MONITOR_SITE_DELAY_MS ?? 3000);
const MAX_RESULTS = Number(process.env.MONITOR_MAX_RESULTS ?? 6);
const ONCE = process.argv.includes("--once");

interface Job { id: string; terms: string[]; sites: string[] }
interface Jobs { runRequestedAt: string | null; intervalMinutes: number; watchlists: Job[] }

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${APP}${path}`, { ...init, headers: { authorization: `Bearer ${SECRET}`, "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(body as { error?: string }).error ?? ""}`);
  return body as T;
}

// ---------------------------------------------------------------------------
// robots.txt

const robots = new Map<string, { at: number; disallow: string[]; allow: string[] }>();

async function allowed(url: string): Promise<boolean> {
  const u = new URL(url);
  let r = robots.get(u.origin);
  if (!r || Date.now() - r.at > 3_600_000) {
    r = { at: Date.now(), disallow: [], allow: [] };
    try {
      const res = await fetch(`${u.origin}/robots.txt`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        let applies = false;
        for (const line of (await res.text()).split(/\r?\n/)) {
          const [k, ...rest] = line.split(":");
          const v = rest.join(":").trim();
          const key = k.trim().toLowerCase();
          if (key === "user-agent") applies = v === "*" || UA.toLowerCase().includes(v.toLowerCase());
          else if (applies && key === "disallow" && v) r.disallow.push(v);
          else if (applies && key === "allow" && v) r.allow.push(v);
        }
      }
    } catch {
      /* no robots.txt: allowed */
    }
    robots.set(u.origin, r);
  }
  const p = u.pathname + u.search;
  const match = (rules: string[]) => Math.max(-1, ...rules.filter((x) => p.startsWith(x.replace(/\*.*$/, ""))).map((x) => x.length));
  return match(r.allow) >= match(r.disallow);
}

const lastHit = new Map<string, number>();
async function polite(url: string) {
  const host = new URL(url).host;
  const wait = (lastHit.get(host) ?? 0) + PER_SITE_DELAY - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

// ---------------------------------------------------------------------------
// Page reading (runs in the page)

interface Read {
  title: string;
  text: string;
  byline?: string;
  bylineUrl?: string;
  authorImage?: string;
  publishedAt?: string;
  images: { url: string; alt?: string }[];
  outlet?: string;
  blocked: boolean;
}

async function readPage(page: Page): Promise<Read> {
  return page.evaluate(() => {
    const meta = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content?.trim() || undefined;
    const abs = (u?: string | null) => { try { return u ? new URL(u, location.href).href : undefined; } catch { return undefined; } };
    const blocked = /captcha|verify you are human|log in to continue|sign in to continue|access denied/i.test(document.body?.innerText.slice(0, 3000) ?? "");
    // JSON-LD often names the author and their picture.
    let ldAuthor: { name?: string; url?: string; image?: string } | undefined;
    let ldDate: string | undefined;
    for (const s of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        const j = JSON.parse(s.textContent || "{}");
        for (const o of ([] as Record<string, unknown>[]).concat(j["@graph"] ?? j)) {
          const a = (Array.isArray(o.author) ? o.author[0] : o.author) as Record<string, unknown> | undefined;
          if (a && !ldAuthor) ldAuthor = { name: a.name as string, url: a.url as string, image: (typeof a.image === "string" ? a.image : (a.image as Record<string, string>)?.url) };
          ldDate ??= (o.datePublished as string) || undefined;
        }
      } catch { /* ignore */ }
    }
    const root = document.querySelector("article") ?? document.querySelector("main") ?? document.body;
    const paras = Array.from(root.querySelectorAll("p")).map((p) => p.innerText.trim()).filter((t) => t.length > 40);
    const text = (paras.length ? paras.join("\n") : root.innerText).replace(/\s+\n/g, "\n").slice(0, 4000);
    const bylineEl = document.querySelector('[rel="author"], .author a, .byline a, .author-name, [itemprop="author"] [itemprop="name"], .entry-author a');
    const imgs = [meta('meta[property="og:image"]'), ...Array.from(root.querySelectorAll("img")).filter((i) => i.naturalWidth >= 300).slice(0, 3).map((i) => i.currentSrc || i.src)]
      .map((u) => abs(u)).filter((u): u is string => Boolean(u));
    return {
      title: meta('meta[property="og:title"]') ?? document.title,
      text,
      byline: ldAuthor?.name ?? (bylineEl as HTMLElement | null)?.innerText?.trim() ?? meta('meta[name="author"]'),
      bylineUrl: abs(ldAuthor?.url ?? (bylineEl as HTMLAnchorElement | null)?.href),
      authorImage: abs(ldAuthor?.image),
      publishedAt: ldDate ?? meta('meta[property="article:published_time"]') ?? document.querySelector("time[datetime]")?.getAttribute("datetime") ?? undefined,
      images: [...new Set(imgs)].slice(0, 3).map((url) => ({ url })),
      outlet: meta('meta[property="og:site_name"]') ?? location.hostname.replace(/^www\./, ""),
      blocked,
    };
  });
}

/** Links on a search results page that look like results, best first. */
async function resultLinks(page: Page, terms: string[]): Promise<string[]> {
  return page.evaluate(({ terms, max }) => {
    const host = location.hostname;
    const t = terms.map((x) => x.replace(/^#/, "").toLowerCase());
    const seen = new Set<string>();
    const scored: { href: string; s: number }[] = [];
    for (const a of Array.from(document.querySelectorAll<HTMLAnchorElement>("article a, h1 a, h2 a, h3 a, .search-results a, .post a, a"))) {
      const href = a.href.split("#")[0];
      if (!href.startsWith("http") || seen.has(href) || new URL(href).hostname !== host) continue;
      if (/\/(tag|category|author|page|search|login|wp-admin)\b|[?&]s=/.test(href)) continue;
      seen.add(href);
      const txt = (a.innerText || "").toLowerCase();
      const s = (a.closest("article, h2, h3") ? 2 : 0) + t.filter((x) => txt.includes(x)).length * 3 + (txt.length > 30 ? 1 : 0);
      if (s >= 2) scored.push({ href, s });
    }
    return scored.sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.href);
  }, { terms, max: MAX_RESULTS });
}

// ---------------------------------------------------------------------------

async function openBrowser(): Promise<Browser> {
  if (process.env.BROWSER_CDP_URL) {
    log("connecting to browser at", process.env.BROWSER_CDP_URL);
    return chromium.connectOverCDP(process.env.BROWSER_CDP_URL);
  }
  return chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
}

async function collect(browser: Browser, job: Job) {
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1280, height: 900 }, javaScriptEnabled: true });
  // tsx/esbuild adds a __name() helper to functions; code sent into the page needs it too.
  await ctx.addInitScript("globalThis.__name = globalThis.__name || ((f) => f);");
  const page = await ctx.newPage();
  page.setDefaultTimeout(20_000);
  const items: unknown[] = [];
  let skipped = 0;
  try {
    for (const site of job.sites) {
      const query = job.terms.slice(0, 3).map((t) => (t.includes(" ") ? `"${t}"` : t)).join(" ");
      const searchUrl = site.replace("{q}", encodeURIComponent(query));
      if (!(await allowed(searchUrl))) { log("robots.txt disallows", searchUrl); continue; }
      skipped = 0;
      await polite(searchUrl);
      log("search", searchUrl);
      await page.goto(searchUrl, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
      const links = await resultLinks(page, job.terms);
      log(`  ${links.length} results`);
      for (const href of links) {
        if (!(await allowed(href))) { skipped++; log("  robots.txt disallows", href); continue; }
        await polite(href);
        try {
          await page.goto(href, { waitUntil: "domcontentloaded" });
          await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => undefined);
          const r = await readPage(page);
          if (r.blocked) { log("  stopped: page asks for a login or challenge", href); break; }
          if (r.text.length < 60) continue;
          const shot = (await page.screenshot({ type: "jpeg", quality: 60, fullPage: false })).toString("base64");
          items.push({
            source: "web",
            outlet: r.outlet,
            url: href,
            title: r.title,
            text: r.text,
            publishedAt: r.publishedAt,
            author: r.byline ? { name: r.byline, url: r.bylineUrl, avatar: r.authorImage, kind: "person" } : { name: r.outlet, kind: "outlet", url: new URL(href).origin },
            media: r.images.map((m) => ({ url: m.url, kind: "image" })),
            shot,
          });
        } catch (e) {
          log("  failed", href, (e as Error).message.slice(0, 120));
        }
      }
    }
  } finally {
    await ctx.close();
  }
  if (items.length) {
    // Send in small batches: screenshots are large.
    for (let i = 0; i < items.length; i += 4) {
      const out = await api<{ added: number }>("/api/monitor/ingest", { method: "POST", body: JSON.stringify({ watchlistId: job.id, items: items.slice(i, i + 4) }) });
      log(`  sent ${Math.min(4, items.length - i)}, ${out.added} new`);
    }
  }
}

async function main() {
  if (SECRET.length < 16) throw new Error("Set MONITOR_WORKER_SECRET (16+ characters), the same value as on the Tabbat server.");
  let lastRun = 0;
  let lastRequest: string | null = null;
  for (;;) {
    let jobs: Jobs | null = null;
    try {
      jobs = await api<Jobs>("/api/monitor/worker");
    } catch (e) {
      log("cannot reach Tabbat:", (e as Error).message);
    }
    const due = jobs && (ONCE || Date.now() - lastRun > jobs.intervalMinutes * 60_000 || (jobs.runRequestedAt && jobs.runRequestedAt !== lastRequest));
    if (jobs && due) {
      lastRun = Date.now();
      lastRequest = jobs.runRequestedAt;
      if (!jobs.watchlists.length) log("no watchlists with sites to search");
      else {
        const browser = await openBrowser();
        try {
          for (const job of jobs.watchlists) await collect(browser, job).catch((e) => log("job failed", job.id, (e as Error).message));
        } finally {
          await browser.close();
        }
      }
    }
    if (ONCE) return;
    await sleep(30_000);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
