/**
 * Scores the second altered-notice test (scripts/eval-sets/altered-*.jsonl).
 *   npx tsx scripts/eval-altered-sealed.mts --split=dev [--lib=<src/lib folder>] [--failures]
 *       development split: prints only, writes nothing
 *   npx tsx scripts/eval-altered-sealed.mts --split=sealed --label=new [--lib=<folder>] [--again]
 *       sealed split: checks the seal, then keeps the result under `label` in docs/evaluation-altered-sealed.json
 *   npx tsx scripts/eval-altered-sealed.mts --report
 *       writes docs/altered-notice-sealed.md from that JSON file
 *
 * `--lib` lets the same cases run on an older copy of the code (for example a
 * `git archive` of an earlier commit), so old and new code are scored alike.
 * Fixed clock and a throwaway data folder, as in scripts/eval-altered.mts.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
/** 95% Wilson interval, as in scripts/eval-altered.mts. */
function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.959964, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SETS = path.join(HERE, "eval-sets");
const DOCS = path.join(HERE, "../docs");
const JSON_FILE = path.join(DOCS, "evaluation-altered-sealed.json");
const FIXED_NOW = "2026-12-03T12:00:00+01:00";
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

interface Case { id: string; split: string; notice: string; lang: string; kind: "harmless" | "tamper"; family: string; text: string }
interface Notice { key: string; lang: string; issuerId: string; text: string; split: string; seed: boolean }
interface Row { n: number; ok: number; official: number; altered: number }
export interface Result {
  label: string; lib: string; code: Record<string, string>; runAt: string; runs: number; split: string; sha256: string;
  totals: { harmless: Row; tamper: Row };
  by: Record<string, { harmless: Row; tamper: Row }>; // "lang:xx", "family:xx", "group:shared|sealed-only", "notice:xx"
  failures: { id: string; notice: string; kind: string; family: string; got: string; wrongOriginal: boolean; text: string }[];
}

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const row = (): Row => ({ n: 0, ok: 0, official: 0, altered: 0 });

