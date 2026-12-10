/**
 * Benchmarks Tabbat's own model on the dashboard planner: accuracy and speed.
 *   On the server:  docker compose --profile tools run --rm bench
 *   Locally:        TABBAT_LLM_URL=http://host:8080/v1 npx tsx scripts/bench-model.mts
 * Runs every question twice: the first pass warms the prompt cache.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-bench-"));
const { modelPlan, rulePlan } = await import("../src/lib/insights");
const { llmConfig, llmHealth } = await import("../src/lib/llm");
const { PLANNER_CASES, PLANNER_HELDOUT } = await import("./eval-data");

const cfg = llmConfig();
if (!cfg.ready) {
  console.error("Set TABBAT_LLM_URL to the model server, e.g. http://llm:8080/v1");
  process.exit(1);
}
const h = await llmHealth();
if (!h.ready) {
  console.error(`Model not ready: ${h.error}`);
  process.exit(1);
}

type C = (typeof PLANNER_CASES)[number];
const hit = (c: C, ws: { dataset: string; groupBy: string[]; outcome: string; channel: string; lang: string }[]) =>
  ws.some((w) => w.dataset === c.dataset && w.groupBy.length === c.groupBy.length && c.groupBy.every((g) => w.groupBy.includes(g)) &&
    (["outcome", "channel", "lang"] as const).every((k) => (c.filter?.[k] ? w[k] === c.filter[k] : w[k] === "any")));

const pctl = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];

async function run(name: string, cases: C[]) {
  const times: number[] = [];
  let ok = 0, failed = 0, rulesOk = 0;
  const misses: string[] = [];
  for (const c of cases) {
    await modelPlan(c.q); // warm
    const t0 = Date.now();
    const p = await modelPlan(c.q);
    const ms = Date.now() - t0;
    if (hit(c, rulePlan(c.q).widgets)) rulesOk++;
    if (!p) { failed++; misses.push(`FAILED  ${c.q}`); continue; }
    times.push(ms);
    if (hit(c, p.plan.widgets)) ok++; else misses.push(`MISS    ${c.q} → ${p.plan.widgets.map((w) => `${w.dataset}[${w.groupBy}]`).join(" ")}`);
  }
  console.log(`\n${name}: ${cases.length} questions`);
  console.log(`  model accuracy  ${((ok / cases.length) * 100).toFixed(1)}%   (built-in rules ${((rulesOk / cases.length) * 100).toFixed(1)}%)`);
  console.log(`  failures        ${failed}`);
  if (times.length) console.log(`  latency         p50 ${pctl(times, 50)} ms · p95 ${pctl(times, 95)} ms · max ${Math.max(...times)} ms`);
  for (const m of misses) console.log(`  ${m}`);
}

console.log(`Model: ${cfg.model} at ${cfg.url}`);
await run("Development set", PLANNER_CASES);
await run("Held-out set", PLANNER_HELDOUT);
