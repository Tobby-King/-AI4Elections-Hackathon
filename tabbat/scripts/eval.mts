/**
 * Tabbat evaluation. Reproduces every number in docs/evaluation-report.md.
 *   npm run eval
 * Runs against a throwaway data directory so the demo data is untouched.
 */
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-eval-"));
delete process.env.TABBAT_EMBEDDINGS_URL;

const T = await import("../src/lib/tabbat");
const { ClaimMatcher, MATCH_THRESHOLD } = await import("../src/lib/matcher");
const { SEED_MESSAGES } = await import("../src/lib/seed-data");
const { TRIAGE_TRAINING } = await import("../src/lib/triage-data");
const { trainTriage, score, extractFeatures, FEATURE_KEYS } = await import("../src/lib/triage");
const { CLAIM_CASES, LANG_CASES, PLANNER_CASES, PLANNER_HELDOUT } = await import("./eval-data");
const { rulePlan, modelPlan } = await import("../src/lib/insights");
const { llmConfig } = await import("../src/lib/llm");
const { identifyLanguage } = await import("../src/lib/langid");

T.db();
const idx = T.index();
const signed = SEED_MESSAGES.map((s) => ({ seed: s, msg: [...idx.messages.values()].find((m) => m.text === s.text)! }));

// Deterministic PRNG so the report is reproducible.
let seedState = 20261108;
const rand = () => ((seedState = (seedState * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <X,>(xs: X[]) => xs[Math.floor(rand() * xs.length)];

// ---------------------------------------------------------------------------
// 1. Normalisation under forwarding artefacts

const ARTEFACTS: [string, (s: string, code: string) => string][] = [
  ["forward banner", (s) => `Forwarded\n${s}`],
  ["forwarded many times", (s) => `Forwarded many times\n\n${s}`],
  ["WhatsApp bold/italic", (s) => s.replace(/^([^:]+:)/, "*$1*").replace(/(\b\w+\b)(?=\.)/, "_$1_")],
  ["emoji added", (s) => `🚨🇳🇬 ${s} 🙏🏽✅`],
  ["curly quotes and dashes", (s) => s.replace(/'/g, "’").replace(/ - /g, " – ")],
  ["extra whitespace and line breaks", (s) => s.replace(/\. /g, ".\n\n  ").replace(/ /g, (m) => (rand() < 0.1 ? "   " : m))],
  ["date as dd/mm/yyyy", (s) => s.replace(/(\d{1,2}) (January|February|November|December) (\d{4})/g, (_m, d, mo, y) => `${d.padStart(2, "0")}/${({ January: "01", February: "02", November: "11", December: "12" } as Record<string, string>)[mo]}/${y}`)],
  ["weekday dropped", (s) => s.replace(/(Saturday|Monday|Friday),? (?=\d)/g, "")],
  ["time as 8.30 a.m.", (s) => s.replace(/(\d{1,2}):(\d{2})(am|pm)/g, (_m, h, mi, ap) => `${h}.${mi} ${ap[0]}.m.`)],
  ["upper case", (s) => s.toUpperCase()],
  ["check-code footer", (s, code) => `${s}\n\nCheck: ${code} at tabbat.ng`],
  ["quoted reply marker", (s) => s.split("\n").map((l) => `> ${l}`).join("\n")],
];

const normRows: { artefact: string; n: number; matched: number }[] = [];
for (const [name, fn] of ARTEFACTS) {
  let matched = 0;
  for (const { msg } of signed) {
    const r = await T.verify(fn(msg.text, msg.checkCode), { channel: "api", enqueue: false });
    if ((r.outcome === "verified" || r.outcome === "outdated") && r.message?.messageId === msg.messageId) matched++;
  }
  normRows.push({ artefact: name, n: signed.length, matched });
}
// Combined: three random artefacts at once
let comboMatched = 0;
const comboMisses: string[] = [];
const COMBOS = 100;
for (let i = 0; i < COMBOS; i++) {
  const { msg } = pick(signed);
  let s = msg.text;
  const names: string[] = [];
  for (let k = 0; k < 3; k++) {
    const a = pick(ARTEFACTS);
    names.push(a[0]);
    s = a[1](s, msg.checkCode);
  }
  const r = await T.verify(s, { channel: "api", enqueue: false });
  if (r.message?.messageId === msg.messageId && r.outcome !== "altered") comboMatched++;
  else comboMisses.push(`${names.join(" → ")}: got ${r.outcome}`);
}
normRows.push({ artefact: "three random artefacts combined", n: COMBOS, matched: comboMatched });

// ---------------------------------------------------------------------------
// 2. Altered-message detection

const PLACES = ["Ikeja", "Surulere", "Sabon Gari", "Nassarawa", "Wuse", "Ojo", "Bompai", "Dala", "Ibadan", "Enugu"];
function shiftDate(s: string): string | null {
  const m = s.match(/(\d{1,2})( (?:ga )?(?:January|February|November|December|Fabrairu) \d{4})/);
  if (!m) return null;
  const d = parseInt(m[1], 10);
  const nd = d + 1 + Math.floor(rand() * 6);
  return s.replace(m[0], `${nd > 28 ? d - 3 : nd}${m[2]}`);
}
const TAMPER: [string, (s: string) => string | null][] = [
  ["date changed", shiftDate],
  ["time changed", (s) => (/(\d{1,2}):(\d{2})/.test(s) ? s.replace(/(\d{1,2}):(\d{2})/, (_m, h, mi) => `${(parseInt(h, 10) % 12) + 1}:${mi}`) : null)],
  ["number changed", (s) => (/\b(\d{2,3})\b/.test(s) ? s.replace(/\b(\d{2,3})\b/, (m) => String(parseInt(m, 10) + 7)) : null)],
  ["place changed", (s) => {
    const m = s.match(/\b(Gidan Makama|Kofar Kudu|City Hall|Local Government offices|polling units|Kano Municipal)\b/);
    return m ? s.replace(m[0], pick(PLACES)) : null;
  }],
  ["negation added", (s) => (/ will /.test(s) ? s.replace(/ will /, " will not ") : / has been /.test(s) ? s.replace(/ has been /, " has not been ") : / continues /.test(s) ? s.replace(/ continues /, " no longer continues ") : null)],
  ["sentence appended", (s) => `${s} Voters without a party card will be turned back.`],
  ["sentence removed", (s) => { const parts = s.split(". "); return parts.length > 2 ? parts.slice(0, -1).join(". ") + "." : null; }],
  ["word swapped (postponed/moved)", (s) => (/(hold|open|continues|relocated)/.test(s) ? s.replace(/(hold|open|continues|relocated)/, (m) => ({ hold: "not hold", open: "remain closed", continues: "has ended", relocated: "closed" })[m]!) : null)],
];
const tamperRows: { kind: string; n: number; altered: number; falseVerified: number }[] = [];
const misses: string[] = [];
for (const [kind, fn] of TAMPER) {
  let n = 0, altered = 0, falseVerified = 0;
  for (const { msg } of signed) {
    for (let rep = 0; rep < 3; rep++) {
      const t = fn(msg.text);
      if (!t || t === msg.text) continue;
      n++;
      const r = await T.verify(t, { channel: "api", enqueue: false });
      if (r.outcome === "altered" && r.message?.messageId === msg.messageId) altered++;
      else misses.push(`${kind}: got ${r.outcome} for “${t.slice(0, 90)}…”`);
      if (r.outcome === "verified") falseVerified++;
    }
  }
  tamperRows.push({ kind, n, altered, falseVerified });
}
// Unrelated messages must not be flagged as altered copies of a signed notice.
let falseAltered = 0;
const unrelated = TRIAGE_TRAINING.map((r) => r.text);
for (const t of unrelated) if ((await T.verify(t, { channel: "api", enqueue: false })).outcome === "altered") falseAltered++;

// ---------------------------------------------------------------------------
// 3. Claim matching: threshold sweep, per-language precision/recall

const fcs = T.db().state.factChecks;
const matcher = new ClaimMatcher(fcs);
function typo(s: string): string {
  const chars = s.split("");
  for (let k = 0; k < Math.max(1, Math.floor(s.length / 25)); k++) {
    const i = Math.floor(rand() * (chars.length - 1));
    const op = rand();
    if (op < 0.33) chars.splice(i, 1);
    else if (op < 0.66) [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
    else chars.splice(i, 0, chars[i]);
  }
  return chars.join("");
}
const cases = [...CLAIM_CASES.map((c) => ({ ...c, set: "hand-written" })), ...CLAIM_CASES.map((c) => ({ ...c, text: typo(c.text), set: "typo-perturbed" }))];
const scored = cases.map((c) => {
  const top = matcher.rank(c.text, 1)[0];
  return { ...c, top: top?.factCheck.id ?? null, score: top?.score ?? 0 };
});
function metricsAt(th: number, filter: (c: (typeof scored)[number]) => boolean = () => true) {
  let tp = 0, fp = 0, fn = 0, tn = 0, abstain = 0;
  for (const c of scored.filter(filter)) {
    const predicted = c.score >= th ? c.top : null;
    if (predicted === null) abstain++;
    if (c.expect) {
      if (predicted === c.expect) tp++;
      else if (predicted) { fp++; fn++; }
      else fn++;
    } else if (predicted) fp++;
    else tn++;
  }
  const precision = tp + fp ? tp / (tp + fp) : 1;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  return { tp, fp, fn, tn, precision, recall, abstention: abstain / Math.max(1, scored.filter(filter).length), n: scored.filter(filter).length };
}
const sweep = [] as { th: number; precision: number; recall: number }[];
for (let th = 0.1; th <= 0.7001; th += 0.02) {
  const m = metricsAt(th);
  sweep.push({ th: Math.round(th * 100) / 100, precision: m.precision, recall: m.recall });
}
const recommended = sweep.find((s) => s.precision >= 0.9)?.th ?? 0.7;
const perLang = (["en", "pcm", "ha", "yo", "ig"] as const).map((l) => ({ lang: l, ...metricsAt(MATCH_THRESHOLD, (c) => c.lang === l) }));
const perSet = ["hand-written", "typo-perturbed"].map((s) => ({ set: s, ...metricsAt(MATCH_THRESHOLD, (c) => c.set === s) }));
const overall = metricsAt(MATCH_THRESHOLD);
const matchErrors = scored
  .filter((c) => (c.score >= MATCH_THRESHOLD ? c.top : null) !== c.expect)
  .map((c) => `[${c.lang}, ${c.set}] expected ${c.expect ?? "no match"}, got ${c.score >= MATCH_THRESHOLD ? c.top : "abstain"} (${c.score.toFixed(2)}): “${c.text.slice(0, 80)}”`);

// ---------------------------------------------------------------------------
// 4. Triage: leave-one-out cross-validation

const loo = TRIAGE_TRAINING.map((row, i) => {
  const m = trainTriage(TRIAGE_TRAINING.filter((_, j) => j !== i), FEATURE_KEYS, 800);
  return { harmful: row.harmful, s: score(extractFeatures(row.text, [row.channel], row.copies), m).score };
});
const ranked = [...loo].sort((a, b) => b.s - a.s);
const topK = Math.ceil(ranked.length * 0.2);
const harmfulTotal = loo.filter((r) => r.harmful).length;
const topShare = ranked.slice(0, topK).filter((r) => r.harmful).length / topK;
const baseRate = harmfulTotal / loo.length;
// Reviewer effort: items reviewed before 80% of harmful items are found.
const target = Math.ceil(harmfulTotal * 0.8);
let found = 0, reviewed = 0;
for (const r of ranked) { reviewed++; if (r.harmful && ++found >= target) break; }
const randomReviewed = Math.ceil((target / harmfulTotal) * loo.length);
const recallAtTop = ranked.slice(0, topK).filter((r) => r.harmful).length / harmfulTotal;

// ---------------------------------------------------------------------------
// 5. Language identification (held-out set, never used for tuning)

const lid = LANG_CASES.map((c) => ({ ...c, g: identifyLanguage(c.text) }));
const lidAcc = lid.filter((x) => x.g.lang === x.lang).length / lid.length;
const lidCertain = lid.filter((x) => x.g.certain);
const lidCertainAcc = lidCertain.filter((x) => x.g.lang === x.lang).length / Math.max(1, lidCertain.length);
const lidAsked = lid.length - lidCertain.length;

// ---------------------------------------------------------------------------
// 6. Dashboard planner: does the question produce the right widget?

type PC = (typeof PLANNER_CASES)[number];
const hit = (c: PC, widgets: { dataset: string; groupBy: string[]; outcome: string; channel: string; lang: string }[]) =>
  widgets.some((w) => w.dataset === c.dataset && w.groupBy.length === c.groupBy.length && c.groupBy.every((g) => w.groupBy.includes(g)) &&
    (["outcome", "channel", "lang"] as const).every((k) => (c.filter?.[k] ? w[k] === c.filter[k] : w[k] === "any")));
const scorePlanner = async (cases: PC[], plan: (q: string) => Promise<{ widgets: any[] } | null>) => {
  let ok = 0, failed = 0;
  const misses: string[] = [];
  for (const c of cases) {
    const p = await plan(c.q);
    if (!p) { failed++; misses.push(`no plan: “${c.q}”`); continue; }
    if (hit(c, p.widgets)) ok++; else misses.push(`“${c.q}” → ${p.widgets.map((w: any) => `${w.dataset}[${w.groupBy.join(",")}]`).join(" ")}`);
  }
  return { acc: ok / cases.length, ok, n: cases.length, failed, misses };
};
const rulesTuned = await scorePlanner(PLANNER_CASES, async (q) => rulePlan(q));
const rulesHeld = await scorePlanner(PLANNER_HELDOUT, async (q) => rulePlan(q));
const llm = llmConfig();
const modelTuned = llm.ready ? await scorePlanner(PLANNER_CASES, async (q) => (await modelPlan(q))?.plan ?? null) : null;
const modelHeld = llm.ready ? await scorePlanner(PLANNER_HELDOUT, async (q) => (await modelPlan(q))?.plan ?? null) : null;

// ---------------------------------------------------------------------------
// Report

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const normTotal = normRows.reduce((a, r) => a + r.matched, 0) / normRows.reduce((a, r) => a + r.n, 0);
const tamperN = tamperRows.reduce((a, r) => a + r.n, 0);
const tamperDetected = tamperRows.reduce((a, r) => a + r.altered, 0);
const tamperFalseVerified = tamperRows.reduce((a, r) => a + r.falseVerified, 0);

const md = `# Tabbat evaluation report

Generated by \`npm run eval\` on ${new Date().toISOString().slice(0, 10)}. Every number below comes from the
sets named next to it, all of them synthetic. Nothing here has been measured on real user traffic.

## 1. Text normalisation

Set: the ${signed.length} signed seed notices, each forwarded with one artefact, plus ${COMBOS} notices with three random artefacts combined.
Metric: share still matched to the right signed message.

| Artefact | Cases | Matched |
|---|---:|---:|
${normRows.map((r) => `| ${r.artefact} | ${r.n} | ${r.matched} (${pct(r.matched / r.n)}) |`).join("\n")}
| **All** | ${normRows.reduce((a, r) => a + r.n, 0)} | **${pct(normTotal)}** |

Target: 100%.

${comboMisses.length ? `Combined-artefact misses:\n\n${comboMisses.map((m) => `- ${m}`).join("\n")}` : ""}

## 2. Altered-message detection

Set: scripted tampering of the signed seed notices (up to 3 variants per notice and kind).
Threshold: near-duplicate score ≥ ${T.ALTERED_THRESHOLD}.

| Tampering | Cases | Detected as altered | Falsely “verified” |
|---|---:|---:|---:|
${tamperRows.map((r) => `| ${r.kind} | ${r.n} | ${r.altered} (${pct(r.altered / Math.max(1, r.n))}) | ${r.falseVerified} |`).join("\n")}
| **All** | ${tamperN} | **${pct(tamperDetected / tamperN)}** | **${tamperFalseVerified}** |

Unrelated messages (the ${unrelated.length} triage training texts) flagged as altered copies: **${falseAltered}**.

Targets: detection above 95%, false verified 0. “Verified” needs an exact match after harmless formatting is removed. These scripted edits cannot prove that every edit is caught; see docs/altered-notice-test.md.

${misses.length ? `Misses:\n\n${misses.map((m) => `- ${m}`).join("\n")}` : "No misses."}

## 3. Claim matching (layer 2)

Engine: in-process TF-IDF over character 3–5-grams and words. The multilingual embedding service is not used for these numbers.
Set: ${CLAIM_CASES.length} hand-written development cases (${CLAIM_CASES.filter((c) => c.expect).length} positive, ${CLAIM_CASES.filter((c) => !c.expect).length} negative), plus the same cases with scripted typos (${cases.length} total).

Threshold in use: **${MATCH_THRESHOLD}**. Lowest threshold with precision ≥ 90% on this set: **${recommended}**.
The threshold was chosen on this same set, so these numbers are optimistic. For separate held-out results and the organisers' 300 claims, see evaluation-claims.md.

| Language | Cases | Precision | Recall | Abstention |
|---|---:|---:|---:|---:|
${perLang.map((r) => `| ${r.lang} | ${r.n} | ${pct(r.precision)} | ${pct(r.recall)} | ${pct(r.abstention)} |`).join("\n")}
| **All** | ${overall.n} | **${pct(overall.precision)}** | **${pct(overall.recall)}** | ${pct(overall.abstention)} |

| Set | Precision | Recall |
|---|---:|---:|
${perSet.map((r) => `| ${r.set} | ${pct(r.precision)} | ${pct(r.recall)} |`).join("\n")}

Threshold sweep (all cases):

| Threshold | Precision | Recall |
|---:|---:|---:|
${sweep.filter((_, i) => i % 2 === 0).map((s) => `| ${s.th.toFixed(2)} | ${pct(s.precision)} | ${pct(s.recall)} |`).join("\n")}

Yorùbá and Igbo have very few cases, so their numbers are indicative only. Where matching is weak, Tabbat abstains and
the message goes to human fact-checkers; that is the intended trade-off.

Errors at the chosen threshold:

${matchErrors.length ? matchErrors.map((m) => `- ${m}`).join("\n") : "None."}

## 4. Harm triage (layer 3)

**Triage now has its own sealed test: see [evaluation-triage.md](evaluation-triage.md).** It only sets the order in which people read; every message still goes to a person. On a sealed set of 420 invented messages in five languages (116 harmful), frozen before the ranker changed and scored once, the new two-stage ranker needs 188 reads to find 80% of the harmful ones (95% interval 117 to 242); a 7-word English keyword list needs 331, random order 334, the ranker before 12 Dec 264. That keyword list does about as well as random order on this multilingual set, so beating it is a low bar. On the organisers' 300 claims (not held out) the new ranker ties the keyword list: 137 reads each, where the old ranker needed 184. The leave-one-out numbers below are on the old 60 invented messages, where harmful ones were given more copies; that test favours the model and is kept only for comparison.

Set: ${TRIAGE_TRAINING.length} labelled synthetic messages (${harmfulTotal} harmful), leave-one-out cross-validation.

| Metric | Tabbat | Random queue |
|---|---:|---:|
| Harmful share of the top 20% | ${pct(topShare)} | ${pct(baseRate)} |
| Harmful items found in the top 20% | ${pct(recallAtTop)} | 20.0% |
| Items a reviewer reads to find 80% of harmful items | ${reviewed} | ${randomReviewed} |

Simulated reviewer time saved to reach 80% of harmful items, on these 60 messages only: ${pct(1 - reviewed / randomReviewed)}.

## 5. Language identification

Set: ${lid.length} held-out messages (6 per language), written after the detector was tuned, some typed without diacritics.

| Metric | Result |
|---|---:|
| Top guess correct | **${pct(lidAcc)}** |
| Answered without asking | ${lidCertain.length} of ${lid.length} |
| Correct when it did not ask | **${pct(lidCertainAcc)}** |
| Asked the person to choose | ${lidAsked} |

${lid.filter((x) => x.g.lang !== x.lang || !x.g.certain).map((x) => `- ${x.lang} → ${x.g.lang} (${x.g.certain ? "sure" : "asked"}): “${x.text}”`).join("\n")}

## 6. Dashboard planner

A question must produce a widget on the right dataset with the right grouping and filter. The planner never sees data;
the server computes every number, so a planning miss shows the wrong chart, never a wrong figure.

| Planner | Development set (${rulesTuned.n}) | Held-out set (${rulesHeld.n}) |
|---|---:|---:|
| Built-in rules | ${pct(rulesTuned.acc)} | **${pct(rulesHeld.acc)}** |
| Tabbat model (${llm.ready ? llm.model : "not connected"}) | ${modelTuned ? pct(modelTuned.acc) : "not run"} | ${modelHeld ? `**${pct(modelHeld.acc)}**` : "not run"} |

The rules were tuned on the development set, so only the held-out column is a fair estimate. ${llm.ready ? (modelHeld && modelHeld.acc > rulesHeld.acc ? "The model beats the rules here: set TABBAT_PLANNER=model to let it plan." : "The model does worse than the rules, so Ask Tabbat uses the rules. TABBAT_PLANNER=model turns the model on.") : "Set TABBAT_LLM_URL and run again to score Tabbat's own model."}

Held-out misses (rules):

${rulesHeld.misses.map((m) => `- ${m}`).join("\n") || "None."}
${modelHeld ? `\nHeld-out misses (model):\n\n${modelHeld.misses.map((m) => `- ${m}`).join("\n") || "None."}` : ""}

Model weights (fitted on triage-dev.jsonl, see src/lib/triage.ts): ${Object.entries(T.transparency().triageModel.weights).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}.
`;

mkdirSync("docs", { recursive: true });
writeFileSync("docs/evaluation-report.md", md);
writeFileSync(
  "docs/evaluation.json",
  JSON.stringify({ generatedAt: new Date().toISOString(), normalisation: normTotal, altered: { detection: tamperDetected / tamperN, falseVerified: tamperFalseVerified, falseAltered, n: tamperN }, matching: { threshold: MATCH_THRESHOLD, recommended, precision: overall.precision, recall: overall.recall, perLang }, triage: { topShare, baseRate, reviewed, randomReviewed }, language: { accuracy: lidAcc, certainAccuracy: lidCertainAcc, asked: lidAsked, n: lid.length }, planner: modelHeld && modelHeld.acc > rulesHeld.acc ? { accuracy: modelHeld.acc, engine: "model", n: modelHeld.n } : { accuracy: rulesHeld.acc, engine: "rules", n: rulesHeld.n } }, null, 2),
);
console.log(md);