export async function score(split: "dev" | "sealed", libDir: string, label: string): Promise<Result> {
  const file = path.join(SETS, `altered-${split}.jsonl`);
  const raw = readFileSync(file);
  if (split === "sealed") {
    const meta: string[] = readFileSync(path.join(SETS, "altered-sealed.meta.json"), "utf8").toLowerCase().match(/\b[0-9a-f]{64}\b/g) ?? [];
    if (!meta.includes(sha(raw))) throw new Error("SHA-256 of altered-sealed.jsonl does not match the seal. Not scored.");
    if (!meta.includes(sha(readFileSync(path.join(SETS, "altered-notices.json"))))) throw new Error("SHA-256 of altered-notices.json does not match the seal. Not scored.");
  }
  const cases: Case[] = raw.toString("utf8").trim().split("\n").map((l) => JSON.parse(l));
  const notices: Notice[] = JSON.parse(readFileSync(path.join(SETS, "altered-notices.json"), "utf8"));
  const dir = mkdtempSync(path.join(tmpdir(), "tabbat-altered2-"));
  const RealDate = Date;
  const fixed = new RealDate(FIXED_NOW).getTime();
  const saved = { dir: process.env.TABBAT_DATA_DIR, emb: process.env.TABBAT_EMBEDDINGS_URL };
  process.env.TABBAT_DATA_DIR = dir;
  delete process.env.TABBAT_EMBEDDINGS_URL;
  globalThis.Date = class extends RealDate {
    constructor(...a: any[]) { if (a.length) super(...(a as [number])); else super(fixed); }
    static now() { return fixed; }
  } as DateConstructor;
  try {
    const T = await import(pathToFileURL(path.join(libDir, "tabbat.ts")).href);
    T.db().save = () => {};
    const all = () => [...T.index().messages.values()] as { text: string; messageId: string; checkCode: string }[];
    const ids = new Map<string, { messageId: string; checkCode: string }>();
    for (const n of notices) {
      let m = n.seed ? all().find((x) => x.text === n.text) : undefined;
      if (!m) m = T.signMessage(n.issuerId, { title: `Test only: ${n.key}`, text: n.text, lang: n.lang, validFrom: "2026-11-01T00:00:00+01:00", validUntil: "2027-02-21T23:59:59+01:00" });
      ids.set(n.key, { messageId: m!.messageId, checkCode: m!.checkCode });
    }
    const res: Result = {
      label, lib: path.relative(path.join(HERE, ".."), libDir) || ".", runAt: new RealDate().toISOString(), runs: 1, split, sha256: sha(raw),
      code: Object.fromEntries(["normalize", "similarity", "tabbat"].map((f) => [f, sha(readFileSync(path.join(libDir, `${f}.ts`))).slice(0, 12)])),
      totals: { harmless: row(), tamper: row() }, by: {}, failures: [],
    };
    const sealedOnly = new Set(notices.filter((n) => n.split === "sealed").map((n) => n.key));
    for (const c of cases) {
      const id = ids.get(c.notice)!;
      const input = c.text.replaceAll("{CODE}", id.checkCode).replaceAll("{code}", id.checkCode.toLowerCase());
      const v = await T.verify(input, { channel: "api", enqueue: false });
      const official = v.outcome === "verified" || v.outcome === "outdated";
      const right = v.message?.messageId === id.messageId;
      const altered = v.outcome === "altered" && right;
      const ok = c.kind === "harmless" ? official && right : !official;
      const keys = [`lang:${c.lang}`, `family:${c.family}`, `group:${sealedOnly.has(c.notice) ? "sealed-only" : "shared"}`, `notice:${c.notice}`];
      for (const r of [res.totals[c.kind], ...keys.map((k) => ((res.by[k] ??= { harmless: row(), tamper: row() })[c.kind]))]) { r.n++; if (ok) r.ok++; if (official) r.official++; if (altered) r.altered++; }
      if (!ok || (c.kind === "tamper" && !altered)) res.failures.push({ id: c.id, notice: c.notice, kind: c.kind, family: c.family, got: v.outcome, wrongOriginal: !right && Boolean(v.message), text: input });
    }
    return res;
  } finally {
    globalThis.Date = RealDate;
    if (saved.dir === undefined) delete process.env.TABBAT_DATA_DIR; else process.env.TABBAT_DATA_DIR = saved.dir;
    if (saved.emb !== undefined) process.env.TABBAT_EMBEDDINGS_URL = saved.emb;
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Report

const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(1)}%` : "-");
const ci = (k: number, n: number) => { if (!n) return "-"; const [a, b] = wilson(k, n); return `${(100 * a).toFixed(1)} to ${(100 * b).toFixed(1)}%`; };
export const cell = (k: number, n: number) => `${pct(k, n)} (${k} of ${n}; ${ci(k, n)})`;
const LANGS: Record<string, string> = { en: "English", ha: "Hausa", yo: "Yoruba", ig: "Igbo", pcm: "Pidgin" };

export function summary(r: Result): string {
  const { harmless: h, tamper: t } = r.totals;
  return `harmless ${h.n}: false alarms ${h.n - h.ok} (${pct(h.n - h.ok, h.n)}) | tamper ${t.n}: missed (called official) ${t.official} (${pct(t.official, t.n)}), caught as altered ${t.altered} (${pct(t.altered, t.n)})`;
}

function render(data: { before?: Result; after?: Result; oldSet?: OldSet; cleaning?: Cleaning }): string {
  const { before: b, after: a } = data;
  if (!a) throw new Error("no sealed result for the new code yet");
  const line = (name: string, f: (r: Result) => string) => `| ${name} | ${b ? f(b) : "-"} | ${f(a)} |`;
  const fa = (r: Result) => cell(r.totals.harmless.n - r.totals.harmless.ok, r.totals.harmless.n);
  const miss = (r: Result) => cell(r.totals.tamper.official, r.totals.tamper.n);
  const caught = (r: Result) => cell(r.totals.tamper.altered, r.totals.tamper.n);
  const keys = (p: string) => Object.keys(a.by).filter((k) => k.startsWith(p)).sort();
  const sub = (r: Result | undefined, k: string, kind: "harmless" | "tamper") => { const x = r?.by[k]?.[kind]; if (!x || !x.n) return "-"; return kind === "harmless" ? cell(x.n - x.ok, x.n) : cell(x.official, x.n); };
  const o = data.oldSet, c = data.cleaning;
  return `# Altered-notice test, second set (sealed)

Written by \`scripts/eval-altered-sealed.mts --report\`. Every number is also in [evaluation-altered-sealed.json](evaluation-altered-sealed.json).
The set, its seal and its rules are in \`scripts/eval-sets/altered-sealed.README.md\`. It was frozen in its own commit before any rule was changed.

**Sealed runs:** old code ${b ? `run ${b.runs}${b.runs > 1 ? " (only the first run is clean)" : ""} on ${b.runAt.slice(0, 10)}` : "not run"}; new code run ${a.runs}${a.runs > 1 ? " (only the first run is clean)" : ""} on ${a.runAt.slice(0, 10)}. Set SHA-256 \`${a.sha256}\`, matching the seal.

## Result

A **false alarm** is a harmless copy of a genuine notice that Tabbat did not call official. A **missed change** is a tampered copy that Tabbat called official (verified or outdated). Missed changes must stay at 0.

| Sealed split | Old code: main at 52d4efa (${b?.code.normalize ?? "-"}) | New code (${a.code.normalize}) |
|---|---|---|
${line("Harmless copies", (r) => String(r.totals.harmless.n))}
${line("False alarms", fa)}
${line("Tampered copies", (r) => String(r.totals.tamper.n))}
${line("**Missed changes (called official)**", miss)}
${line("Tampered copies answered \"altered\" with the right original", caught)}

The brackets show the count and the 95% Wilson interval. Cases from one notice are not independent, so the true intervals are wider.
The code column shows the first 12 hex digits of the SHA-256 of \`normalize.ts\`.

### By language

| Language | False alarms: old | False alarms: new | Missed changes: old | Missed changes: new |
|---|---|---|---|---|
${keys("lang:").map((k) => `| ${LANGS[k.slice(5)] ?? k.slice(5)} | ${sub(b, k, "harmless")} | ${sub(a, k, "harmless")} | ${sub(b, k, "tamper")} | ${sub(a, k, "tamper")} |`).join("\n")}

### Notices never seen while tuning

Five notices give cases only to the sealed split. They show whether the new rules work on notices that were not available while tuning.

| Notices | False alarms: old | False alarms: new | Missed changes: old | Missed changes: new |
|---|---|---|---|---|
${["group:shared", "group:sealed-only"].map((k) => `| ${k === "group:shared" ? "Also in the development split (12)" : "Sealed only (5)"} | ${sub(b, k, "harmless")} | ${sub(a, k, "harmless")} | ${sub(b, k, "tamper")} | ${sub(a, k, "tamper")} |`).join("\n")}

### By kind of change

| Kind | Cases | Old code | New code |
|---|---|---|---|
${keys("family:h-").map((k) => `| ${k.slice(7)} (false alarms) | ${a.by[k].harmless.n} | ${sub(b, k, "harmless")} | ${sub(a, k, "harmless")} |`).join("\n")}
${keys("family:t-").map((k) => `| ${k.slice(7)} (missed changes) | ${a.by[k].tamper.n} | ${sub(b, k, "tamper")} | ${sub(a, k, "tamper")} |`).join("\n")}

## The first set, old code and new code

The first set (\`scripts/eval-altered.mts\`, [altered-notice-test.md](altered-notice-test.md)) is **not held out**: it was used to fix the code before, and its false alarms were used to tune this change. Treat these numbers as development numbers.

${o ? `| First set | Old code: last report, code at cb42835 | New code |
|---|---|---|
| False alarms | ${cell(o.before.harmlessN - o.before.harmlessMet, o.before.harmlessN)} | ${cell(o.after.harmlessN - o.after.harmlessMet, o.after.harmlessN)} |
| Changed messages called official | ${cell(o.before.changedOfficial, o.before.changedN)} | ${cell(o.after.changedOfficial, o.after.changedN)} |
| Changed messages given the expected answer | ${cell(o.before.changedMet, o.before.changedN)} | ${cell(o.after.changedMet, o.after.changedN)} |` : "Not recorded."}

${c ? `## Text-cleaning test (evaluation-report.md, section 1)

The same 196 cases as section 1 of [evaluation-report.md](evaluation-report.md), run by \`scripts/eval-text-cleaning.mts\`, a copy of that section, on old and new code. That report is written by \`npm run eval\`, which also writes the claim-matching numbers, so it was not run again here.

| | Old code: main at 52d4efa | New code |
|---|---|---|
| Still matched to the right notice | ${cell(c.before.matched, c.before.n)} | ${cell(c.after.matched, c.after.n)} |

**The 100% target is wrong for this set.** Its "weekday dropped" artefact removes \`Monday, \` or \`Friday, \` from "Monday to Friday, 9am", which changes the opening days, so those copies are not harmless. ${c.invalid} of the 196 cases make that change (on their own or inside a combination). Tabbat is right to call them altered. Without them: old ${cell(c.before.validMatched, c.before.n - c.invalid)}, new ${cell(c.after.validMatched, c.after.n - c.invalid)}.
` : ""}
## Failures on the sealed split, new code

