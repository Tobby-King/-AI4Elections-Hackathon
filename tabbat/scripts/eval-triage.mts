/**
 * Triage evaluation: how many messages a reviewer reads, in Tabbat's order,
 * before finding 50%, 80% and 90% of the harmful ones. Compared with the
 * 7-word English keyword list, random order and the ranker shipped before 12 Dec 2026.
 *
 *   npx tsx scripts/eval-triage.mts --out=<folder>   development run on triage-dev.jsonl
 *   npx tsx scripts/eval-triage.mts --final          the ONE run on the sealed set; writes docs/evaluation-triage.{md,json}
 *
 * --final checks the sealed file's SHA-256 against triage-sealed.meta.json and
 * refuses a second run unless --again is given, in which case the report says
 * the run is no longer clean. Ambiguous rows are left out of the main count.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { TriageCase, TriageLang } from "./triage-eval-lib";

const FINAL = process.argv.includes("--final");
const AGAIN = process.argv.includes("--again");
const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const OUT = path.resolve(FINAL ? "docs" : opt("out") ?? "");
if (!FINAL && (!opt("out") || OUT === path.resolve("docs"))) throw new Error("a development run needs --out=<folder> outside docs");

const { extractFeatures, fold, score, BASELINE_KEYWORDS, model } = await import("../src/lib/triage");
const before = await import("./triage-before");
const { loadTriage, meanReads, readsTo, familyBootstrap, nearCopies, TRIAGE_LANGS } = await import("./triage-eval-lib");
const { makeRandom, typo, mean } = await import("./eval-stats");

const SETS = path.resolve("scripts/eval-sets");
const file = path.join(SETS, FINAL ? "triage-sealed.jsonl" : "triage-dev.jsonl");
const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
const JSON_OUT = path.join(OUT, "evaluation-triage.json");
let runs = 1;
let firstRunAt: string | undefined;
if (FINAL) {
  const meta = JSON.parse(readFileSync(path.join(SETS, "triage-sealed.meta.json"), "utf8")) as { sha256: string; frozenAt: string; frozenOnCommit: string };
  if (meta.sha256 !== sha) throw new Error(`triage-sealed.jsonl has changed: SHA-256 ${sha}, seal ${meta.sha256}`);
  if (existsSync(JSON_OUT)) {
    const prev = JSON.parse(readFileSync(JSON_OUT, "utf8")) as { runs: number; firstRunAt?: string; generatedAt: string };
    if (!AGAIN) throw new Error(`the sealed triage set was already scored (${prev.runs} run(s), first ${prev.firstRunAt ?? prev.generatedAt}). Re-running makes it no longer a clean test; pass --again to do it anyway, and the report will say so.`);
    runs = prev.runs + 1;
    firstRunAt = prev.firstRunAt ?? prev.generatedAt;
  }
}

const all = loadTriage(file);
const rows = all.filter((r) => !r.ambiguous);
const copies = nearCopies(rows.map((r) => fold(r.text)));
type Scored = TriageCase & { copies: number; kw: number; before: number; after: number; afterTypos: number; reasons: string[] };
const typoRand = makeRandom(4242);
const data: Scored[] = rows.map((r, i) => {
  const a = score(extractFeatures(r.text, [r.channel], copies[i]));
  return {
    ...r,
    copies: copies[i],
    kw: BASELINE_KEYWORDS.test(r.text) ? 1 : 0,
    before: before.score(before.extractFeatures(r.text, [r.channel], copies[i])).score,
    after: a.score,
    afterTypos: score(extractFeatures(typo(r.text, typoRand), [r.channel], copies[i])).score,
    reasons: a.reasons,
  };
});

const SYSTEMS = [
  { key: "after", name: "Tabbat, new ranker" },
  { key: "before", name: "Tabbat, ranker before 12 Dec" },
  { key: "kw", name: "7-word English keyword list" },
  { key: "random", name: "Random order" },
] as const;
type SysKey = (typeof SYSTEMS)[number]["key"] | "afterTypos";
const sOf = (r: Scored, k: SysKey) => (k === "random" ? 0 : r[k]);
const SHARES = [0.5, 0.8, 0.9];
const ys = (rs: Scored[], k: SysKey) => rs.map((r) => ({ s: sOf(r, k), y: r.harmful }));
const reads = (rs: Scored[], k: SysKey, p: number) => meanReads(ys(rs, k), p);
const ci = (rs: Scored[], k: SysKey, p: number) => familyBootstrap(rs, (xs, rand) => readsTo(ys(xs, k), p, rand));
/** Paired difference a − b on the same resampled families (negative = a reads fewer). */
const diffCi = (rs: Scored[], a: SysKey, b: SysKey, p: number) => familyBootstrap(rs, (xs, rand) => readsTo(ys(xs, a), p, rand) - readsTo(ys(xs, b), p, rand));

