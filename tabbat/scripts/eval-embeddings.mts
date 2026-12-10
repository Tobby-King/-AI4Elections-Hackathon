/**
 * Development experiment: does the optional embedding service (services/embeddings)
 * help claim matching? Uses validation.jsonl and test.jsonl only. Never the sealed sets.
 *
 *   (start the service first, see docs/embedding-experiment.md)
 *   npx tsx scripts/eval-embeddings.mts --emb=http://127.0.0.1:8088 --out=<file.json>
 *
 * Runs against a throwaway data directory; demo data is untouched.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Case } from "./eval-stats";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-eval-emb-"));
delete process.env.TABBAT_EMBEDDINGS_URL;
const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const EMB = opt("emb");
const OUT = opt("out");
if (!EMB || !OUT) throw new Error("give --emb=<service url> and --out=<file.json>");
const SETS = ["validation.jsonl", "test.jsonl"] as const;

const { matchMetrics, pickThreshold, LANGS, tfidfBaseline } = await import("./eval-stats");
const T = await import("../src/lib/tabbat");
const { ClaimMatcher } = await import("../src/lib/matcher");

const load = (f: string): Case[] => readFileSync(path.resolve("scripts/eval-sets", f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const fcs = T.db().state.factChecks;
const matcher = new ClaimMatcher(fcs);
const candidates = fcs.flatMap((fc) => [fc.claim, ...fc.variants.map((v) => v.text)].map((t) => ({ id: fc.id, text: t })));
/** Plain word TF-IDF (from eval-stats), only to compare top-1 retrieval with e5. */
const plainTfidf = tfidfBaseline(candidates);

async function e5(query: string): Promise<{ id: string; raw: number }> {
  const res = await fetch(`${EMB}/match`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query, candidates }) });
  if (!res.ok) throw new Error(`embedding service: ${res.status}`);
  return (await res.json()) as { id: string; raw: number };
}

// A small local proxy in front of the service, so the app's own code path can be run
// with any calibration. CAL_LOW = 0 opens the gate fully: the embedding candidate is
// always sent to the strict check whenever TF-IDF has no accepted match.
let cal = { low: 0.78, high: 0.92 };
const proxy = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const up = await fetch(`${EMB}/match`, { method: "POST", headers: { "content-type": "application/json" }, body });
  const d = (await up.json()) as { id: string; raw: number } | null;
  const out = d ? { id: d.id, raw: d.raw, calibrated: Math.max(0, Math.min(1, (d.raw - cal.low) / (cal.high - cal.low))) } : null;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(out));
});
await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", () => r()));
const proxyUrl = `http://127.0.0.1:${(proxy.address() as { port: number }).port}`;

async function app(text: string, emb: boolean): Promise<string | null> {
  if (emb) process.env.TABBAT_EMBEDDINGS_URL = proxyUrl;
  else delete process.env.TABBAT_EMBEDDINGS_URL;
  try {
    return (await T.verify(text, { channel: "web", enqueue: false })).factCheck?.id ?? null;
  } finally {
    delete process.env.TABBAT_EMBEDDINGS_URL;
  }
}

interface Row extends Case { tfidf: string | null; shipped: string | null; open: string | null; e5Top: string; e5Raw: number; e5Strict: string | null; tfidfStrictAny: boolean; plainTop: string | null }

async function run(set: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (const c of load(set)) {
    const tfidf = await app(c.text, false);
    cal = { low: 0.78, high: 0.92 };
    const shipped = await app(c.text, true);
    cal = { low: 0, high: 0.92 };
    const open = await app(c.text, true);
    const e = await e5(c.text);
    const cand = matcher.candidate(c.text, e.id);
    rows.push({ ...c, tfidf, shipped, open, e5Top: e.id, e5Raw: e.raw, e5Strict: cand?.same ? e.id : null, tfidfStrictAny: !!matcher.rank(c.text, 1)[0]?.same, plainTop: plainTfidf(c.text).top });
  }
  return rows;
}

const data: Record<string, Row[]> = {};
for (const s of SETS) data[s] = await run(s);
proxy.close();

// e5 alone (no strict check), bar on raw cosine fitted on validation only. Not an app path; shows what the strict check guards against.
const grid = Array.from({ length: 31 }, (_, i) => Math.round((0.7 + i / 100) * 100) / 100);
const fit = pickThreshold(data["validation.jsonl"].map((r) => ({ ...r, top: r.e5Top, s: r.e5Raw })), grid);