${a.failures.filter((f) => f.kind === "harmless" || f.got === "verified" || f.got === "outdated").length} cases: every false alarm and every missed change. The full text is in the JSON file under \`after.failures\` (tampered copies with another not-official answer are listed there too).

| Kind | Family | Notice | Answer | Count |
|---|---|---|---|---|
${[...a.failures.filter((f) => f.kind === "harmless" || f.got === "verified" || f.got === "outdated").reduce((m, f) => { const k = `${f.kind} | ${f.family} | ${f.notice} | ${f.got}${f.wrongOriginal ? " (wrong original)" : ""}`; return m.set(k, (m.get(k) ?? 0) + 1); }, new Map<string, number>())].map(([k, n]) => `| ${k} | ${n} |`).join("\n") || "| none | | | | 0 |"}

## What to keep in mind

- All notices and changes are synthetic and made by a program. Real forwarded messages may differ.
- The Yoruba, Igbo, Pidgin and new Hausa notices were written by an AI agent and not checked by native speakers.
- Tone marks, dots under letters and hooked Hausa letters are ignored only when one of the two texts has none of that kind (typed on a phone without them, or typed in full). Then a change made only by such a mark is not caught: in Yoruba and Igbo two words can differ only by tone. A changed mark in a text where both sides carry marks is caught. No case in this set tests the first situation.
- The remaining false alarms on the sealed split: Hausa times written another way (\`ƙarfe 8.30\`, \`ƙarfe 9:00\`; 6 cases), italic marks around a whole message that ends in a mail line or a link (2), a right-to-left mark next to a digit, which is kept on purpose because it can reorder digits on screen (2), an emoji before a copied-chat prefix (1), \`>> FW:\` together (1), and a check-code line with code marks around \`tabbat.ng:\` (1). None was fixed after the sealed run.
- Text only. Pictures, voice notes and the screens were not tested.
`;
}

