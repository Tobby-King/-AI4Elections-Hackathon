/**
 * Development check of the "related signed notice" context on "Not verified"
 * answers (src/lib/related-notice.ts). NON-sealed sets only; refuses sealed
 * sets (scripts/sealed.ts).
 *   npx tsx scripts/eval-related.mts [--set=a.jsonl,b.jsonl] [--list] [--sweep]
 * related-dev.jsonl has a gold topic per message (null = nothing should be
 * shown). The other sets have no topic labels: the script reports how often
 * context is shown, and --list prints every shown case for a person to judge.
 * Writes nothing.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-related-"));
const { refuseSealed } = await import("./sealed");
const T = await import("../src/lib/tabbat");
const { pickRelated } = await import("../src/lib/related-notice");
const { messageStatus } = await import("../src/lib/registry");

const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const sets = (opt("set") ?? "related-dev.jsonl,dev3.jsonl,dev4.jsonl,validation.jsonl,triage-dev.jsonl").split(",");
const BARS = [1, 1.5, 2, 2.5, 3];

interface Row { id: string; lang: string; text: string; topic?: string | null; expect?: string | null }
T.db();
const idx = T.index();
const current = (m: Parameters<typeof messageStatus>[0]) => messageStatus(m, idx) === "current";

for (const set of sets) {
  refuseSealed(set);
  const rows = readFileSync(path.resolve("scripts/eval-sets", set), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Row);
  const gold = rows.some((r) => "topic" in r);
  const by = new Map<string, { n: number; unv: number; shown: number; right: number; wrong: number; due: number }>();
  const sweep = new Map<number, { shown: number; right: number; wrong: number }>();
  const lines: string[] = [];
  for (const r of rows) {
    const v = await T.verify(r.text, { channel: "api", enqueue: false, lang: undefined });
    const unv = v.outcome === "unverified" && Boolean(v.ticket);
    const ctx = unv ? v.context : undefined;
    const want = gold ? (r.topic ?? null) : null;
    const ok = ctx && want && ctx.topic === want;
    for (const k of ["all", r.lang]) {
      const b = by.get(k) ?? { n: 0, unv: 0, shown: 0, right: 0, wrong: 0, due: 0 };
      b.n++;
      if (unv) b.unv++;
      if (ctx) b.shown++;
      if (gold && ok) b.right++;
      if (gold && ctx && !ok) b.wrong++;
      if (gold && unv && want) b.due++;
      by.set(k, b);
    }
    if (process.argv.includes("--sweep") && unv) {
      for (const bar of BARS) {
        const p = pickRelated(r.text, v.lang, idx.messages.values(), idx.issuers, current, bar);
        const s = sweep.get(bar) ?? { shown: 0, right: 0, wrong: 0 };
        if (p.length) {
          s.shown++;
          if (gold && want && p[0].topic === want) s.right++;
          else if (gold) s.wrong++;
        }
        sweep.set(bar, s);
      }
    }
    if (ctx || (gold && unv && want))
      lines.push(`${ctx ? (gold ? (ok ? "RIGHT" : "WRONG") : "SHOWN") : "MISS "} [${r.lang}] ${ctx ? `${ctx.topic}:${ctx.score} → ${ctx.notices.map((n) => n.checkCode + " " + n.title).join(" + ")}` : `want ${want}`} | ${r.text.slice(0, 140)}`);
  }
  console.log(`\n${set}${gold ? " (gold topics)" : " (no topic labels)"}`);
  for (const [k, b] of by)
    console.log(`  ${k.padEnd(4)} n=${b.n} not-verified=${b.unv} context shown=${b.shown}${gold ? ` on-topic=${b.right} off-topic-or-unwanted=${b.wrong} should-show=${b.due}` : ""}`);
  if (sweep.size) for (const [bar, s] of sweep) console.log(`  bar ${bar}: shown=${s.shown}${gold ? ` right=${s.right} wrong=${s.wrong}` : ""}`);
  if (process.argv.includes("--list")) console.log(lines.map((l) => `    ${l}`).join("\n"));
}
