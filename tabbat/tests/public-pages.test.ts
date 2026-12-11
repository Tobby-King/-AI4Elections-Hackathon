/** Public pages: what is closed in the public demo, honest headline results, damaged saved views. */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { freshHeadline } from "../src/app/transparency/results";
import { loadPins } from "../src/app/dashboard/pins";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-public-"));
const root = path.join(__dirname, "..");

after(() => { delete process.env.TABBAT_PUBLIC_DEMO; });

test("the headline counts match the clean sealed test, run once", async () => {
  const { evaluationSummary } = await import("../src/lib/tabbat");
  const held = evaluationSummary()!.fresh!.heldOut;
  const h = freshHeadline(held)!;
  const saved = JSON.parse(readFileSync(path.join(root, "docs/evaluation-final3.json"), "utf8"));
  const t = saved.matching.systems[0];
  assert.deepEqual(h, { found: t.tp, known: t.tp + t.fn, right: t.tp, answered: t.tp + t.fp, n: t.n });
  assert.equal(saved.runs, 1, "the headline must come from a sealed set run only once");
  assert.equal(held.runs, 1);
  assert.equal(held.date, saved.generatedAt.slice(0, 10));
});

test("the headline copes with no result, no answers and no known claims", () => {
  assert.equal(freshHeadline(undefined), null);
  assert.equal(freshHeadline({ n: 5, precision: 1, recall: null, answered: 1, positives: 3 }), null);
  assert.equal(freshHeadline({ n: 5, precision: 1, recall: 0, answered: 1, positives: 0 }), null);
  assert.deepEqual(freshHeadline({ n: 10, precision: null, recall: 0, answered: 0, positives: 4 }), { found: 0, known: 4, right: 0, answered: 0, n: 10 });
});

test("in the public demo the server says so, refuses posts, and still answers Ask with built-in rules", async () => {
  process.env.TABBAT_PUBLIC_DEMO = "true";
  const post = (p: string, b: object) => new Request(`http://localhost/api/${p}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
  const x = await import("../src/app/api/x/route");
  assert.equal((await x.POST(post("x", { text: "@TabbatCheck is this true?" }))).status, 403);
  const voices = await (await (await import("../src/app/api/tts/voices/route")).GET(new Request("http://localhost/api/tts/voices"))).json();
  assert.equal(voices.available, false);
  const stream = await (await import("../src/app/api/insights/stream/route")).POST(post("insights/stream", { question: "What did voters get told?", lang: "en" }));
  assert.equal(stream.status, 200);
  const out = await stream.text();
  assert.match(out, /"type":"widget"/);
  assert.match(out, /"engine":"rules"/);
  delete process.env.TABBAT_PUBLIC_DEMO;
});

test("damaged saved views are ignored, not a broken page", () => {
  const set = (v: string | null) => { (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => v }; };
  for (const bad of ["null", "{}", "5", "{"]) { set(bad); assert.equal(loadPins(), null); }
  set('[null, 1, {"dataset":"checks"}, {"dataset":"checks","groupBy":[]}]');
  assert.equal(loadPins()!.length, 1);
  set("[]");
  assert.deepEqual(loadPins(), []);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});