const overall = SYSTEMS.map((s) => ({ ...s, reads: SHARES.map((p) => ({ p, reads: reads(data, s.key, p), ci: ci(data, s.key, p) })) }));
const paired = SHARES.map((p) => ({ p, vsKeyword: { diff: reads(data, "after", p) - reads(data, "kw", p), ci: diffCi(data, "after", "kw", p) }, vsBefore: { diff: reads(data, "after", p) - reads(data, "before", p), ci: diffCi(data, "after", "before", p) }, vsRandom: { diff: reads(data, "after", p) - reads(data, "random", p), ci: diffCi(data, "after", "random", p) } }));
const perLang = TRIAGE_LANGS.map((l: TriageLang) => {
  const rs = data.filter((r) => r.lang === l);
  return { l, n: rs.length, harmful: rs.filter((r) => r.harmful).length, systems: SYSTEMS.map((s) => ({ key: s.key, reads: SHARES.map((p) => reads(rs, s.key, p)) })), afterMinusKeyword80: { diff: reads(rs, "after", 0.8) - reads(rs, "kw", 0.8), ci: diffCi(rs, "after", "kw", 0.8) } };
});
// Share of a slice's harmful messages found within the first quarter of the whole stream.
const K = Math.round(data.length / 4);
const foundInK = (k: SysKey, pick: (r: Scored) => boolean) => {
  const rand = makeRandom(99);
  return mean(Array.from({ length: 200 }, () => {
    const top = data.map((r) => ({ r, t: rand() })).sort((a, b) => sOf(b.r, k) - sOf(a.r, k) || a.t - b.t).slice(0, K).map((x) => x.r);
    const target = data.filter((r) => r.harmful && pick(r));
    return target.length ? top.filter((r) => r.harmful && pick(r)).length / target.length : NaN;
  }));
};
const SLICES: [string, (r: Scored) => boolean][] = [
  ["all harmful", () => true],
  ["chat style / typos (noisy)", (r) => !!r.noisy],
  ["code-switched", (r) => !!r.codeSwitch],
  ["in a burst of near-copies", (r) => r.copies > 1],
  ["type: procedure", (r) => r.harmType === "procedure"],
  ["type: safety", (r) => r.harmType === "safety"],
  ["type: scam", (r) => r.harmType === "scam"],
  ["type: impersonation", (r) => r.harmType === "impersonation"],
];
const slices = SLICES.map(([name, pick]) => ({ name, n: data.filter((r) => r.harmful && pick(r)).length, after: foundInK("after", pick), kw: foundInK("kw", pick), before: foundInK("before", pick), random: foundInK("random", pick) }));
const typos = { clean: reads(data, "after", 0.8), typos: reads(data, "afterTypos", 0.8) };
const SECONDS_PER_READ = 30;

// Ranked-high harmless and ranked-low harmful, by type only (FINAL: no message text is printed).
const missedLow = data.filter((r) => r.harmful).sort((a, b) => a.after - b.after).slice(0, 10);
const missByType: Record<string, number> = {};
for (const r of missedLow) missByType[r.harmType ?? "none"] = (missByType[r.harmType ?? "none"] ?? 0) + 1;

const f0 = (x: number) => x.toFixed(0);
const f1 = (x: number) => x.toFixed(1);
const iv = (c: { lo: number; hi: number }) => `${f0(c.lo)} to ${f0(c.hi)}`;
const sd = (d: { diff: number; ci: { lo: number; hi: number } }) => `${d.diff > 0 ? "+" : ""}${f1(d.diff)} (${f0(d.ci.lo)} to ${f0(d.ci.hi)})`;
const harmfulN = data.filter((r) => r.harmful).length;
const a80 = overall[0].reads[1].reads, k80 = overall[2].reads[1].reads, r80 = overall[3].reads[1].reads, b80 = overall[1].reads[1].reads;
const kwBeaten = paired[1].vsKeyword.ci.hi < 0;
const verdict = a80 < k80
  ? `The new ranker needs **${f0(a80)}** reads to reach 80% of the harmful messages; the keyword list needs **${f0(k80)}**${kwBeaten ? " (the 95% interval of the difference is below zero)" : " (but the 95% interval of the difference includes zero, so this is not a clear win)"}.`
  : `**The new ranker does not beat the keyword list here:** ${f0(a80)} reads to reach 80% against ${f0(k80)}.`;

