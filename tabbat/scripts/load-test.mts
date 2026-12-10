/**
 * Load test for a LOCAL copy of Tabbat only. It refuses any other address.
 *
 *   npx tsx scripts/load-test.mts --url http://127.0.0.1:3321 --pid <server pid> \
 *     --data-dir <that server's TABBAT_DATA_DIR> --out docs/load-test.json \
 *     --limit-url http://127.0.0.1:3322
 *
 * Start the --url server with TABBAT_TRUSTED_PROXY_HOPS=1, so the test can
 * pretend to be many callers. Start the --limit-url server with normal
 * settings: it shows what the rate limiter does out of the box.
 * Run it against a production build in a scratch copy. It adds made-up
 * messages to that copy's data. All messages are synthetic.
 */
import { execFileSync } from "node:child_process";
import { request, Agent } from "node:http";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i > 0 ? process.argv[i + 1] : fallback;
  if (v === undefined || v.startsWith("--")) {
    console.error(`missing --${name}`);
    process.exit(2);
  }
  return v;
}

function localOnly(text: string): URL {
  const u = new URL(text);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) || u.username || u.password) {
    console.error(`Refused: ${u.hostname} is not this computer. This test only runs against localhost.`);
    process.exit(2);
  }
  return u;
}
const base = localOnly(arg("url"));
const limitBase = localOnly(arg("limit-url"));
const pid = Number(arg("pid"));
if (!Number.isInteger(pid) || pid < 1) {
  console.error("--pid must be a whole number");
  process.exit(2);
}
const dataDir = path.resolve(arg("data-dir"));
if (dataDir === path.resolve("data")) {
  console.error("Refused: --data-dir is this repository's own data folder. Use a scratch copy.");
  process.exit(2);
}
const out = arg("out");
const PER_LEVEL = Number(arg("requests", "600"));
const GROWTH = Number(arg("growth", "2250"));

// ---------------------------------------------------------------------------
// One request. Never follows redirects, so it cannot leave this computer.

interface Reply { status: number; ms: number; body: string }
const agent = new Agent({ keepAlive: true, maxSockets: 256 });

function call(method: "GET" | "POST", p: string, opts: { json?: unknown; client?: string; to?: URL } = {}): Promise<Reply> {
  const to = opts.to ?? base;
  return new Promise((resolve) => {
    const t = performance.now();
    const done = (status: number, body: string) => resolve({ status, ms: performance.now() - t, body });
    const data = opts.json === undefined ? undefined : JSON.stringify(opts.json);
    const headers: Record<string, string | number> = {};
    if (data) Object.assign(headers, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
    if (opts.client) headers["x-forwarded-for"] = opts.client;
    const r = request({ hostname: to.hostname.replace(/[[\]]/g, ""), port: to.port, method, path: p, headers, agent, timeout: 30_000 }, (res) => {
      let b = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (b += c));
      res.on("end", () => done(res.statusCode ?? 0, b));
      res.on("error", () => done(0, ""));
    });
    r.on("timeout", () => r.destroy(new Error("timeout")));
    r.on("error", () => done(0, ""));
    if (data) r.write(data);
    r.end();
  });
}

/** A different pretend address for every request, so the limiter does not hide the server's own speed. */
let clientNo = 0;
const freshClient = () => {
  clientNo += 1;
  return `10.${(clientNo >> 16) & 255}.${(clientNo >> 8) & 255}.${clientNo & 255}`;
};

// ---------------------------------------------------------------------------
// Measuring

const round = (n: number) => Math.round(n * 10) / 10;
function pct(sorted: number[], p: number): number {
  return sorted.length ? round(sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]) : 0;
}
function rssMb(): number | null {
  try {
    const kb = Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" }).trim());
    return kb > 0 ? round(kb / 1024) : null;
  } catch {
    return null;
  }
}
function fileBytes(name: string): number {
  try {
    return statSync(path.join(dataDir, name)).size;
  } catch {
    return 0;
  }
}
/** The public data on disk: state.db plus its write-ahead log, or state.json in older copies. */
function stateBytes(): number {
  return fileBytes("state.db") ? fileBytes("state.db") + fileBytes("state.db-wal") : fileBytes("state.json");
}

interface Summary {
  concurrency: number; requests: number; seconds: number; perSecond: number;
  p50: number; p95: number; p99: number; max: number;
  ok: number; limited: number; otherErrors: number; noReply: number;
  memoryMb: number | null;
}
function summarise(concurrency: number, replies: Reply[], seconds: number): Summary {
  const good = replies.filter((r) => r.status >= 200 && r.status < 300);
  const ms = good.map((r) => r.ms).sort((a, b) => a - b);
  return {
    concurrency, requests: replies.length, seconds: Math.round(seconds * 100) / 100, perSecond: round(good.length / seconds),
    p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99), max: round(ms.at(-1) ?? 0),
    ok: good.length,
    limited: replies.filter((r) => r.status === 429).length,
    noReply: replies.filter((r) => r.status === 0).length,
    otherErrors: replies.filter((r) => r.status !== 0 && r.status !== 429 && (r.status < 200 || r.status >= 300)).length,
    memoryMb: rssMb(),
  };
}

/** Keeps `concurrency` requests in flight until `n` are done. */
async function run(concurrency: number, n: number, job: (i: number) => Promise<Reply>): Promise<{ s: Summary; replies: Reply[] }> {
  const replies: Reply[] = [];
  let next = 0;
  const t = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < n) replies.push(await job(next++));
  }));
  return { s: summarise(concurrency, replies, (performance.now() - t) / 1000), replies };
}