interface OldSet { before: { harmlessN: number; harmlessMet: number; changedN: number; changedMet: number; changedOfficial: number }; after: OldSet["before"] }
interface Cleaning { before: { n: number; matched: number; validMatched: number }; after: Cleaning["before"]; invalid: number }

async function main() {
  if (process.argv.includes("--report")) {
    const data = JSON.parse(readFileSync(JSON_FILE, "utf8"));
    writeFileSync(path.join(DOCS, "altered-notice-sealed.md"), render(data));
    return;
  }
  const split = arg("split");
  if (split !== "dev" && split !== "sealed") throw new Error("give --split=dev or --split=sealed");
  const lib = path.resolve(arg("lib") ?? path.join(HERE, "../src/lib"));
  if (split === "dev") {
    const r = await score("dev", lib, "dev");
    console.log(summary(r));
    for (const [k, v] of Object.entries(r.by).filter(([k]) => !k.startsWith("notice:")).sort()) console.log(`${k.padEnd(28)} harmless ${v.harmless.n - v.harmless.ok}/${v.harmless.n} false alarms | tamper ${v.tamper.official}/${v.tamper.n} missed, ${v.tamper.altered} altered`);
    if (process.argv.includes("--failures")) for (const f of r.failures) console.log(JSON.stringify(f));
    return;
  }
  const label = arg("label");
  if (label !== "before" && label !== "after") throw new Error("give --label=before (old code) or --label=after (new code)");
  const data = existsSync(JSON_FILE) ? JSON.parse(readFileSync(JSON_FILE, "utf8")) : {};
  if (data[label] && !process.argv.includes("--again")) throw new Error(`${label} was already scored on the sealed split. It is meant to run once. Use --again; the run count will say so.`);
  const r = await score("sealed", lib, label);
  r.runs = (data[label]?.runs ?? 0) + 1;
  data[label] = r;
  writeFileSync(JSON_FILE, JSON.stringify(data, null, 1).replace(/\p{Cf}/gu, (ch) => [...Array(ch.length).keys()].map((i) => `\\u${ch.charCodeAt(i).toString(16).padStart(4, "0")}`).join("")) + "\n");
  console.log(`${label}: ${summary(r)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
