import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-mon-"));
process.env.MONITOR_SCHEDULER = "off";
process.env.MONITOR_SAMPLE_LIVE = "off";

import * as M from "../src/lib/monitor";
import { ingest, isOpinion, matchTerms, stanceOf, linksTo } from "../src/lib/monitor/engine";
import { mapXSearch, parseRss, parseTelegram, outletFor } from "../src/lib/monitor/sources";
import { cleanAuthor, safePublicUrl } from "../src/lib/monitor/images";
import { loadMonitor } from "../src/lib/monitor/store";

const W = { terms: ["Ngozi Adamu", "#NgoziForKano"], context: [] as string[] };

test("matches names, hashtags and spacing variants, with optional context words", () => {
  assert.deepEqual(matchTerms(W, "BREAKING: Ngozi Adamu has withdrawn"), ["Ngozi Adamu"]);
  assert.deepEqual(matchTerms(W, "supporters take note #NgoziForKano"), ["#NgoziForKano"]);
  assert.deepEqual(matchTerms(W, "ngoziforkano trending"), ["#NgoziForKano"]);
  assert.deepEqual(matchTerms(W, "Nothing about the candidate"), []);
  assert.deepEqual(matchTerms({ terms: ["Ngozi Adamu"], context: ["Kano"] }, "Ngozi Adamu in Lagos"), []);
  assert.deepEqual(matchTerms({ terms: ["Ngozi Adamu"], context: ["Kano"] }, "Ngozi Adamu in Kano"), ["Ngozi Adamu"]);
});

test("tells spreading, reporting and correcting apart, and keeps opinions out", () => {
  assert.equal(stanceOf({ source: "x", text: "Ngozi Adamu has withdrawn, share!" }), "spreading");
  assert.equal(stanceOf({ source: "x", text: "FALSE: Ngozi Adamu has not withdrawn." }), "debunking");
  assert.equal(stanceOf({ source: "news", title: "Claims spread online", text: "Posts claim..." }), "reporting");
  assert.equal(stanceOf({ source: "web", title: "Report", text: "Posts claim..." }), "reporting");
  assert.equal(isOpinion("I don't like Ngozi Adamu's policies, I will vote against her."), true);
  assert.equal(isOpinion("I think Ngozi Adamu has withdrawn from the race"), false);
});

test("parses outlet RSS with byline and image, and recognises major outlets", () => {
  const xml = `<rss><channel><item><title><![CDATA[Adamu &amp; the race]]></title><link>https://www.premiumtimesng.com/a/1</link><description><![CDATA[<p>Text <b>here</b></p>]]></description><pubDate>Mon, 09 Nov 2026 10:00:00 GMT</pubDate><dc:creator>Musa Bello</dc:creator><media:content url="https://img.example/1.jpg" /></item></channel></rss>`;
  const [it] = parseRss(xml);
  assert.equal(it.title, "Adamu & the race");
  assert.equal(it.description, "Text here");
  assert.equal(it.byline, "Musa Bello");
  assert.equal(it.image, "https://img.example/1.jpg");
  assert.equal(outletFor(it.link)?.name, "Premium Times");
  assert.equal(outletFor("https://randomblog.example/x"), undefined);
});

test("maps X search results with the public author and media", () => {
  const items = mapXSearch({
    data: [{ id: "123", text: "Ngozi Adamu has withdrawn", created_at: "2026-11-09T10:00:00Z", author_id: "u1", public_metrics: { like_count: 10, retweet_count: 5, reply_count: 2, quote_count: 1 }, attachments: { media_keys: ["m1"] } }],
    includes: { users: [{ id: "u1", name: "Kano Gist", username: "KanoGist", profile_image_url: "https://pbs.twimg.com/a_normal.jpg", verified: false, public_metrics: { followers_count: 2000 } }], media: [{ media_key: "m1", type: "photo", url: "https://pbs.twimg.com/m.jpg" }] },
  });
  assert.equal(items[0].url, "https://x.com/KanoGist/status/123");
  assert.equal(items[0].engagement, 18);
  assert.equal(items[0].author?.handle, "KanoGist");
  assert.equal(items[0].author?.avatar, "https://pbs.twimg.com/a_400x400.jpg");
  assert.equal(items[0].media?.[0].url, "https://pbs.twimg.com/m.jpg");
});

test("parses public Telegram channel pages", () => {
  const html = `<div class="tgme_channel_info_header_title"><span>Kano Gist Daily</span></div><i class="tgme_page_photo_image bgcolor"><img src="https://cdn.t.me/a.jpg"></i><span class="counter_value">48.2K</span> <span class="counter_type">subscribers</span>
  <div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="KanoGistDaily/812"><a class="tgme_widget_message_photo_wrap blured" style="width:100%;background-image:url('https://cdn.t.me/p.jpg')"></a><div class="tgme_widget_message_text js-message_text" dir="auto">Ngozi Adamu has <b>withdrawn</b><br/>Share!</div><span class="tgme_widget_message_views">9.4K</span><time datetime="2026-11-09T08:00:00+00:00">08:00</time></div></div>`;
  const [it] = parseTelegram(html, "KanoGistDaily");
  assert.equal(it.url, "https://t.me/KanoGistDaily/812");
  assert.match(it.text, /withdrawn/);
  assert.equal(it.engagement, 9400);
  assert.equal(it.author?.name, "Kano Gist Daily");
  assert.equal(it.author?.followers, 48200);
  assert.equal(it.media?.[0].url, "https://cdn.t.me/p.jpg");
});

