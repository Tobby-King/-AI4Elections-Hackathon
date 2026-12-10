/**
 * The public fact-checks are real articles by named outlets. Each must say who
 * checked it, when, and where to read it, and must stay nonpartisan.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PUBLIC_FACTCHECKS } from "../src/lib/factchecks-public";
import { SEED_FACTCHECKS } from "../src/lib/seed-data";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-public-fc-"));

const RATINGS = ["false", "misleading", "missing-context", "true"];
/** Major Nigerian party acronyms. Capitals only, so words like "app" are not caught. */
const ACRONYMS = /\b(APC|PDP|LP|NNPP|APGA|ADC|SDP|YPP|ADP|PRP|ZLP|AAC|APM|APP|BP|NRM|AA)\b/;
/** Party names, well-known candidates and campaign slogans, in any case. */
const NAMES = new RegExp(
  [
    "All Progressives", "Peoples Democratic", "People's Democratic", "Labour Party", "New Nigeria Peoples", "Progressives Grand Alliance",
    "African Democratic Congress", "Social Democratic Party", "Young Progressives", "Action Alliance", "Accord Party", "Boot Party",
    "Tinubu", "Atiku", "Abubakar", "Peter Obi", "Obidient", "Kwankwaso", "Shettima", "Okowa", "Datti", "Buhari", "Jonathan",
    "Soludo", "Ighodalo", "Okpebholo", "Aiyedatiwa", "Adeleke", "Oyetola", "Ododo", "Uzodimma", "Renewed Hope", "Abbo",
  ].map((w) => `\\b${w}\\b`).join("|"),
  "i",
);
const partisan = (t: string) => ACRONYMS.test(t) || NAMES.test(t);
const texts = (f: (typeof PUBLIC_FACTCHECKS)[number]) => [f.claim, f.summary.en, f.source.name, ...f.variants.map((v) => v.text)];

test("every public fact-check names its outlet, date and https link, and has a summary", () => {
  assert.ok(PUBLIC_FACTCHECKS.length >= 30, `only ${PUBLIC_FACTCHECKS.length}`);
  const ids = new Set([...SEED_FACTCHECKS.map((f) => f.id)]);
  const urls = new Set<string>();
  for (const f of PUBLIC_FACTCHECKS) {
    assert.ok(!ids.has(f.id), `${f.id} is used twice`);
    ids.add(f.id);
    assert.equal(f.origin, "public", f.id);
    assert.ok(f.source.name.trim() && !/synthetic|demo/i.test(f.source.name), `${f.id} outlet`);
    assert.ok(f.source.label?.trim(), `${f.id} keeps the outlet's own label`);
    assert.match(f.source.url ?? "", /^https:\/\/[^\s"<>]+$/, `${f.id} link`);
    // One article (2019, DUBAWA) covered several claims; we keep only one of them, so links stay unique.
    assert.ok(!urls.has(f.source.url!), `${f.id} repeats a link`);
    urls.add(f.source.url!);
    const at = Date.parse(f.publishedAt);
    assert.ok(at > Date.parse("2019-01-01") && at < Date.parse("2026-12-09"), `${f.id} date`);
    assert.ok(RATINGS.includes(f.rating), `${f.id} rating`);
    assert.ok(f.claim.trim() && f.claim.length <= 300, `${f.id} claim`);
    assert.ok(f.summary.en.trim() && f.summary.en.length <= 300, `${f.id} summary`);
    assert.ok(f.variants.length >= 1, `${f.id} variants`);
  }
});

test("no public fact-check names a party or a candidate", () => {
  for (const f of PUBLIC_FACTCHECKS) for (const t of texts(f)) assert.ok(!partisan(t), `${f.id}: ${t}`);
  // The lists themselves work.
  assert.ok(partisan("The APC says") && partisan("a labour party statement") && partisan("TINUBU said"));
  assert.ok(!partisan("vote with the new app") && !partisan("INEC said"));
});

test("the seed fact-checks are still marked invented, and the public ones are not", () => {
  for (const f of SEED_FACTCHECKS) assert.match(f.source.name, /\(synthetic\)/, f.id);
});

test("the archive holds both, and a public answer shows its outlet and link", async () => {
  const T = await import("../src/lib/tabbat");
  const { formatReply } = await import("../src/lib/whatsapp");
  const all = T.db().state.factChecks;
  assert.equal(all.filter((f) => f.origin === "seed").length, SEED_FACTCHECKS.length);
  assert.equal(all.filter((f) => f.origin === "public").length, PUBLIC_FACTCHECKS.length);
  const f = PUBLIC_FACTCHECKS.find((x) => x.id === "pub-dubawa-extended-16-states")!;
  const r = await T.verify(f.claim, { channel: "web", enqueue: false });
  assert.equal(r.outcome, "factcheck");
  assert.equal(r.factCheck?.id, f.id);
  assert.equal(r.factCheck?.source.url, f.source.url);
  assert.match(r.body, /DUBAWA/);
  assert.ok(formatReply(r).includes(f.source.url!));
  // A seed claim still gets the seed answer.
  assert.equal((await T.verify("INEC has postponed the 2027 presidential election to next week.", { channel: "web", enqueue: false })).factCheck?.id, "fc-postponed");
});
