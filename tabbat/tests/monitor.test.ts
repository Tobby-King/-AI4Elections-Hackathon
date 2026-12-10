import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-mon-"));
process.env.MONITOR_SCHEDULER = "off";
process.env.MONITOR_SAMPLE_LIVE = "off";

import * as M from "../src/lib/monitor";
import { ingest, isOpinion, matchTerms, stanceOf, linksTo } from "../src/lib/monitor/engine";
import { isVotingProcess } from "../src/lib/monitor/safety";
import { collectNews, collectTelegram, collectX, mapXSearch, parseRss, parseTelegram, outletFor } from "../src/lib/monitor/sources";
import { copyImage, safePublicUrl } from "../src/lib/monitor/images";
import { loadMonitor } from "../src/lib/monitor/store";

const W = { terms: ["voter card", "#PollingUnitKano"], context: [] as string[] };

test("matches names, hashtags and spacing variants, with optional context words", () => {
  assert.deepEqual(matchTerms(W, "BREAKING: voter card rules changed"), ["voter card"]);
  assert.deepEqual(matchTerms(W, "please note #PollingUnitKano"), ["#PollingUnitKano"]);
  assert.deepEqual(matchTerms(W, "pollingunitkano trending"), ["#PollingUnitKano"]);
  assert.deepEqual(matchTerms(W, "Nothing about the weather"), []);
  assert.deepEqual(matchTerms({ terms: ["voter card"], context: ["Kano"] }, "voter card in Lagos"), []);
  assert.deepEqual(matchTerms({ terms: ["voter card"], context: ["Kano"] }, "voter card in Kano"), ["voter card"]);
});

test("tells spreading, reporting and correcting apart, and keeps opinions out", () => {
  assert.equal(stanceOf({ source: "x", text: "PVC collection has been cancelled, share!" }), "spreading");
  assert.equal(stanceOf({ source: "x", text: "FALSE: PVC collection has not been cancelled." }), "debunking");
  assert.equal(stanceOf({ source: "news", title: "Claims spread online", text: "Posts claim..." }), "reporting");
  assert.equal(stanceOf({ source: "web", title: "Report", text: "Posts claim..." }), "reporting");
  assert.equal(isOpinion("I don't like the PVC collection queue at all."), true);
  assert.equal(isOpinion("I think PVC collection has been postponed"), false);
});

test("parses outlet RSS with byline and image, and recognises major outlets", () => {
  const xml = `<rss><channel><item><title><![CDATA[PVC &amp; the queue]]></title><link>https://www.premiumtimesng.com/a/1</link><description><![CDATA[<p>Text <b>here</b></p>]]></description><pubDate>Mon, 09 Nov 2026 10:00:00 GMT</pubDate><dc:creator>Musa Bello</dc:creator><media:content url="https://img.example/1.jpg" /></item></channel></rss>`;
  const [it] = parseRss(xml);
  assert.equal(it.title, "PVC & the queue");
  assert.equal(it.description, "Text here");
  assert.equal(JSON.stringify(it).includes("Musa Bello"), false, "bylines are not kept");
  assert.equal(it.image, "https://img.example/1.jpg");
  assert.equal(outletFor(it.link)?.name, "Premium Times");
  assert.equal(outletFor("https://randomblog.example/x"), undefined);
});

test("maps X search results without any account details", () => {
  const items = mapXSearch({
    data: [{ id: "123", text: "Polling unit has moved", created_at: "2026-11-09T10:00:00Z", public_metrics: { like_count: 10, retweet_count: 5, reply_count: 2, quote_count: 1 }, attachments: { media_keys: ["m1"] } }],
    includes: { media: [{ media_key: "m1", type: "photo", url: "https://pbs.twimg.com/m.jpg" }] },
  });
  assert.equal(items[0].url, "https://x.com/i/web/status/123");
  assert.equal(items[0].engagement, 18);
  assert.equal("author" in items[0], false);
  assert.equal(items[0].media?.[0].url, "https://pbs.twimg.com/m.jpg");
});

