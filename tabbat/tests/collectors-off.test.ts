/**
 * The scraping collectors (RSS and Google News, X search, public Telegram
 * pages, the Playwright browser worker) must stay off for the hackathon.
 * They are off by default, and the public demo forces them off even if
 * someone sets MONITOR_LIVE_SEARCH=true by mistake.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dropPaidServices } from "../src/lib/llm";
import { liveSearchOn } from "../src/lib/monitor/safety";
import { collectNews, collectTelegram, collectX } from "../src/lib/monitor/sources";
import type { Watchlist } from "../src/lib/monitor/types";

const KEYS = ["TABBAT_PUBLIC_DEMO", "TABBAT_DEMO_OWN_AI", "MONITOR_LIVE_SEARCH", "MONITOR_WORKER_SECRET", "X_BEARER_TOKEN"];
afterEach(() => { for (const k of KEYS) delete process.env[k]; });

const watchlist = { id: "w", name: "Polling units", terms: ["polling unit"], sources: { news: true, x: true, telegram: ["some_channel"], sites: ["https://ok.example/?s={q}"] } } as unknown as Watchlist;

async function outsideCalls(): Promise<number> {
  const real = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async () => { n++; throw new Error("blocked"); }) as typeof fetch;
  try {
    const out = await Promise.all([collectNews(watchlist), collectX(watchlist), collectTelegram(watchlist)]);
    assert.ok(out.every((r) => r.items.length === 0), "no items collected");
  } finally {
    globalThis.fetch = real;
  }
  return n;
}

test("default configuration: every collector is off and contacts nothing", async () => {
  process.env.X_BEARER_TOKEN = "t";
  assert.equal(liveSearchOn(), false);
  assert.equal(await outsideCalls(), 0);
});

test("public demo configuration: collectors stay off even if MONITOR_LIVE_SEARCH=true is set by mistake", async () => {
  Object.assign(process.env, { TABBAT_PUBLIC_DEMO: "true", TABBAT_DEMO_OWN_AI: "true", MONITOR_LIVE_SEARCH: "true", MONITOR_WORKER_SECRET: "0123456789abcdef", X_BEARER_TOKEN: "t" });
  dropPaidServices();
  assert.equal(liveSearchOn(), false);
  assert.equal(process.env.MONITOR_WORKER_SECRET, undefined, "the browser worker cannot authenticate");
  assert.equal(await outsideCalls(), 0);
});

test("only the exact value true turns live search on", () => {
  for (const v of ["", "false", "TRUE", "1", "yes", "on", " true"]) {
    process.env.MONITOR_LIVE_SEARCH = v;
    assert.equal(liveSearchOn(), false, JSON.stringify(v));
  }
});

test("shipped configuration files never switch the collectors on", () => {
  for (const f of ["Dockerfile", "Dockerfile.railway", "docker-compose.yml", "docker-compose.demo.yml", "docker-compose.mock.yml", ".env.example", "../railway.json"]) {
    const text = readFileSync(f, "utf8");
    assert.doesNotMatch(text, /MONITOR_LIVE_SEARCH\s*[:=]\s*["']?(true|\$\{)/i, f);
  }
  assert.match(readFileSync(".env.example", "utf8"), /^MONITOR_LIVE_SEARCH=false$/m);
  assert.match(readFileSync("docker-compose.demo.yml", "utf8"), /MONITOR_LIVE_SEARCH: "false"/);
  assert.match(readFileSync("docs/railway-deploy.md", "utf8"), /\| `MONITOR_LIVE_SEARCH`, `X_LIVE_ENABLED` \| `false` \|/);
});

test("the browser worker and its ingest route refuse to run while live search is off", () => {
  assert.match(readFileSync("scripts/monitor-worker.mts", "utf8"), /if \(process\.env\.MONITOR_LIVE_SEARCH !== "true"\) throw/);
  assert.match(readFileSync("src/app/api/monitor/ingest/route.ts", "utf8"), /if \(worker && !liveSearchOn\(\)\) return Response\.json\(\{ error: LIVE_OFF \}, \{ status: 403 \}\)/);
});