type Sys = { key: string; name: string; answer: (r: Row) => string | null };
const systems: Sys[] = [
  { key: "tfidf", name: "TF-IDF + strict check (app default)", answer: (r) => r.tfidf },
  { key: "shipped", name: "Embeddings + strict check, app path, service calibration as shipped (0.78/0.92)", answer: (r) => r.shipped },
  { key: "open", name: "Embeddings + strict check, app path, gate fully open (CAL_LOW 0)", answer: (r) => r.open },
  { key: "e5strict", name: "e5 top-1 only, then strict check (no TF-IDF)", answer: (r) => r.e5Strict },
  { key: "e5alone", name: `e5 alone, no strict check, raw bar ${fit.th} fitted on validation${fit.met ? "" : " (never reached 90% precision)"} (NOT allowed in app)`, answer: (r) => (r.e5Raw >= fit.th ? r.e5Top : null) },
];

const metrics = (rs: Row[], s: Sys) => {
  const m = matchMetrics(rs.map((r) => ({ expect: r.expect, answer: s.answer(r) })));
  return { n: m.n, positives: m.tp + m.fn, right: m.tp, wrong: m.fp, precision: m.precision, recall: m.recall };
};
const kinds = ["paraphrase", "informal", "code-switch", "unaccented", "negated", "related", "other"];
const report = Object.fromEntries(SETS.map((set) => {
  const rs = data[set];
  const pos = rs.filter((r) => r.expect);
  return [set, {
    overall: Object.fromEntries(systems.map((s) => [s.key, metrics(rs, s)])),
    byKind: Object.fromEntries(kinds.map((k) => [k, Object.fromEntries(systems.map((s) => [s.key, metrics(rs.filter((r) => r.kind === k), s)]))])),
    byLang: Object.fromEntries(LANGS.map((l) => [l, Object.fromEntries(systems.map((s) => [s.key, metrics(rs.filter((r) => r.lang === l), s)]))])),
    wrongAnswers: Object.fromEntries(systems.map((s) => [s.key, rs.filter((r) => s.answer(r) && s.answer(r) !== r.expect).map((r) => ({ id: r.id, lang: r.lang, kind: r.kind, expect: r.expect, got: s.answer(r), text: r.text }))])),
    retrieval: {
      positives: pos.length,
      e5Top1Right: pos.filter((r) => r.e5Top === r.expect).length,
      plainTfidfTop1Right: pos.filter((r) => r.plainTop === r.expect).length,
      tfidfStrictMissed: pos.filter((r) => r.tfidf !== r.expect).length,
      missedButE5Top1Right: pos.filter((r) => r.tfidf !== r.expect && r.e5Top === r.expect).length,
      e5PassesStrictWhereTfidfNot: rs.filter((r) => r.e5Strict && !r.tfidfStrictAny).length,
      answersChangedByEmbeddings: rs.filter((r) => r.open !== r.tfidf || r.shipped !== r.tfidf).length,
    },
    rawCosine: { positivesRightMin: Math.min(...pos.filter((r) => r.e5Top === r.expect).map((r) => r.e5Raw)), negativesMax: Math.max(...rs.filter((r) => !r.expect).map((r) => r.e5Raw)) },
  }];
}));

writeFileSync(path.resolve(OUT), JSON.stringify({ generatedAt: new Date().toISOString(), developmentRun: true, sealedSetsUsed: false, model: "intfloat/multilingual-e5-small", e5AloneBar: fit, systems: systems.map(({ key, name }) => ({ key, name })), report, rows: Object.fromEntries(SETS.map((s) => [s, data[s].map(({ id, lang, kind, expect, tfidf, shipped, open, e5Top, e5Raw, e5Strict, plainTop }) => ({ id, lang, kind, expect, tfidf, shipped, open, plainTop, e5Top, e5Raw: Math.round(e5Raw * 10000) / 10000, e5Strict }))])) }, null, 2) + "\n");
for (const set of SETS) {
  console.log(`\n== ${set}`);
  for (const s of systems) { const m = report[set].overall[s.key]; console.log(`${s.name}: right ${m.right}/${m.positives}, wrong ${m.wrong}, P ${(m.precision * 100).toFixed(1)}%, R ${(m.recall * 100).toFixed(1)}%`); }
  console.log(report[set].retrieval, report[set].rawCosine);
}