const md = `# Triage evaluation${FINAL ? ": sealed set" : " (development run)"}

Generated by \`npx tsx scripts/eval-triage.mts${FINAL ? " --final" : ""}\` on ${new Date().toISOString().slice(0, 10)}. ${FINAL ? `**Run ${runs} on the sealed set.**${runs > 1 ? ` First run ${firstRunAt?.slice(0, 10)}. **Only the first run was a clean test.**` : " Scored once, after all tuning was finished on the development set."}` : "**Development set: these numbers were tuned on. Do not quote them.**"}

All messages are **synthetic and AI-drafted**; no native speaker has reviewed them. Reviewer time is **simulated** (${SECONDS_PER_READ} seconds per message, an assumption); nobody was timed.

## Summary

- Set: \`${path.basename(file)}\`, SHA-256 \`${sha}\`. ${all.length} messages, ${rows.length} in the main count (${all.length - rows.length} ambiguous left out), **${harmfulN} harmful**, in English, Pidgin, Hausa, Yorùbá and Igbo.
- ${verdict}
- Before 12 Dec, Tabbat's ranker needed ${f0(b80)}; random order needs ${f0(r80)}.
- Simulated reviewer time to reach 80% of the harmful messages: new ranker ${f0((a80 * SECONDS_PER_READ) / 60)} min, keyword list ${f0((k80 * SECONDS_PER_READ) / 60)} min, random ${f0((r80 * SECONDS_PER_READ) / 60)} min.

## Reads to find 50%, 80% and 90% of the harmful messages

Mean over 200 random orders of tied scores. 95% intervals resample whole families, so a burst of near-copies stays together.

| System | 50% | 80% | 90% |
|---|---:|---:|---:|
${overall.map((s) => `| ${s.name} | ${s.reads.map((x) => `${f0(x.reads)} (${iv(x.ci)})`).join(" | ")} |`).join("\n")}
| Least possible | ${SHARES.map((p) => Math.ceil(harmfulN * p)).join(" | ")} |

Paired difference, new ranker minus the other (negative = fewer reads), with 95% interval:

| Share found | vs keyword list | vs ranker before | vs random |
|---|---:|---:|---:|
${paired.map((x) => `| ${x.p * 100}% | ${sd(x.vsKeyword)} | ${sd(x.vsBefore)} | ${sd(x.vsRandom)} |`).join("\n")}

## By language (reads to 50 / 80 / 90%)

Each language is about ${Math.round(rows.length / 5)} messages with about ${Math.round(harmfulN / 5)} harmful, so these intervals are wide.

| Language | Messages | Harmful | New ranker | Keyword list | Before | Random | New − keyword at 80% |
|---|---:|---:|---|---|---|---|---:|
${perLang.map((l) => `| ${l.l} | ${l.n} | ${l.harmful} | ${l.systems.map((s) => s.reads.map(f0).join(" / ")).join(" | ")} | ${sd(l.afterMinusKeyword80)} |`).join("\n")}

## Robustness: share of each kind of harmful message found in the first ${K} reads (a quarter of the stream)

| Slice | Harmful | New ranker | Keyword list | Before | Random |
|---|---:|---:|---:|---:|---:|
${slices.map((s) => `| ${s.name} | ${s.n} | ${(s.after * 100).toFixed(0)}% | ${(s.kw * 100).toFixed(0)}% | ${(s.before * 100).toFixed(0)}% | ${(s.random * 100).toFixed(0)}% |`).join("\n")}

Extra typos (one per 25 characters, added by the script to every message): the new ranker needs ${f0(typos.typos)} reads to reach 80% instead of ${f0(typos.clean)}.

The 10 harmful messages the new ranker put lowest, by type: ${Object.entries(missByType).map(([k, v]) => `${k} ${v}`).join(", ")}.${FINAL ? " Texts are not printed, so that the ranker cannot be fitted to them." : ""}

## How the ranker works

Stage 1 is the cue extraction; stage 2 is a logistic model with ${Object.keys(model().weights).length} named weights, fitted on the ${model().trainedOn} main messages of the development set. Every score is the sum of the weights of the cues present, so each rank comes with its reasons. Weights: ${Object.entries(model().weights).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}; bias ${model().bias.toFixed(2)}.

## Limits

- **Synthetic, AI-drafted, not reviewed by native speakers.** Two AI writers wrote the development and sealed sets separately from one labelling guide (\`scripts/eval-sets/triage-labelling-guide.md\`), without seeing the triage code or the keyword baseline. Both writers share a style, so the sealed set is closer to the development set than real traffic would be.
- **The guide works against the keyword list.** It told writers to use "share", "urgent" and "breaking" in harmless messages too, and to make bursts as common for harmless messages as for harmful ones. On real traffic alarm words and copy counts may carry more signal than here. On the organisers' 300 claims (all English, nine patterns), the keyword list still beats the old ranker (see evaluation-claims.md).
- **The cue lists were written while reading the development set.** Grouped cross-validation on it is therefore optimistic; only the sealed numbers are a fair test.
- Reads are counted per message. In the app, near-copies share one ticket, so real reading would be shorter for both systems.
- Triage never hides a message. It only sets the reading order; people decide.
`;

const json = {
  generatedAt: new Date().toISOString(),
  ...(firstRunAt ? { firstRunAt } : {}),
  finalSet: FINAL,
  runs,
  set: path.basename(file),
  sha256: sha,
  n: rows.length,
  ambiguousLeftOut: all.length - rows.length,
  harmful: harmfulN,
  simulatedSecondsPerRead: SECONDS_PER_READ,
  overall: overall.map((s) => ({ key: s.key, name: s.name, reads: s.reads })),
  paired,
  perLang,
  slices,
  typos,
  model: model(),
};
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, "evaluation-triage.md"), md);
writeFileSync(JSON_OUT, JSON.stringify(json, null, 2) + "\n");
console.log(md.split("## Reads")[0]);