test("author details are sanitised and image copies never reach private addresses", async () => {
  assert.equal(cleanAuthor({ name: " A ", handle: "abc", url: "javascript:alert(1)", followers: -5 })?.url, undefined);
  assert.equal(cleanAuthor({ handle: "abc" })?.handle, "@abc");
  assert.equal(cleanAuthor({}), undefined);
  assert.equal(await safePublicUrl("http://example.com/a.png"), null);
  assert.equal(await safePublicUrl("https://127.0.0.1/a.png"), null);
  assert.equal(await safePublicUrl("https://10.1.2.3/a.png"), null);
  assert.equal(await safePublicUrl("https://localhost/a.png"), null);
});

test("sample campaign: rumours are grouped, ranked, connected and drafted from evidence", async () => {
  await M.ensureMonitor();
  const st = loadMonitor();
  const camp = st.watchlists.find((w) => w.sample && w.kind === "campaign")!;
  const ov = M.overview(camp.id, "tester");
  const top = ov.rumours[0];
  assert.equal(top.severity, "critical");
  assert.match(top.claim, /withdrawn/);
  assert.ok(top.platforms.length >= 4, "crossed four platforms");
  assert.ok(ov.kpis.notTracked >= 1, "opinion post kept out");
  assert.ok(ov.rumours.some((r) => r.outcome === "altered" && r.severity === "critical"), "altered INEC notice is critical");
  assert.ok(ov.rumours.some((r) => r.outcome === "factcheck"), "known false claim recognised");
  // The "Is this true? ... x.com/.../status/..." post joined the rumour it links to.
  assert.ok(!ov.rumours.some((r) => /^Is this true/.test(r.claim)));

  const d = M.rumourDetail(top.id, "tester");
  const kinds = new Set(d.graph.edges.map((e) => e.kind));
  for (const k of ["origin", "copy", "link", "account", "debunk"]) assert.ok(kinds.has(k as never), `edge ${k}`);
  assert.match(d.graph.path, /^Started on Telegram/);
  assert.equal(d.spreaders[0].handle, "@KanoGistDaily");
  assert.ok(d.findings.every((f) => f.author?.name), "every post has its author");
  const recs = d.recommendations.filter((r) => r.recommended).map((r) => r.id);
  assert.deepEqual(recs, ["debunk", "reply-x"]);

  // No evidence for "withdrawn": the draft must not assert it is false.
  const reply = await M.createDraft(top.id, { action: "reply-x", lang: "en" }, "tester");
  assert.ok(reply.body.length <= 280);
  assert.doesNotMatch(reply.body, /isn't accurate|not true/i);
  assert.match(reply.body, /No official source has confirmed this/);
  assert.equal(reply.sources.length, 0, "no unrelated notice cited");

  // The altered notice: cites the genuine original.
  const alt = ov.rumours.find((r) => r.outcome === "altered")!;
  const st2 = await M.createDraft(alt.id, { action: "statement", lang: "en" }, "tester");
  assert.match(st2.body, /edited copy of a real notice/);
  assert.ok(st2.sources.some((s) => s.ref && /^TB-/.test(s.ref)));

  await assert.rejects(M.createDraft(top.id, { action: "custom" }, "tester"), /Describe what you want/);
  const ok = await M.approveDraft(top.id, reply.id, "tester");
  assert.equal(ok.status, "approved");
  assert.match(ok.outcomeNote ?? "", /simulated X feed/);
});

test("alerts fire once per level and escalate", async () => {
  const st = loadMonitor();
  const camp = st.watchlists.find((w) => w.sample && w.kind === "campaign")!;
  const before = st.alerts.length;
  const out = await ingest(camp.id, [{ source: "x", outlet: "X", platformId: "t1", url: "https://x.com/a/status/t1", text: "Thugs will attack voters at polling units in Dala on Saturday, Ngozi Adamu supporters should not come out", engagement: 4000 }]);
  assert.equal(out.added, 1);
  assert.equal(loadMonitor().alerts.length, before + 1);
  // The same post again is a duplicate, no new alert.
  const again = await ingest(camp.id, [{ source: "x", outlet: "X", platformId: "t1", url: "https://x.com/a/status/t1", text: "Thugs will attack voters at polling units in Dala on Saturday, Ngozi Adamu supporters should not come out" }]);
  assert.equal(again.added, 0);
  assert.equal(loadMonitor().alerts.length, before + 1);
});

test("watchlist validation and link detection", () => {
  assert.throws(() => M.saveWatchlist({ name: "", kind: "campaign", terms: ["x"] }, "t"), /name/);
  assert.throws(() => M.saveWatchlist({ name: "A", kind: "campaign", terms: [] }, "t"), /at least one/);
  assert.throws(() => M.saveWatchlist({ name: "A", kind: "campaign", terms: ["ab"] }, "t"), /3 letters/);
  const w = M.saveWatchlist({ name: "Test", kind: "topic", terms: ["BVAS"], sources: { sites: ["https://ok.example/?s={q}", "not a url", "https://nope.example/search"], telegram: ["@good_chan", "bad!"] } }, "t");
  assert.deepEqual(w.sources.sites, ["https://ok.example/?s={q}"]);
  assert.deepEqual(w.sources.telegram, ["good_chan"]);
  assert.equal(linksTo("see x.com/KanoGist/status/123", { source: "x", platformId: "123", url: "https://x.com/KanoGist/status/123" }), true);
  assert.equal(linksTo("no link here", { source: "x", platformId: "123" }), false);
});
