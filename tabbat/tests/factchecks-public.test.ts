/**
 * The public fact-checks are real articles by named outlets. They are switched
 * off: none loads until an outlet gives written permission AND the server sets
 * TABBAT_PUBLIC_FACTCHECKS=on. The entries in the file must still be clean:
 * each says who checked it, when, and where to read it, and stays nonpartisan.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ALL_PUBLIC_FACTCHECKS, LICENCE, PUBLIC_SWITCH, hasPermission, licenceAllows, licenceOf, loadedPublicFactChecks, type LicenceKey } from "../src/lib/factchecks-public";
import { SEED_FACTCHECKS } from "../src/lib/seed-data";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-public-fc-"));
delete process.env[PUBLIC_SWITCH];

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
const texts = (f: (typeof ALL_PUBLIC_FACTCHECKS)[number]) => [f.claim, f.summary.en, f.source.name, ...f.variants.map((v) => v.text)];
const KEYS = Object.keys(LICENCE) as LicenceKey[];

test("every public fact-check in the file names its outlet, date and https link, and has a summary", () => {
  // Checked even though none is loaded, so an outlet is ready the day it gives permission.
  assert.equal(ALL_PUBLIC_FACTCHECKS.length, 35);
  const ids = new Set([...SEED_FACTCHECKS.map((f) => f.id)]);
  const urls = new Set<string>();
  for (const f of ALL_PUBLIC_FACTCHECKS) {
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

test("no public fact-check in the file names a party or a candidate", () => {
  for (const f of ALL_PUBLIC_FACTCHECKS) for (const t of texts(f)) assert.ok(!partisan(t), `${f.id}: ${t}`);
  // The lists themselves work.
  assert.ok(partisan("The APC says") && partisan("a labour party statement") && partisan("TINUBU said"));
  assert.ok(!partisan("vote with the new app") && !partisan("INEC said"));
});

test("every entry has a licence record, and no outlet has recorded permission", () => {
  for (const f of ALL_PUBLIC_FACTCHECKS) assert.ok(licenceOf(f), `${f.id} has no licence record`);
  assert.equal(ALL_PUBLIC_FACTCHECKS.filter((f) => licenceOf(f) === "CDD").length, 22);
  // 12 by DUBAWA and one FactCheckHub piece that DUBAWA republished on its own site.
  assert.equal(ALL_PUBLIC_FACTCHECKS.filter((f) => licenceOf(f) === "DUBAWA").length, 13);
  const fch = ALL_PUBLIC_FACTCHECKS.find((f) => f.id === "pub-fch-vote-without-pvc")!;
  assert.match(fch.source.name, /FactCheckHub.*DUBAWA/);
  for (const k of KEYS) {
    assert.equal(LICENCE[k].allowed, false, k);
    assert.equal(LICENCE[k].permission, undefined, k);
    assert.ok(LICENCE[k].why.trim(), k);
  }
  assert.match(LICENCE.DUBAWA.terms!, /^https:\/\/dubawa\.org\/terms-of-use\/$/);
  for (const f of ALL_PUBLIC_FACTCHECKS) assert.equal(licenceAllows(f), false, f.id);
  // The rule itself: allowed needs a dated permission that names who gave it.
  const base = { site: "x.org", checked: "2026-12-10", why: "test" };
  assert.equal(hasPermission({ ...base, allowed: true }), false);
  assert.equal(hasPermission({ ...base, allowed: false, permission: { date: "2026-12-10", by: "Editor" } }), false);
  assert.equal(hasPermission({ ...base, allowed: true, permission: { date: "soon", by: "Editor" } }), false);
  assert.equal(hasPermission({ ...base, allowed: true, permission: { date: "2026-12-10", by: " " } }), false);
  assert.equal(hasPermission({ ...base, allowed: true, permission: { date: "2026-12-10", by: "Editor" } }), true);
  // An unknown site is never allowed.
  assert.equal(licenceAllows({ ...fch, source: { ...fch.source, url: "https://example.org/x" } }), false);
});

test("off by default: the archive is the 8 invented fact-checks, even with the switch on", async () => {
  assert.deepEqual(loadedPublicFactChecks({}), []);
  assert.deepEqual(loadedPublicFactChecks({ [PUBLIC_SWITCH]: "on" }), [], "the switch alone loads nothing");
  const T = await import("../src/lib/tabbat");
  const all = T.db().state.factChecks;
  assert.equal(all.length, SEED_FACTCHECKS.length);
  assert.equal(all.filter((f) => f.origin === "public").length, 0);
  // Their claims never come back as those entries or with an outlet's link.
  for (const f of ALL_PUBLIC_FACTCHECKS) {
    const r = await T.verify(f.claim, { channel: "web", enqueue: false });
    assert.notEqual(r.factCheck?.id, f.id, f.id);
    assert.equal(r.factCheck?.source.url, undefined, f.id);
  }
});

test("a data store that loaded public fact-checks before drops them on the next start", async () => {
  const T = await import("../src/lib/tabbat");
  const { resetDbCache } = await import("../src/lib/store");
  const d = T.db();
  d.state.factChecks.push(...ALL_PUBLIC_FACTCHECKS.map((f) => structuredClone(f)));
  d.save();
  resetDbCache();
  process.env[PUBLIC_SWITCH] = "on"; // still nothing: no permission is recorded
  try {
    const again = T.db();
    assert.notEqual(again, d, "the store was read again");
    assert.equal(again.state.factChecks.filter((f) => f.origin === "public").length, 0);
    assert.equal(again.state.factChecks.filter((f) => f.origin === "seed").length, SEED_FACTCHECKS.length);
    assert.ok(again.state.audit.some((a) => a.action === "public-factchecks.removed" && a.detail?.startsWith("35 ")));
    // It stays gone after one more start.
    resetDbCache();
    assert.equal(T.db().state.factChecks.filter((f) => f.origin === "public").length, 0);
  } finally {
    delete process.env[PUBLIC_SWITCH];
  }
});

test("with permission recorded and the switch on, an outlet loads with its name and link everywhere, and goes again when switched off", async () => {
  const T = await import("../src/lib/tabbat");
  const { resetDbCache } = await import("../src/lib/store");
  const { formatReply } = await import("../src/lib/whatsapp");
  const { smsReply } = await import("../src/lib/channels");
  const saved = { ...LICENCE.DUBAWA };
  try {
    Object.assign(LICENCE.DUBAWA, { allowed: true, permission: { date: "2026-12-10", by: "test only" } });
    // Permission without the switch: still nothing.
    resetDbCache();
    assert.equal(T.db().state.factChecks.filter((f) => f.origin === "public").length, 0);
    process.env[PUBLIC_SWITCH] = "on";
    resetDbCache();
    const loaded = T.db().state.factChecks.filter((f) => f.origin === "public");
    assert.equal(loaded.length, 13);
    assert.ok(loaded.every((f) => licenceOf(f) === "DUBAWA"), "CDD stays off");
    for (const f of loaded) {
      const outlet = f.source.name;
      const web = await T.verify(f.claim, { channel: "web", enqueue: false });
      assert.equal(web.factCheck?.id, f.id);
      assert.equal(web.factCheck?.source.url, f.source.url);
      assert.ok(web.body.includes(outlet), `${f.id} web`);
      assert.ok(formatReply(web).includes(f.source.url!), `${f.id} WhatsApp`);
      const sms = await smsReply(f.claim, "en");
      assert.ok(sms.length <= 459, `${f.id}: ${sms.length}`);
      assert.ok(sms.includes(outlet) && sms.endsWith(f.source.url!), `${f.id} SMS: ${sms}`);
      const r = await T.verify(f.claim, { channel: "x", enqueue: false });
      const x = T.botReplyText(r);
      assert.ok(x.length <= 280, `${f.id}: ${x.length}`);
      assert.ok(x.includes(outlet) && x.endsWith(f.source.url!), `${f.id} X: ${x}`);
      assert.ok(T.withSourceLink(r, r.short, 4000).endsWith(f.source.url!), `${f.id} Telegram`);
    }
    // A seed claim still gets the seed answer.
    assert.equal((await T.verify("INEC has postponed the 2027 presidential election to next week.", { channel: "web", enqueue: false })).factCheck?.id, "fc-postponed");
  } finally {
    LICENCE.DUBAWA = saved;
    delete process.env[PUBLIC_SWITCH];
  }
  resetDbCache();
  assert.equal(T.db().state.factChecks.filter((f) => f.origin === "public").length, 0, "switched off again");
});

test("the seed fact-checks are still marked invented", () => {
  for (const f of SEED_FACTCHECKS) assert.match(f.source.name, /\(synthetic\)/, f.id);
});
