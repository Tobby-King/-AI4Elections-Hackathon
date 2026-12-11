/**
 * A polite load test for a DEPLOYED copy of Tabbat (for example the public demo).
 * Hard limits, not settings: at most 20 requests a second, for at most 30
 * seconds, at most 20 in flight. It reads pages and makes at most one check a
 * second (under the 60-a-minute limit), using the text of a notice already in
 * the registry, so it adds no review items and nothing to the registry. Each
 * check does add one to the public, aggregated check counters.
 *
 *   npx tsx scripts/load-test-live.mts --url https://tabbat-production.up.railway.app --out run.json [--rps 20] [--seconds 30]
 *
 * Only run it against a server you run or are allowed to test.
 */
import { writeFileSync } from "node:fs";

const MAX_RPS = 20;
const MAX_SECONDS = 30;
const MAX_IN_FLIGHT = 20;

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const base = new URL(arg("url") ?? (() => { throw new Error("give --url"); })());
if (base.username || base.password) throw new Error("no credentials in the URL");
const rps = Math.min(MAX_RPS, Math.max(1, Number(arg("rps", "20")) || 20));
const seconds = Math.min(MAX_SECONDS, Math.max(5, Number(arg("seconds", "30")) || 30));
const out = arg("out", "load-test-live.json")!;

interface Reply { kind: string; status: number; ms: number }

async function call(kind: string, path: string, init?: RequestInit): Promise<Reply> {
  const t = performance.now();
  try {
    const res = await fetch(new URL(path, base), { ...init, redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "tabbat-load-test-live", ...(init?.headers ?? {}) } });
    await res.arrayBuffer();
    return { kind, status: res.status, ms: performance.now() - t };
  } catch {
    return { kind, status: 0, ms: performance.now() - t };
  }
}

const round = (n: number) => Math.round(n * 10) / 10;
const pct = (s: number[], p: number) => (s.length ? round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]) : 0);
function summary(rs: Reply[], secs: number) {
  const ok = rs.filter((r) => r.status >= 200 && r.status < 300);
  const ms = ok.map((r) => r.ms).sort((a, b) => a - b);
  return {
    requests: rs.length, ok: ok.length, perSecond: round(ok.length / secs),
    p50: pct(ms, 50), p95: pct(ms, 95), p99: pct(ms, 99), max: round(ms.at(-1) ?? 0),
    limited: rs.filter((r) => r.status === 429).length,
    noReply: rs.filter((r) => r.status === 0).length,
    otherErrors: rs.filter((r) => r.status !== 0 && r.status !== 429 && (r.status < 200 || r.status >= 300)).length,
  };
}

async function main() {
  const reg = (await (await fetch(new URL("/api/registry", base))).json()) as { entries: { body: { text?: string } }[] };
  const notice = reg.entries.map((e) => e.body.text).find(Boolean);
  if (!notice) throw new Error("no signed notice in the registry to check");

  const pages = ["/", "/check", "/registry", "/transparency"];
  const replies: Reply[] = [];
  let inFlight = 0;
  let skipped = 0;
  const total = rps * seconds;
  const t0 = performance.now();
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < total; i++) {
    const due = t0 + (i * 1000) / rps;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    // Never more than MAX_IN_FLIGHT at once: if the server is slow, requests are skipped, not piled up.
    if (inFlight >= MAX_IN_FLIGHT) { skipped++; continue; }
    const slot = i % rps;
    const job = slot === 0
      ? call("check", "/api/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: notice }) })
      : slot === 1
        ? call("health", "/api/health")
        : call("page", pages[i % pages.length]);
    inFlight++;
    jobs.push(job.then((r) => { replies.push(r); inFlight--; }));
  }
  await Promise.all(jobs);
  const secs = (performance.now() - t0) / 1000;
  const by = (k: string) => summary(replies.filter((r) => r.kind === k), secs);
  const result = {
    measuredAt: new Date().toISOString(),
    target: base.origin,
    note: "Polite run over the internet from one laptop: fixed request rate, at most 20 in flight. Times include the network and the host's proxy.",
    settings: { requestsPerSecond: rps, seconds, maxInFlight: MAX_IN_FLIGHT, mix: `per second: 1 check of a signed notice, 1 health check, ${rps - 2} page loads (${pages.join(", ")})` },
    skippedBecauseBusy: skipped,
    all: summary(replies, secs),
    pages: by("page"),
    checks: by("check"),
    health: by("health"),
  };
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