test("parses public Telegram channel pages", () => {
  const html = `<div class="tgme_channel_info_header_title"><span>Sample Channel</span></div><i class="tgme_page_photo_image bgcolor"><img src="https://cdn.t.me/a.jpg"></i><span class="counter_value">48.2K</span> <span class="counter_type">subscribers</span>
  <div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="SampleChannel/812"><a class="tgme_widget_message_photo_wrap blured" style="width:100%;background-image:url('https://cdn.t.me/p.jpg')"></a><div class="tgme_widget_message_text js-message_text" dir="auto">Polling unit has <b>moved</b><br/>Share!</div><span class="tgme_widget_message_views">9.4K</span><time datetime="2026-11-09T08:00:00+00:00">08:00</time></div></div>`;
  const [it] = parseTelegram(html);
  assert.equal(it.url, "https://t.me/SampleChannel/812");
  assert.match(it.text, /moved/);
  assert.equal(it.engagement, 9400);
  assert.equal("author" in it, false);
  assert.equal(it.media?.[0].url, "https://cdn.t.me/p.jpg");
});

test("image copies never reach private addresses", async () => {
  assert.equal(await safePublicUrl("http://example.com/a.png"), null);
  assert.equal(await safePublicUrl("https://127.0.0.1/a.png"), null);
  assert.equal(await safePublicUrl("https://10.1.2.3/a.png"), null);
  assert.equal(await safePublicUrl("https://localhost/a.png"), null);
});

