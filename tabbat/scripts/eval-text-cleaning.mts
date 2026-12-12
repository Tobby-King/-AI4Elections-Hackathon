/**
 * Section 1 of docs/evaluation-report.md ("Text normalisation", 196 cases), on its own.
 *   npx tsx scripts/eval-text-cleaning.mts [--lib=<src/lib folder>]
 * The cases, seed and random numbers are copied from scripts/eval.mts, which also writes
 * the claim-matching numbers and so is not run for this. Prints JSON only.
 *
 * It also counts the cases that are not harmless: the "weekday dropped" artefact removes
 * "Monday, " or "Friday, " from "Monday to Friday, 9am", which changes the opening days.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const lib = path.resolve(process.argv.find((a) => a.startsWith("--lib="))?.slice(6) ?? path.join(HERE, "../src/lib"));
process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-clean-"));
delete process.env.TABBAT_EMBEDDINGS_URL;

const T = await import(pathToFileURL(path.join(lib, "tabbat.ts")).href);
const { SEED_MESSAGES } = await import(pathToFileURL(path.join(lib, "seed-data.ts")).href);
T.db();
const idx = T.index();
const signed = (SEED_MESSAGES as { text: string }[]).map((s) => ({ msg: [...idx.messages.values()].find((m: any) => m.text === s.text)! as { text: string; checkCode: string; messageId: string } }));

let seedState = 20261108;
const rand = () => ((seedState = (seedState * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <X,>(xs: X[]) => xs[Math.floor(rand() * xs.length)];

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
/** "Monday to Friday, 9am" with "Friday, " dropped is a different notice. */
const changesMeaning = (orig: string, s: string) => /Monday to (?:Friday|Saturday), \d/.test(orig) && !/monday\s+to\s+(?:friday|saturday)/i.test(s);

let n = 0, matched = 0, invalid = 0, validMatched = 0;
const count = async (s: string, msg: { messageId: string; text: string }, comboRule: boolean) => {
  const r = await T.verify(s, { channel: "api", enqueue: false });
  const ok = comboRule ? r.message?.messageId === msg.messageId && r.outcome !== "altered" : (r.outcome === "verified" || r.outcome === "outdated") && r.message?.messageId === msg.messageId;
  const bad = changesMeaning(msg.text, s);
  n++; if (ok) matched++; if (bad) invalid++; else if (ok) validMatched++;
};
for (const [, fn] of ARTEFACTS) for (const { msg } of signed) await count(fn(msg.text, msg.checkCode), msg, false);
for (let i = 0; i < 100; i++) {
  const { msg } = pick(signed);
  let s = msg.text;
  for (let k = 0; k < 3; k++) s = pick(ARTEFACTS)[1](s, msg.checkCode);
  await count(s, msg, true);
}
console.log(JSON.stringify({ n, matched, invalid, validMatched }));