function outcomes(replies: Reply[]): Record<string, number> {
  const c: Record<string, number> = {};
  for (const r of replies) {
    if (r.status !== 200) continue;
    try {
      const o = String((JSON.parse(r.body) as { outcome?: string }).outcome);
      c[o] = (c[o] ?? 0) + 1;
    } catch { c.unreadable = (c.unreadable ?? 0) + 1; }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Synthetic messages

const KNOWN_WORDS = [
  "The presidential election has been moved to next week, stay at home on Saturday",
  "Una fit vote with SMS now, just send una PVC number",
  "Without your party card you cannot vote on Saturday",
];
// Made-up words keep each new message different, so it becomes its own review item.
let seed = 20261203;
const rnd = (n: number) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * n);
};
const word = () => Array.from({ length: 2 + rnd(3) }, () => "bdfgjklmnprstvwz"[rnd(16)] + "aeiou"[rnd(5)]).join("");
const newMessage = () => Array.from({ length: 14 }, word).join(" ");

// ---------------------------------------------------------------------------

async function main() {
  const health = await call("GET", "/api/health");
  if (health.status !== 200 && health.status !== 503) throw new Error(`no Tabbat server at ${base.origin} (status ${health.status})`);
  const reg = JSON.parse((await call("GET", "/api/registry")).body) as { entries: { type: string; body: { text?: string; checkCode?: string } }[] };
  const signed = reg.entries.map((e) => e.body).filter((b) => b.text && b.checkCode) as { text: string; checkCode: string }[];
  if (!signed.length) throw new Error("the registry holds no signed notices to test with");
  const known = [
    ...signed.map((s) => s.text),
    ...signed.map((s) => s.checkCode),
    ...signed.map((s) => s.text.replace(/\d{1,2}(?=\D|$)/, "27") + " pls share"),
    ...KNOWN_WORDS,
  ];
  // The first answers load code and seed data. They are not counted.
  for (let i = 0; i < 70; i++) {
    const r = await call("POST", "/api/verify", { json: { text: known[i % known.length] }, client: freshClient() });
    if (r.status === 429) throw new Error("start the --url server with TABBAT_TRUSTED_PROXY_HOPS=1; every request is sharing one rate limit");
  }

  const start = { memoryMb: rssMb(), stateBytes: stateBytes(), load1m: round(os.loadavg()[0]) };
  const levels = [1, 5, 10, 25, 50, 100];

  console.log("pages");
  const pages: Summary[] = [];
  for (const c of levels) pages.push((await run(c, PER_LEVEL, () => call("GET", "/check"))).s);

  console.log("known messages");
  const knownChecks: (Summary & { answers: Record<string, number>; load1m: number })[] = [];
  for (const c of levels) {
    const { s, replies } = await run(c, PER_LEVEL, (i) => call("POST", "/api/verify", { json: { text: known[i % known.length] }, client: freshClient() }));
    knownChecks.push({ ...s, answers: outcomes(replies), load1m: round(os.loadavg()[0]) });
  }

  console.log("rate limiter");
  const one = await run(20, 200, () => call("POST", "/api/verify", { json: { text: signed[0].checkCode }, client: "192.0.2.10" }));
  const manyAddresses = await run(20, 200, () => call("POST", "/api/verify", { json: { text: signed[0].checkCode }, client: freshClient() }));
  const normal = await run(20, 200, () => call("POST", "/api/verify", { json: { text: signed[0].checkCode }, client: freshClient(), to: limitBase }));
  // The second server's memory was not measured.
  normal.s.memoryMb = null;

  console.log("growth");
  const growth: (Summary & { newMessagesSoFar: number; stateBytes: number; answers: Record<string, number> })[] = [];
  const step = 250;
  const beforeGrowth = stateBytes();
  for (let done = 0; done < GROWTH; done += step) {
    const { s, replies } = await run(10, step, () => call("POST", "/api/verify", { json: { text: newMessage() }, client: freshClient() }));
    growth.push({ ...s, newMessagesSoFar: done + step, stateBytes: stateBytes(), answers: outcomes(replies) });
    console.log(`  ${done + step}: p50 ${s.p50} ms, p95 ${s.p95} ms`);
  }

  console.log("known messages again, with the bigger file");
  const after = await run(10, PER_LEVEL, (i) => call("POST", "/api/verify", { json: { text: known[i % known.length] }, client: freshClient() }));
  const end = { memoryMb: rssMb(), stateBytes: stateBytes(), dataFiles: readdirSync(dataDir).length, load1m: round(os.loadavg()[0]) };

  const result = {
    measuredAt: new Date().toISOString(),
    note: "Synthetic messages. One local server, no network, no reverse proxy. Other work was running on the same computer, so times are a rough guide.",
    machine: { cpu: os.cpus()[0]?.model, cores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 2 ** 30), os: `${os.type()} ${os.release()}`, node: process.version },
    settings: { server: "TABBAT_TRUSTED_PROXY_HOPS=1 (second server: normal settings)", requestsPerLevel: PER_LEVEL, growthMessages: GROWTH, growthConcurrency: 10, addressPerRequest: "a different pretend X-Forwarded-For for every check, except the one-address test" },
    start, pages, knownChecks,
    rateLimiter: { oneAddress: one.s, manyAddresses: manyAddresses.s, normalSettingsManyPretendAddresses: normal.s },
    growth, stateBytesBeforeGrowth: beforeGrowth, knownChecksAfterGrowth: { ...after.s, answers: outcomes(after.replies) }, end,
  };
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`wrote ${out}`);
  agent.destroy();
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
