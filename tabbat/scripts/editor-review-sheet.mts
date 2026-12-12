/**
 * Makes the editor review sheet for the 45 AI-drafted fact-checks.
 *
 *   npx tsx scripts/editor-review-sheet.mts          write docs/kits/sheets/editor-review.{html,csv}
 *   npx tsx scripts/editor-review-sheet.mts --check  fail if the sheet is out of date
 *
 * The HTML is for reading (phone or A4). The CSV is what two people fill in and
 * give to scripts/apply-editor-review.mts. Only the id column is filled in:
 * this script never writes a decision, a name or a note.
 * See docs/kits/editor-review.md.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const { SYNTHETIC_FACTCHECKS } = await import("../src/lib/factchecks-synthetic");
const { fingerprint } = await import("../src/lib/editor-review");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs/kits/sheets");
const CSV_COLUMNS = ["id", "decision", "editor", "approver", "note"] as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const LANG_NAMES = { pcm: "Pidgin", ha: "Hausa", yo: "Yorùbá", ig: "Igbo" } as const;
const CHECKS = [
  "<b>Nonpartisan?</b> No party, candidate or side is favoured, named or attacked.",
  "<b>Invented?</b> No real person, event or place is presented as real (generic places like “a polling unit” are fine).",
  "<b>Rating fits the summary?</b> The English summary supports the rating (false / misleading / missing context / true).",
  "<b>Harmless if wrong?</b> If a voter acted on this summary and it were wrong, nobody would lose their vote, money or safety.",
];

function csv(): string {
  const rows = [CSV_COLUMNS.join(","), ...SYNTHETIC_FACTCHECKS.map((f) => `${f.id},,,,`)];
  return `${rows.join("\r\n")}\r\n`;
}

function html(): string {
  const cards = SYNTHETIC_FACTCHECKS.map((f, i) => {
    const other = (Object.keys(LANG_NAMES) as (keyof typeof LANG_NAMES)[]).filter((l) => f.summary[l]);
    return `<section class="card" id="${esc(f.id)}">
<p class="meta">${i + 1} of ${SYNTHETIC_FACTCHECKS.length} · <code>${esc(f.id)}</code> · fingerprint <code>${fingerprint(f)}</code></p>
<p class="claim">“${esc(f.claim)}”</p>
<p><span class="rating r-${f.rating}">${esc(f.rating.replace("-", " "))}</span></p>
<p class="summary">${esc(f.summary.en)}</p>
<details><summary>${f.variants.length} sample forwards used for matching (invented)</summary><ul>${f.variants.map((v) => `<li lang="${v.lang}"><small>${v.lang}</small> ${esc(v.text)}</li>`).join("")}</ul></details>
<details><summary>Summaries in ${other.map((l) => LANG_NAMES[l]).join(", ")} (AI-drafted; NOT part of this check)</summary>${other.map((l) => `<p lang="${l}"><b>${LANG_NAMES[l]}:</b> ${esc(f.summary[l]!)}</p>`).join("")}</details>
<ul class="checks">${CHECKS.map((c) => `<li>☐ ${c}</li>`).join("")}</ul>
<p class="decide">All four yes → <b>approved</b>. Any no or unsure → <b>rejected</b>, and say why in the note.</p>
</section>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Tabbat editor review: the ${SYNTHETIC_FACTCHECKS.length} AI-drafted fact-checks</title>
<style>@page{size:A4;margin:12mm}body{font:15px/1.45 system-ui,sans-serif;color:#111;background:#fff;margin:0 auto;padding:12px;max-width:760px}h1{font-size:1.3em}.card{border:1px solid #888;border-radius:8px;padding:10px 12px;margin:12px 0;break-inside:avoid}.meta{color:#444;font-size:.85em;margin:0}.claim{font-size:1.1em;font-weight:600;margin:.4em 0}.rating{display:inline-block;padding:1px 8px;border-radius:10px;border:1px solid #333;font-weight:600;text-transform:uppercase;font-size:.8em}.summary{margin:.4em 0}.checks{list-style:none;padding:0;margin:.5em 0}.checks li{margin:.25em 0}details{margin:.3em 0;color:#333}summary{cursor:pointer}code{font-size:.9em;overflow-wrap:anywhere}.decide{font-size:.9em;color:#333;margin:.3em 0 0}.box{background:#f3f3f3;padding:8px 12px;border-radius:8px}@media print{details{display:block}details>*{display:block}}</style></head><body>
<h1>Tabbat editor review: the ${SYNTHETIC_FACTCHECKS.length} AI-drafted fact-checks</h1>
<div class="box">
<p><b>Two people, two different names.</b> One editor reads each card and ticks the four checks; a second person (the approver) agrees or not. Write the result in <code>docs/kits/sheets/editor-review.csv</code> (copy it outside the project first): <code>decision</code> = approved or rejected, <code>editor</code>, <code>approver</code>, and a <code>note</code> (required in practice for “rejected”). Use first names or GitHub handles only, never an email or phone number. Leave a row empty to skip it.</p>
<p>This is an <b>English</b> check only. The Pidgin, Hausa, Yorùbá and Igbo summaries stay labelled “Draft translation, not yet reviewed” for voters until a native speaker checks them (a separate step). Every fact-check here is invented demo data: none is a real outlet’s check or a real INEC notice.</p>
<p>How to: <code>docs/kits/editor-review.md</code>. Then: <code>npx tsx scripts/apply-editor-review.mts --csv /path/to/editor-review.csv</code></p>
</div>
${cards}
</body></html>
`;
}

const files: [string, string][] = [[join(OUT, "editor-review.html"), html()], [join(OUT, "editor-review.csv"), csv()]];
if (process.argv.includes("--check")) {
  const stale = files.filter(([p, t]) => !existsSync(p) || readFileSync(p, "utf8") !== t);
  for (const [p] of stale) console.error(`out of date: ${p} (run npx tsx scripts/editor-review-sheet.mts)`);
  process.exit(stale.length ? 1 : 0);
}
for (const [p, t] of files) writeFileSync(p, t);
console.log(`Wrote ${files.map(([p]) => p).join(" and ")}: ${SYNTHETIC_FACTCHECKS.length} fact-checks, ids only.`);
