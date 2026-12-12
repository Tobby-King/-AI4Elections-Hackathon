import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-staff-"));
process.env.TABBAT_DEMO_TRAFFIC = "off";
process.env.MONITOR_SCHEDULER = "off";
process.env.MONITOR_SAMPLE_LIVE = "off";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_AUTH_TOKEN;

import { formOf, isSignedOut, openTicket } from "../src/app/review/keep";
import * as I from "../src/lib/insights";
import * as M from "../src/lib/monitor";
import { ingest, pruneMonitor } from "../src/lib/monitor/engine";
import { imagesDir } from "../src/lib/monitor/images";
import { isPartisan, isVotingTerm } from "../src/lib/monitor/safety";
import { loadMonitor } from "../src/lib/monitor/store";
import { scopeOf } from "../src/lib/scope";
import { ANY, safeCounts } from "../src/lib/small-groups";
import * as T from "../src/lib/tabbat";

const review = readFileSync("src/app/review/ReviewClient.tsx", "utf8");

// --- Review page (H1, H2, M9, M10) ------------------------------------------
test("H1: a refresh never refills the review form; only opening a ticket or Redraft does", () => {
  assert.doesNotMatch(review, /\[item\.draft\]/, "no effect may follow the refreshed draft");
  assert.equal(review.match(/formOf\(/g)?.length, 2, "one fill on open, one on Redraft");
  const f = formOf({ claim: "c", rating: "misleading", summaryEn: "s", reply: { en: "r", ha: "h" }, evidence: [], generator: "template", createdAt: "" });
  assert.deepEqual([f.claim, f.rating, f.summary.en, f.summary.ha, f.reply, f.dirty], ["c", "misleading", "s", "h", "r", false]);
});

test("H2: a riskier message cannot take the place of the open ticket", () => {
  const a = { id: "a" }, b = { id: "b" };
  assert.equal(openTicket([b, a], "a", a)?.id, "a");
  assert.equal(openTicket([b], "a", a)?.id, "a", "stays even after it left the list");
  assert.equal(openTicket([b], null, a), undefined);
  assert.equal(openTicket([b], "c", a), undefined);
  assert.doesNotMatch(review, /\?\? \(status === "open" \? items\[0\]/);
});

test("M9 and M10: dismiss shows its error, and the server's signed-out reply is recognised", () => {
  assert.match(review, /\/dismiss`[\s\S]{0,160}catch \(e\) \{\s*failed\(e\)/);
  assert.equal(isSignedOut(new Error("sign in as a fact-checker first")), true);
  assert.equal(isSignedOut(new Error("sign in as an issuer first")), true);
  assert.equal(isSignedOut(new Error("No connection. Please try again.")), false);
});

// --- Small groups (M1) ------------------------------------------------------
const OUT = ["verified", "altered", "outdated", "factcheck", "unverified"], CH = ["web", "whatsapp", "telegram", "sms", "ussd", "x"], LG = ["en", "pcm", "ha", "yo", "ig"];
function views(m: Record<string, number>) {
  const real = (p: string[]) => Object.entries(m).reduce((a, [k, n]) => a + (k.split("|").every((x, i) => p[i] === ANY || p[i] === x) ? n : 0), 0);
  const out: { p: string[]; real: number; shown: number | null }[] = [];
  const f = safeCounts(m, 5);
  for (const o of [ANY, ...OUT]) for (const c of [ANY, ...CH]) for (const l of [ANY, ...LG]) out.push({ p: [o, c, l], real: real([o, c, l]), shown: f(o, c, l) });
  return out;
}
/** Every shown number is an equation. Solve them all and list the small groups that come out as one number. */
function derivable(m: Record<string, number>) {
  const keys = Object.keys(m);
  const row = (p: string[]) => keys.map((k) => (k.split("|").every((x, i) => p[i] === ANY || p[i] === x) ? 1 : 0) as number);
  const v = views(m);
  const basis: { at: number; r: number[] }[] = [];
  const red = (r: number[]) => { for (const b of basis) { const f = r[b.at]; if (Math.abs(f) > 1e-9) r = r.map((x, i) => x - f * b.r[i]); } return r; };
  for (const x of v) {
    if (x.shown === null || !x.real) continue;
    const r = red(row(x.p));
    const at = r.findIndex((y) => Math.abs(y) > 1e-7);
    if (at >= 0) basis.push({ at, r: r.map((y) => y / r[at]) });
  }
  return v.filter((x) => x.real > 0 && x.real < 5 && red(row(x.p)).every((y) => Math.abs(y) < 1e-6)).map((x) => x.p.join("|"));
}

test("M1: no mix of shown numbers gives a hidden one away (60 made-up data sets)", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let hidden = 0;
  for (let i = 0; i < 60; i++) {
    const m: Record<string, number> = {};
    const n = 3 + Math.floor(rnd() * 45);
    for (let j = 0; j < n; j++) m[`${OUT[Math.floor(rnd() * 5)]}|${CH[Math.floor(rnd() * 6)]}|${LG[Math.floor(rnd() * 5)]}`] = 1 + Math.floor(rnd() ** 3 * 40);
    for (const x of views(m)) {
      if (x.real > 0 && x.real < 5) { hidden++; assert.equal(x.shown, null); }
      else if (x.shown !== null) assert.equal(x.shown, x.real, "a shown number is the true one");
    }
    assert.deepEqual(derivable(m), []);
  }
  assert.ok(hidden > 300, "the data sets really had small groups");
});

test("M1: the check can fail: plain hiding of groups under 5 is caught", () => {
  const m = { "verified|web|en": 20, "verified|sms|en": 3 };
  const f = safeCounts(m, 5);
  assert.equal(f("verified", "sms", "en"), null);
  assert.ok(f(ANY, ANY, ANY) === null || f(ANY, "web", ANY) === null, "total and web together would give SMS away");
  // Two hidden groups that can only be 1 and 1, or 4 and 4, are protected too.
  for (const n of [1, 4]) {
    const g = safeCounts({ "verified|web|en": 20, "verified|sms|en": n, "verified|x|en": n }, 5);
    assert.ok(g(ANY, ANY, ANY) === null || g(ANY, "web", ANY) === null, `${n} and ${n}`);
  }
});

const plan = (p: Partial<I.WidgetPlan>) => I.resolveWidget(I.normalizePlan(p)!);
function withMetrics<X>(m: Record<string, number>, fn: () => X): X {
  const st = T.db().state;
  const old = st.metrics;
  st.metrics = m;
  try { return fn(); } finally { st.metrics = old; }
}

test("M1: widgets never send a value or total next to a hidden number", () => {
  withMetrics({ "verified|web|en": 20, "verified|sms|en": 3, "altered|web|en": 9, "altered|x|ha": 2 }, () => {
    const one = plan({ dataset: "checks", channel: "sms" });
    assert.equal(one.value, null);
    assert.equal("total" in one, false, "the single number is not sent as a total either");
    const bar = plan({ dataset: "checks", groupBy: ["channel"] });
    assert.equal(bar.suppressed, true);
    assert.equal("total" in bar, false);
    const all = plan({ dataset: "checks" }).value;
    const seen = bar.rows!.reduce((a, r) => a + (r.value ?? 0), 0);
    const left = bar.rows!.filter((r) => r.value === null).length;
    if (all !== null && all !== undefined) assert.ok(left >= 2 && all - seen >= 5);
    const t = plan({ dataset: "checks", groupBy: ["outcome", "channel"] });
    assert.equal(t.total, t.matrix!.cells.flat().reduce((a: number, v) => a + (v ?? 0), 0), "a table's total adds only what is shown");
    assert.doesNotMatch(JSON.stringify([one, bar, t]), /"(value|total)":(3|2|23|34|11|14)\b/);
  });
});

test("M1: a filter and a grouping of the same kind use the same safe numbers", () => {
  withMetrics({ "verified|web|en": 20, "verified|sms|en": 12 }, () => {
    const b = plan({ dataset: "checks", groupBy: ["channel"], channel: "sms" });
    assert.equal(b.rows!.find((r) => r.key === "sms")!.value, 12);
    assert.equal(b.rows!.find((r) => r.key === "web")!.value, 0);
    assert.equal(b.total, 12);
  });
});

// --- Open claims (M2) -------------------------------------------------------
test("M2: open claims by state or risk leave out closed tickets; by status shows all", async () => {
  for (const text of ["Zebra Bridge polling unit in Kano will open at midnight for voters", "Collation officers in Lagos say voters need a library card and two photos", "Polling unit at Mango Street in Benue has been moved to a church, go there early"]) await T.verify(text, { channel: "web" });
  const open = T.queue("open");
  assert.equal(open.length, 3);
  T.dismiss(open[0].id, "t", "x");
  for (const d of ["region", "risk", "lang", "channel"] as const) {
    const w = plan({ dataset: "queue", groupBy: [d] });
    assert.equal(w.total, 2, d);
    assert.match(w.title, /^Open claims by/);
  }
  assert.equal(plan({ dataset: "queue" }).value, 2);
  const s = plan({ dataset: "queue", groupBy: ["status"] });
  assert.deepEqual(s.rows!.map((r) => [r.key, r.value]), [["open", 2], ["dismissed", 1]]);
});

// --- Ask (M3) ---------------------------------------------------------------
const first = (q: string) => { const p = I.rulePlan(q).widgets; return { ds: p.map((w) => w.dataset), by: p.map((w) => w.groupBy.join()), out: p.map((w) => w.outcome) }; };

test("M3: 'not verified' means unverified", () => {
  for (const q of ["How many messages were NOT verified?", "messages not yet verified", "How many weren't verified?", "Which messages could not be verified by channel", "unverified messages by channel"]) assert.ok(first(q).out.every((o) => o === "unverified"), q);
  assert.ok(first("verified messages by channel").out.includes("verified"));
});

test("M3: risk, dismissed tickets and published fact-checks get their own answer", () => {
  assert.ok(first("Open claims by risk").by.includes("risk"));
  assert.deepEqual(first("how many dismissed tickets"), { ds: ["queue"], by: ["status"], out: ["any"] });
  for (const q of ["published fact-checks", "How many fact-checks have been published?", "Fact-checks by rating"]) assert.ok(first(q).ds.every((d) => d === "factchecks"), q);
});

test("M3: a question about a time is told that only all-time totals are kept", async () => {
  for (const q of ["How many messages today?", "Messages checked yesterday", "altered messages in the last hour", "What did voters get told this week?", "WhatsApp messages in the past 3 days", "Checks since Monday"]) {
    const a = await I.answer(q);
    assert.match(a.summary, /only keeps all-time totals/, q);
    const ev: I.StreamEvent[] = [];
    await I.streamAnswer(q, (e) => ev.push(e));
    const meta = ev.find((e) => e.type === "meta");
    assert.ok(meta?.type === "meta" && /only keeps all-time totals/.test(meta.summary), q);
  }
  assert.doesNotMatch((await I.answer("Altered messages by channel")).summary, /all-time/);
  assert.equal(I.timeNote("what is spreading in the last hour", [{ dataset: "trends" }, { dataset: "queue" }]), "");
  assert.match(I.timeNote("what is spreading today", [{ dataset: "trends" }]), /last hour only/);
});

test("M3: every suggestion and follow-up Tabbat offers is answered with what it says", async () => {
  const want: Record<string, [ds: string, by: string, filter?: string]> = {
    "What did voters get told?": ["checks", "outcome"],
    "How do messages reach us?": ["checks", "channel"],
    "Altered messages by channel": ["checks", "channel", "altered"],
    "Which languages are people using?": ["checks", "lang"],
    "What is spreading right now?": ["trends", ""],
    "How big is the review queue by state?": ["queue", "region"],
    "Is the registry intact?": ["chain", ""],
    "How accurate is Tabbat?": ["evaluation", ""],
    "Is our own model connected?": ["connections", ""],
    "Compare WhatsApp and SMS": ["checks", "channel"],
    "Which state has the most open claims?": ["queue", "region"],
    "Open claims by risk": ["queue", "risk"],
    "Signed notices by issuer": ["registry", "issuer"],
    "Signed notices by status": ["registry", "status"],
    "How many outdated notices were checked?": ["checks", "", "outdated"],
    "Fact-checks by rating": ["factchecks", "rating"],
    "Messages checked by channel": ["checks", "channel"],
  };
  const src = readFileSync("src/lib/insights.ts", "utf8");
  const follow = [...src.slice(src.indexOf("const FOLLOW_UPS"), src.indexOf("function ruleFollowUps")).matchAll(/"([A-Z][^"]+)"/g)].map((x) => x[1]);
  assert.ok(follow.length > 10);
  for (const q of [...I.SUGGESTIONS, ...follow]) {
    assert.ok(want[q], `no expectation for "${q}"`);
    assert.equal(scopeOf(q), null, q);
    const [ds, by, filter] = want[q];
    assert.ok(I.rulePlan(q).widgets.some((w) => w.dataset === ds && w.groupBy.join() === by && (!filter || w.outcome === filter)), q);
    assert.equal(I.timeNote(q, I.rulePlan(q).widgets), "", q);
  }
});

// --- Monitoring approvals (M4, M5, M6) ---------------------------------------
async function rumour(text: string) {
  const w = M.saveWatchlist({ name: "Voting places", terms: ["polling unit"] }, "t");
  const got = await ingest(w.id, [{ source: "web", outlet: "Test page", url: `https://t.example/${Math.random()}`, text }]);
  return { w, id: got.rumoursTouched[0] };
}
const factChecks = () => T.db().state.factChecks.length;
const TEXT = "Verdict: False.\n\nThe polling unit has not moved.";

test("M4: one rumour gets one fact-check, and a dismissed rumour gets none", async () => {
  const { id } = await rumour("URGENT: INEC has moved the polling unit at Kumquat Square into a church");
  const n = factChecks();
  const d1 = await M.createDraft(id, { action: "debunk" }, "ann");
  const d2 = await M.createDraft(id, { action: "debunk" }, "ben");
  await M.approveDraft(id, d1.id, "ann", { body: TEXT });
  await assert.rejects(M.approveDraft(id, d2.id, "ben", { body: TEXT }), /already has a published fact-check/);
  assert.equal(factChecks(), n + 1);

  const other = await rumour("URGENT: INEC has cancelled the polling unit at Papaya Road, thugs will attack voters");
  const d3 = await M.createDraft(other.id, { action: "debunk" }, "ann");
  M.setRumourStatus(other.id, "dismissed", undefined, "ben");
  await assert.rejects(M.approveDraft(other.id, d3.id, "ann", { body: TEXT }), /dismissed/);
  assert.equal(factChecks(), n + 1);
});

test("M5: a second approver is told, and the first text is kept", async () => {
  const { id } = await rumour("URGENT: INEC has cancelled the polling unit at Guava Lane, do not come out");
  const d = await M.createDraft(id, { action: "statement" }, "ann");
  const both = await Promise.allSettled([M.approveDraft(id, d.id, "ann", { body: "First text." }), M.approveDraft(id, d.id, "ben", { body: "Second text." })]);
  assert.equal(both[0].status, "fulfilled");
  assert.match(String((both[1] as PromiseRejectedResult).reason), /Already approved by someone else/);
  const kept = loadMonitor().rumours.find((r) => r.id === id)!.drafts.find((x) => x.id === d.id)!;
  assert.equal(kept.body, "First text.");
  assert.equal(kept.approvedBy, "ann");
});

test("M6: no draft with a [check: …] part can be approved, whatever the action", async () => {
  const { id } = await rumour("URGENT: INEC has cancelled the polling unit at Lychee Close, do not come out");
  for (const action of ["share-factcheck", "debunk", "reply-x", "statement", "correction", "report-platform", "alert-inec", "monitor", "custom"] as const) {
    const d = await M.createDraft(id, { action, instructions: "short" }, "ann");
    for (const patch of [{ body: "Fine. [check: the date]" }, { title: "About [Check: name]", body: "Fine." }]) {
      await assert.rejects(M.approveDraft(id, d.id, "ann", patch), /must confirm/, action);
    }
    assert.equal(loadMonitor().rumours.find((r) => r.id === id)!.drafts.find((x) => x.id === d.id)!.status, "draft");
  }
  const s = await M.createDraft(id, { action: "statement" }, "ann");
  assert.equal((await M.approveDraft(id, s.id, "ann", { title: "Notice", body: "Fine." })).status, "approved");
});

// --- Saved pictures ----------------------------------------------------------
const pic = (c: string, ext = "jpg", pre = "") => {
  const name = `${pre}${c.repeat(24)}.${ext}`;
  writeFileSync(path.join(imagesDir(), name), "x");
  return name;
};
const there = (f: string) => existsSync(path.join(imagesDir(), f));

test("deleting a topic, or a post passing its time, deletes its pictures unless another post uses them", async () => {
  const a = await rumour("URGENT: INEC has cancelled the polling unit at Melon Way, stay at home");
  const b = await rumour("URGENT: INEC has cancelled the polling unit at Cherry Hill, stay at home");
  const of = (wid: string) => loadMonitor().findings.find((f) => f.watchlistId === wid)!;
  const shared = pic("a"), onlyA = pic("b", "png", "shot_"), onlyB = pic("c");
  of(a.w.id).shot = onlyA;
  of(a.w.id).media = [{ url: "https://p.example/1", kind: "image", copy: shared }];
  of(b.w.id).media = [{ url: "https://p.example/1", kind: "image", copy: shared }, { url: "https://p.example/2", kind: "image", copy: onlyB }];
  M.deleteWatchlist(a.w.id, "t");
  assert.deepEqual([there(shared), there(onlyA), there(onlyB)], [true, false, true]);
  of(b.w.id).fetchedAt = new Date(Date.now() - 40 * 86_400_000).toISOString();
  // Left behind earlier: an old one goes, a new one and a file that is not ours stay.
  const old = pic("d"), recent = pic("e");
  utimesSync(path.join(imagesDir(), old), 1, 1);
  writeFileSync(path.join(imagesDir(), "notes.txt"), "x");
  pruneMonitor();
  assert.deepEqual([there(shared), there(onlyB), there(old), there(recent), there("notes.txt")], [false, false, false, true, true]);
});

test("a bad retention setting does not delete every post", async () => {
  const { w } = await rumour("URGENT: INEC has cancelled the polling unit at Plum Street, stay at home");
  process.env.MONITOR_RETENTION_DAYS = "abc";
  try { pruneMonitor(); } finally { delete process.env.MONITOR_RETENTION_DAYS; }
  assert.ok(loadMonitor().findings.some((f) => f.watchlistId === w.id));
});

// --- Topics -------------------------------------------------------------------
test("topic switches must be true or false", () => {
  for (const active of ["false", 0, null, {}]) assert.throws(() => M.saveWatchlist({ name: "A", terms: ["polling unit"], active: active as never }, "t"), /true or false/);
  assert.throws(() => M.saveWatchlist({ name: "A", terms: ["polling unit"], sources: { news: "no" as never } }, "t"), /true or false/);
  assert.equal(M.saveWatchlist({ name: "A", terms: ["polling unit"], active: false }, "t").active, false);
});

test("every search term must be about voting, and party and candidate names are refused", () => {
  assert.throws(() => M.saveWatchlist({ name: "A", terms: ["PVC", "Some Person"] }, "t"), /does not follow people/);
  for (const bad of [["PVC", "A.P.C"], ["#VoteForAda"], ["PVC Tinubu"], ["PVC Atiku"], ["PVC Peter Obi"], ["PVC Kwankwaso"], ["LP polling unit"]]) assert.throws(() => M.saveWatchlist({ name: "A", terms: bad }, "t"), /nonpartisan/, bad.join());
  assert.throws(() => M.saveWatchlist({ name: "A", terms: ["PVC"], context: ["Kwankwaso"] }, "t"), /nonpartisan/);
  for (const ok of ["polling unit", "#PollingUnitKano", "voter card", "election date", "rumfar zaɓe", "BVAS"]) { assert.equal(isPartisan(ok), false, ok); assert.equal(isVotingTerm(ok), true, ok); }
});

test("a sample topic with an older term can still be paused", async () => {
  process.env.MONITOR_SAMPLE = "";
  const st = loadMonitor();
  st.watchlists.push({ id: "wl_s", name: "Cards (sample)", kind: "topic", terms: ["voter card", "wristband"], context: [], sources: { news: false, x: false, telegram: [], sites: [] }, alertLevel: "high", active: true, createdAt: "", createdBy: "system", sample: true });
  assert.equal(M.saveWatchlist({ name: "Cards (sample)", terms: ["voter card", "wristband"], active: false }, "t", "wl_s").active, false);
  assert.throws(() => M.saveWatchlist({ name: "Cards (sample)", terms: ["voter card", "wristband", "Some Person"] }, "t", "wl_s"), /does not follow people/);
});

// --- Long posts in Monitoring --------------------------------------------------
test("a monitored post too long to read whole is kept for staff and never checked, so padding cannot hide false words", async () => {
  const w = M.saveWatchlist({ name: "Long posts", terms: ["polling unit"] }, "t");
  const notice = T.queue("all")[0]?.text ?? "INEC: the polling unit at Zebra Bridge opens at 8:30am.";
  const long = `${notice} ${"Please read this carefully. ".repeat(160)} The polling unit has moved to the market and the election is now on Sunday.`;
  assert.ok(long.length > 4000);
  const got = await ingest(w.id, [{ source: "web", outlet: "Long page", url: "https://t.example/long", text: long }]);
  assert.equal(got.added, 1);
  const f = loadMonitor().findings.find((x) => x.url === "https://t.example/long")!;
  assert.equal(f.tooLong, true);
  assert.equal(f.outcome, "unverified");
  assert.equal(f.checkCode, undefined);
  assert.ok(f.text.endsWith("now on Sunday."), "the end of the post is kept, not cut");
  const huge = await ingest(w.id, [{ source: "web", outlet: "Huge page", url: "https://t.example/huge", text: `polling unit ${"x ".repeat(15_000)}` }]);
  assert.equal(huge.added, 1);
  const h = loadMonitor().findings.find((x) => x.url === "https://t.example/huge")!;
  assert.deepEqual([h.tooLong, h.cut, h.text.length <= 20_000], [true, true, true]);
  assert.doesNotMatch(readFileSync("scripts/monitor-worker.mts", "utf8"), /slice\(0, 4000\)/);
  assert.doesNotMatch(readFileSync("src/lib/monitor/engine.ts", "utf8"), /slice\(0, 4000\)/);
});

// --- Small groups together with the transparency page ---------------------------
test("M1: Ask Tabbat adds no leak to what the transparency page shows, and one shared choice has none", () => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const keyRow = (keys: string[], p: string[]) => keys.map((k) => (k.split("|").every((x, i) => p[i] === ANY || p[i] === x) ? 1 : 0) as number);
  const solver = (keys: string[], rows: string[][]) => {
    const basis: { at: number; r: number[] }[] = [];
    const red = (r: number[]) => { for (const b of basis) { const f = r[b.at]; if (Math.abs(f) > 1e-9) r = r.map((x, j) => x - f * b.r[j]); } return r; };
    for (const p of rows) { const r = red(keyRow(keys, p)); const at = r.findIndex((y) => Math.abs(y) > 1e-7); if (at >= 0) basis.push({ at, r: r.map((y) => y / r[at]) }); }
    return (p: string[]) => red(keyRow(keys, p)).every((y) => Math.abs(y) < 1e-6);
  };
  let small = 0, pageAlone = 0;
  for (let i = 0; i < 80; i++) {
    const m: Record<string, number> = {};
    const n = 3 + Math.floor(rnd() * 45);
    for (let j = 0; j < n; j++) m[`${OUT[Math.floor(rnd() * 5)]}|${CH[Math.floor(rnd() * 6)]}|${LG[Math.floor(rnd() * 5)]}`] = 1 + Math.floor(rnd() ** 3 * 40);
    const keys = Object.keys(m);
    const page = withMetrics(m, () => I.transparencyShows());
    const f = safeCounts(m, 5, page);
    const ask = views(m).filter((x) => x.real > 0 && f(x.p[0], x.p[1], x.p[2]) !== null).map((x) => x.p);
    const fromPage = solver(keys, page), together = solver(keys, [...page, ...ask]);
    // The fix asked of tabbat.ts: the page shows Ask Tabbat's own choice of single groups.
    const own = safeCounts(m, 5);
    const shared = solver(keys, views(m).filter((x) => x.real > 0 && own(x.p[0], x.p[1], x.p[2]) !== null).map((x) => x.p));
    for (const x of views(m)) {
      if (!(x.real > 0 && x.real < 5)) continue;
      small++;
      if (fromPage(x.p)) pageAlone++;
      else assert.equal(together(x.p), false, `${x.p.join("|")} = ${x.real}: Ask Tabbat made it worse`);
      assert.equal(shared(x.p), false, `${x.p.join("|")} = ${x.real} with one shared choice`);
    }
  }
  assert.ok(small > 300);
  console.log(`# small groups ${small}; given away by the transparency page's own numbers (with known zeros): ${pageAlone}`);
});

test("every measured percentage in Ask Tabbat says how many it was measured on, and precision comes with recall", () => {
  const w = plan({ dataset: "evaluation" });
  assert.ok(w.stats?.length, "evaluation data is present");
  for (const s of w.stats!) {
    if (!/%$/.test(s.value) || /^Forwarded notices/.test(s.label)) continue;
    assert.match(s.foot ?? "", /\d+ (tampered copies|messages|items|questions|samples)/, s.label);
    if (/precision/i.test(s.label)) assert.match(s.foot ?? "", /recall \d/, s.label);
  }
});

test("Ask Tabbat sends a pasted message to the checker at /check, not the home page", () => {
  const withText = scopeOf("Is this true: INEC says all polling units in Surulere have moved to the LGA secretariat");
  assert.equal(withText?.kind, "check");
  for (const a of withText!.actions) assert.match(a.href ?? "", /^\/check(\?text=|$)/, a.label);
  const bare = scopeOf("check this");
  for (const a of bare?.actions ?? []) if (a.href) assert.match(a.href, /^\/check(\?|$)/, a.label);
});