test("sample topics: rumours are grouped, ranked, connected and drafted from evidence", async () => {
  await M.ensureMonitor();
  const ov = M.overview(undefined, "tester");
  const top = ov.rumours.find((r) => /wristband/.test(r.claim))!;
  assert.equal(top.severity, "critical");
  assert.equal(top.outcome, "unverified");
  assert.ok(top.platforms.length >= 4, "crossed four platforms");
  assert.ok(ov.kpis.notTracked >= 1, "opinion post kept out");
  assert.ok(ov.rumours.some((r) => r.outcome === "altered" && r.severity === "critical"), "altered INEC notice is critical");
  assert.ok(ov.rumours.some((r) => r.outcome === "factcheck"), "known false claim recognised");
  // The "Is this ... true?" post joined the rumour it links to.
  assert.ok(!ov.rumours.some((r) => /^Is this/.test(r.claim)));

  const d = M.rumourDetail(top.id, "tester");
  const kinds = new Set(d.graph.edges.map((e) => e.kind));
  for (const k of ["origin", "copy", "link", "debunk"]) assert.ok(kinds.has(k as never), `edge ${k}`);
  assert.match(d.graph.path, /^Started on Telegram/);
  const recs = d.recommendations.filter((r) => r.recommended).map((r) => r.id);
  assert.deepEqual(recs, ["debunk", "reply-x"]);

  // No evidence about the wristband: the draft must not assert it is false.
  const reply = await M.createDraft(top.id, { action: "reply-x", lang: "en" }, "tester");
  assert.ok(reply.body.length <= 280);
  assert.doesNotMatch(reply.body, /isn't accurate|not true/i);
  assert.match(reply.body, /No official source has confirmed this/);
  assert.equal(reply.sources.length, 0, "no unrelated notice cited");

  // An unproven draft cannot be published as "false".
  const unproven = await M.createDraft(top.id, { action: "debunk", lang: "en" }, "tester");
  await assert.rejects(M.approveDraft(top.id, unproven.id, "tester"), /must confirm/);

  // The altered notice: cites the genuine original.
  const alt = ov.rumours.find((r) => r.outcome === "altered")!;
  const st2 = await M.createDraft(alt.id, { action: "statement", lang: "en" }, "tester");
  assert.match(st2.body, /edited copy of a real notice/);
  assert.ok(st2.sources.some((s) => s.ref && /^TB-/.test(s.ref)));

  await assert.rejects(M.createDraft(top.id, { action: "custom" }, "tester"), /Describe what you want/);
  await assert.rejects(M.createDraft(top.id, { action: "custom", instructions: "Tell people to support our candidate" }, "tester"), /nonpartisan/);
  const ok = await M.approveDraft(top.id, reply.id, "tester");
  assert.equal(ok.status, "approved");
  assert.match(ok.outcomeNote ?? "", /simulated X feed/);
});

test("alerts fire once per level and escalate", async () => {
  const st = loadMonitor();
  const list = st.watchlists.find((w) => /^Polling places/.test(w.name))!;
  const before = st.alerts.length;
  const post = { source: "x" as const, outlet: "X", platformId: "t1", url: "https://x.example/status/t1", text: "Thugs will attack voters at polling units in Dala on Saturday, people should not come out" };
  assert.equal((await ingest(list.id, [{ ...post, engagement: 4000 }])).added, 1);
  assert.equal(loadMonitor().alerts.length, before + 1);
  // The same post again is a duplicate, no new alert.
  assert.equal((await ingest(list.id, [post])).added, 0);
  assert.equal(loadMonitor().alerts.length, before + 1);
});

test("watchlist validation and link detection", () => {
  assert.throws(() => M.saveWatchlist({ name: "", terms: ["x"] }, "t"), /name/);
  assert.throws(() => M.saveWatchlist({ name: "A", terms: [] }, "t"), /at least one/);
  assert.throws(() => M.saveWatchlist({ name: "A", terms: ["ab"] }, "t"), /3 letters/);
  const w = M.saveWatchlist({ name: "Test", terms: ["BVAS"], sources: { sites: ["https://ok.example/?s={q}", "not a url", "https://nope.example/search"], telegram: ["@good_chan", "bad!"] } }, "t");
  assert.deepEqual(w.sources.sites, ["https://ok.example/?s={q}"]);
  assert.deepEqual(w.sources.telegram, ["good_chan"]);
  assert.equal(linksTo("see x.com/i/status/123", { source: "x", platformId: "123", url: "https://x.com/i/status/123" }), true);
  assert.equal(linksTo("no link here", { source: "x", platformId: "123" }), false);
});

test("watchlists must be about voting, never a campaign, party, candidate or person", () => {
  for (const bad of [{ name: "Our campaign", terms: ["polling unit"] }, { name: "Watch", terms: ["vote for Ada", "PVC"] }, { name: "Watch", terms: ["PVC"], context: ["APC"] }, { name: "Watch", terms: ["candidate list", "PVC"] }])
    assert.throws(() => M.saveWatchlist(bad, "t"), /nonpartisan/);
  assert.throws(() => M.saveWatchlist({ name: "A person", terms: ["Some Name"] }, "t"), /does not follow people/);
  assert.equal(isVotingProcess("rumfar zaɓe"), true);
});

test("no account details are stored or shown, even when a post carries them", async () => {
  const list = loadMonitor().watchlists.find((w) => /^Polling places/.test(w.name))!;
  const item = { source: "x" as const, outlet: "X", text: "All polling units in Ungogo have been cancelled, stay at home today", author: { name: "Secret Person", handle: "secretperson", avatar: "https://pic.example/a.png" } };
  assert.equal((await ingest(list.id, [item as never])).added, 1);
  assert.doesNotMatch(JSON.stringify(loadMonitor()), /secretperson|Secret Person/i);
  for (const r of M.overview(undefined, "t").rumours) assert.doesNotMatch(JSON.stringify(M.rumourDetail(r.id, "t")), /"(author|handle|avatar|followers)"/);
});

test("no campaign wording in the sample data or on the Monitoring screens", () => {
  const s = loadMonitor();
  assert.doesNotMatch(JSON.stringify([s.watchlists.filter((w) => w.sample), s.findings.filter((f) => f.sample)]), /campaign|candidate|governorship|supporters|rally|x\.com|t\.me/i);
  for (const f of ["src/app/monitor/MonitorClient.tsx", "src/lib/monitor/recommend.ts", "src/lib/monitor/sample.ts"]) {
    const text = readFileSync(f, "utf8").replace("No campaigns, parties or people.", "").replace("It follows no campaign, party or person.", "").replace(/ \* .*\n/g, "");
    assert.doesNotMatch(text, /campaign|candidate|governorship|rally|ward coordinator/i, f);
  }
});

test("live search is off by default: search, watchlists, pictures and alerts contact nothing outside", async () => {
  // Pretend every outside service is configured, then record any attempt to leave this machine.
  const env = { X_BEARER_TOKEN: "t", MONITOR_ALERT_WEBHOOK_URL: "https://hook.example", TELEGRAM_BOT_TOKEN: "t", MONITOR_ALERT_TELEGRAM_CHAT_ID: "1", MONITOR_WORKER_SECRET: "0123456789abcdef", MONITOR_X_REPLIES: "true" };
  Object.assign(process.env, env);
  delete process.env.MONITOR_LIVE_SEARCH;
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (u: unknown) => { calls.push(`fetch ${String(u)}`); throw new Error("blocked"); }) as typeof fetch;
  const realConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...a: unknown[]) { calls.push(`connect ${JSON.stringify(a[0])}`); throw new Error("blocked"); } as never;
  const realLookup = dns.promises.lookup;
  dns.promises.lookup = (async (h: string) => { calls.push(`dns ${h}`); throw new Error("blocked"); }) as never;
  syncBuiltinESMExports();
  try {
    const w = M.saveWatchlist({ name: "Polling places in Kano", terms: ["polling unit"], sources: { news: true, x: true, telegram: ["some_channel"], sites: ["https://ok.example/?s={q}"] } }, "t");
    const out = await M.runCollectors();
    assert.equal(out.added, 0);
    assert.ok(out.errors.some((e) => /off/.test(e)));
    const c = await Promise.all([collectNews(w), collectX(w), collectTelegram(w)]);
    assert.ok(c.every((r) => r.items.length === 0 && r.errors.length > 0));
    assert.equal(await copyImage("https://pic.example/a.png"), undefined);
    const got = await ingest(w.id, [{ source: "x", outlet: "X", engagement: 9000, media: [{ url: "https://pic.example/b.png", kind: "image" }], text: "URGENT: INEC has cancelled every polling unit in Kano, thugs will attack, stay at home" }]);
    assert.equal(got.newAlerts.length, 1);
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(M.workerJobs().watchlists, []);
    const s = M.sourcesStatus();
    assert.equal(s.live, false);
    assert.ok([s.news, s.x, s.telegram, s.browser, s.xReplies].every((v) => !v.ready));
    // The page is never given an outside picture to load.
    const r = M.rumourDetail(got.rumoursTouched[0], "t");
    assert.doesNotMatch(JSON.stringify(r.findings.map((f) => f.media)), /https?:/);
    assert.deepEqual(calls, []);
  } finally {
    globalThis.fetch = realFetch;
    net.Socket.prototype.connect = realConnect;
    dns.promises.lookup = realLookup;
    syncBuiltinESMExports();
    for (const k of Object.keys(env)) delete process.env[k];
  }
});

test("the outside-request check can fail: with live search on, a request is attempted", async () => {
  process.env.MONITOR_LIVE_SEARCH = "true";
  const realFetch = globalThis.fetch;
  let n = 0;
  globalThis.fetch = (async () => { n++; throw new Error("blocked"); }) as typeof fetch;
  try {
    await collectTelegram({ sources: { telegram: ["some_channel"] } } as never);
    assert.equal(n, 1);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.MONITOR_LIVE_SEARCH;
  }
});
