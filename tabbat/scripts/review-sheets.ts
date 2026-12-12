/**
 * Native-speaker review sheets: build them from the app's wording, read a
 * filled-in sheet back, and plan the changes to the source files.
 *
 * Used by docs/kits/make-sheets.mts (makes the blank sheets) and
 * scripts/apply-review.mts (writes a reviewer's corrections back).
 * Nothing here calls the network or a model, and nothing here reads or keeps
 * the reviewer's name: only row ids, wording and corrections are used.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as i18n from "../src/lib/i18n";
import * as speech from "../src/lib/speech-text";
import { SEED_FACTCHECKS, SEED_MESSAGES } from "../src/lib/seed-data";
import { draftDebunk } from "../src/lib/debunk";
import type { Lang } from "../src/lib/types";

type L = Lang;
export type ReviewLang = Exclude<L, "en">;
type DraftIn = Parameters<typeof draftDebunk>[0];

const LANGS = ["en", "pcm", "ha", "yo", "ig"] as const;
export const SHEETS: { lang: ReviewLang; name: string; file: string }[] = [
  { lang: "pcm", name: "Pidgin", file: "pidgin" },
  { lang: "ha", name: "Hausa", file: "hausa" },
  { lang: "yo", name: "Yoruba", file: "yoruba" },
  { lang: "ig", name: "Igbo", file: "igbo" },
];
export const MISSING = "(no text in this language yet)";
const PLACE = /\{\w+\}/g;

/**
 * One line of a sheet. `src` is the file that holds the wording, when a
 * correction can be written back automatically. Rows without `src` are built
 * from other text (sample dates, speech rules, filled-in templates) and must be
 * changed by hand.
 */
export interface Row { id: string; section: string; en: string; now: string; note: string; src?: string }

/** Every text in a table, as path -> text. Arrays of language keys (such as REVIEWED_LANGS) are not tables. */
function leaves(v: unknown, path: string, out: Map<string, string>) {
  if (typeof v === "string") out.set(path, v);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out);
}
const isTable = (v: unknown): v is Record<L, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v) && LANGS.every((l) => l in (v as object));

/** Cuts an unexported table out of a source file. Stops loudly if the file changed shape. */
function cut(root: string, file: string, re: RegExp): string {
  const m = readFileSync(join(root, file), "utf8").match(re);
  if (!m) throw new Error(`${file}: expected text not found; update scripts/review-sheets.ts`);
  return m[1];
}
const literal = (src: string) => new Function(`return (${src});`)() as Record<L, unknown>;

// Draft concerns: questions for the reviewer, not findings.
const CONCERNS: { lang: L; re: RegExp; text: string }[] = [
  { lang: "ha", re: /hukuma/i, text: "Draft concern, not a fact: may mean 'government'. A signer may not be the government (for example a newsroom or observer group). Is there a better word for 'official' or 'signed by the named sender'?" },
  { lang: "ig", re: /gọọmentị/i, text: "Draft concern, not a fact: may mean 'government'. A signer may not be the government (for example a newsroom or observer group). Is there a better word for 'official' or 'signed by the named sender'?" },
  { lang: "yo", re: /osise/i, text: "Draft concern, not a fact: 'osise' has no accents and may read as 'worker'. Is it right, and what is the best word for 'official'?" },
  { lang: "yo", re: /ifiranṣẹ/i, text: "Draft concern, not a fact: 'ifiranṣẹ' has no tone marks here. Is that right?" },
  { lang: "yo", re: /ìjọba/i, text: "Draft concern, not a fact: 'ìjọba' may mean 'government', but a source may not be the government." },
];
function notes(lang: L, now: string, en: string): string {
  const out = CONCERNS.filter((c) => c.lang === lang && c.re.test(now.normalize("NFC"))).map((c) => c.text);
  const want = [...new Set(en.match(PLACE) ?? [])];
  if (want.length && now !== MISSING) {
    const lost = want.filter((p) => !now.includes(p));
    out.push(`Keep ${want.join(" ")} exactly as written.${lost.length ? ` Missing here: ${lost.join(" ")}.` : ""}`);
  }
  return out.join(" ");
}

// The one signed notice that is not in English. Its meaning is a draft and is tied to this exact text.
const NOTICE_MEANING: Record<string, string> = {
  "Sanarwar INEC: Za a gudanar da zaɓen Shugaban Ƙasa da na Majalisar Tarayya a ranar Asabar, 20 ga Fabrairu 2027. Rumfunan zaɓe za su buɗe da ƙarfe 8:30 na safe. Ku zo da katin zaɓenku (PVC).":
    "Draft meaning: INEC notice: The presidential and National Assembly elections will hold on Saturday, 20 February 2027. Polling units will open at 8:30am. Bring your voter card (PVC).",
  "Sanarwa: ranar zaɓe (Hausa)": "Draft meaning: Notice: election day (Hausa)",
};

/** Every reviewable text for one language. `root` is the tabbat/ folder. */
export async function rowsFor(lang: ReviewLang, root: string): Promise<Row[]> {
  // The debunk template must be read as written, so no model may be called.
  for (const k of ["ANTHROPIC_API_KEY", "TABBAT_LLM_URL"]) delete process.env[k];
  const rows: Row[] = [];
  const add = (section: string, id: string, en: string, now: string | undefined, extra = "", src?: string) => {
    const text = now || MISSING;
    rows.push({ id, section, en, now: text, note: [extra, notes(lang, text, en)].filter(Boolean).join(" "), ...(src && now ? { src } : {}) });
  };
  const table = (section: string, name: string, t: Record<L, unknown>, src?: string) => {
    const en = new Map<string, string>(), mine = new Map<string, string>();
    leaves(t.en, "", en);
    leaves(t[lang], "", mine);
    for (const k of new Set([...en.keys(), ...mine.keys()])) add(section, `${name}${k ? `.${k}` : ""}`, en.get(k) ?? "(no English text)", mine.get(k), "", src);
  };
  const I18N = "src/lib/i18n.ts";
  // The first 8 live in seed-data.ts; the AI-drafted ones added on 11 December 2026 in factchecks-synthetic.ts.
  const SEED = (f: { reviewerId: string }) => (f.reviewerId === "seed:ai-drafted" || f.reviewerId.startsWith("team-review:") ? "src/lib/factchecks-synthetic.ts" : "src/lib/seed-data.ts");

  // 1-2. Everything in i18n.ts, big words first. New language tables are found automatically.
  table("1. Big answer words", "BIG_WORDS", i18n.BIG_WORDS, I18N);
  for (const [name, v] of Object.entries(i18n)) if (name !== "BIG_WORDS" && isTable(v)) table("2. Answers", name, v, I18N);
  add("2. Answers", "shortHeadline.unknownCode", i18n.STRINGS.en.unverified.headline.split(",")[0], i18n.STRINGS[lang].unverified.headline.split(",")[0], "The app shows the headline up to its first comma when a code is not found.");
  const day = "2027-02-20T12:00:00+01:00";
  add("2. Answers", "formatDate", i18n.formatDate(day, "en"), i18n.formatDate(day, lang), "A sample date, as the app writes it.");

  // 3. Basic phone menu.
  table("3. Basic phone (USSD) menu", "MENU", literal(cut(root, "src/lib/channels.ts", /const MENU[^=]*=\s*(\{[\s\S]*?\n\});/)), "src/lib/channels.ts");

  // 4. Fact-checks.
  for (const f of SEED_FACTCHECKS) {
    add("4. Fact-check answers (synthetic)", `${f.id}.summary`, f.summary.en, f.summary[lang], f.summary[lang] ? "" : "Voters see the English text instead.", SEED(f));
  }
  for (const f of SEED_FACTCHECKS)
    f.variants.forEach((v, i) => {
      if (v.lang === lang) add("5. Sample rumours used for matching (invented; do not forward)", `${f.id}.variant${i + 1}`, `Main claim, not word for word: ${f.claim}`, v.text, "Does it sound like something a person would really forward?", SEED(f));
    });

  // 6. Signed sample notices and draft templates.
  for (const m of SEED_MESSAGES)
    if (m.lang === lang) for (const k of ["title", "text"] as const) add("6. Sample notices and staff draft templates", `${m.key}.${k}`, NOTICE_MEANING[m[k]] ?? "(English meaning needed; text has changed)", m[k], "Synthetic notice, not from INEC.", "src/lib/seed-data.ts");
  for (const withNotice of [false, true]) {
    const ev = withNotice ? [{ issuer: { shortName: "{issuer}", name: "{issuer}" }, checkCode: "{code}", title: "{title}", text: "{text}" }] : [];
    const d = await draftDebunk({ claim: "{claim}", lang, evidence: ev } as unknown as DraftIn);
    if (d.generator !== "template") throw new Error("expected the template draft");
    add("6. Sample notices and staff draft templates", `debunk.reply.${withNotice ? "withNotice" : "noNotice"}`, d.reply.en!, d.reply[lang]);
  }
  const DRAFT = "src/lib/monitor/draft.ts";
  const proven = cut(root, DRAFT, /\?\s*(\{ en: "This isn't accurate[^}]*\})\[req\.lang\]/);
  const open = cut(root, DRAFT, /:\s*(\{ en: "No official source has confirmed[^}]*\})\[req\.lang\]/);
  table("6. Sample notices and staff draft templates", "monitor.lead.proven", literal(proven), DRAFT);
  table("6. Sample notices and staff draft templates", "monitor.lead.unconfirmed", literal(open), DRAFT);

  // 7. Speech.
  const S = "7. Read aloud (today only the Ask Tabbat page reads aloud, with an English voice)";
  for (const [name, v] of Object.entries(speech)) if (isTable(v)) table(S, name, v, "src/lib/speech-text.ts");
  for (const t of ["TB-K4Z3", "<5", "18+", "60%", "9-3", "vs.", "e.g. PVC", "i.e. PVC", "PVC", "A & B", "A → B"])
    add(S, `speech.rule ${t}`, `On screen: ${t}`, speech.toSpeech(t), "What an English voice is given. Write how it should be said.");
  const sample: Record<string, string> = { issuer: "INEC Lagos", date: i18n.formatDate("2026-11-05T12:00:00+01:00", lang), until: i18n.formatDate("2027-01-12T12:00:00+01:00", lang), from: i18n.formatDate(day, lang), ticket: "TQ-4M9X", code: "TB-7K3Q", claimed: "INEC", source: "Daily Ledger", reason: i18n.STRINGS[lang].outdated.superseded, rating: i18n.STRINGS[lang].ratings.false, summary: "", text: "PVC" };
  const spoken = new Map<string, string>();
  for (const [name, v] of Object.entries(i18n)) if (isTable(v)) leaves(v[lang], name, spoken);
  for (const f of SEED_FACTCHECKS) if (f.summary[lang]) spoken.set(`${f.id}.summary`, f.summary[lang]!);
  for (const [id, t] of spoken) {
    const filled = i18n.fill(t, sample).trim();
    const said = speech.toSpeech(filled);
    if (said !== filled) add(S, `speech.${id}`, `On screen: ${filled}`, said, "Text prepared for speech, with sample values. Say it aloud: is it clear?");
  }
  const ids = rows.map((r) => r.id);
  if (new Set(ids).size !== ids.length) throw new Error("two rows share an id");
  return rows;
}

// ---------------------------------------------------------------------------
// Writing the blank sheets.

/** A short fingerprint of the wording, so a filled sheet can be matched to the text it was made from. */
export const wordingVersion = (rows: Row[]) => createHash("sha256").update(JSON.stringify(rows.map(({ id, section, en, now, note }) => ({ id, section, en, now, note })))).digest("hex").slice(0, 10);

/** Columns the reviewer fills in. "Correction" is the one scripts/apply-review.mts reads. */
export const BLANK = ["Correct? (yes / no / unsure)", "Correction (better wording)", "Risk if wrong (none / low / high) and why", "Reviewer notes"];
export const COLS = ["No.", "Row id", "Part", "English meaning", "Current wording", "Draft notes (questions, not facts)", ...BLANK];
const HEAD = ["Reviewer name (or 'keep me anonymous')", "Can you read and write this language as a first language? (yes / no)", "Dialect or area (optional)", "Date reviewed", "I agree that Tabbat may use my corrections (yes / no)", "I agree that my name may appear as reviewer in Tabbat's public documents (yes / no)", "Signature or typed initials"];
/** Spreadsheet formula guard: a cell that starts with = + - @ gets a leading apostrophe. */
const GUARD = /^[=+\-@\t\r]/;
const cell = (s: string) => `"${(GUARD.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
const PRIVATE = "PRIVATE ONCE FILLED. Never commit, upload or post a completed sheet. Keep it outside the project folder.";

export function csv(name: string, version: string, rows: Row[]) {
  const line = (xs: string[]) => [...xs, ...Array(Math.max(0, COLS.length - xs.length)).fill("")].map(cell).join(",");
  const out = [line([`Tabbat review sheet: ${name}`]), line(["Wording version", version]), line([PRIVATE]), line(["Drafts. No native speaker has approved this wording unless docs/language-review.md names one."]), ...HEAD.map((h) => line([h])), line([]), line(COLS)];
  rows.forEach((r, i) => out.push(line([String(i + 1), r.id, r.section, r.en, r.now, r.note, ...BLANK.map(() => "")])));
  return `﻿${out.join("\r\n")}\r\n`;
}

export function html(name: string, lang: L, version: string, rows: Row[]) {
  const cols = BLANK.length + 4;
  let body = "", part = "";
  rows.forEach((r, i) => {
    if (r.section !== part) { part = r.section; body += `<tr><th colspan="${cols}" class="part">${esc(part)}</th></tr>\n`; }
    body += `<tr><td>${i + 1}</td><td>${esc(r.en)}<br><small>${esc(r.id)}</small></td><td${r.now === MISSING ? "" : ` lang="${lang}"`}>${esc(r.now)}</td><td><small>${esc(r.note)}</small></td>${BLANK.map(() => "<td></td>").join("")}</tr>\n`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Tabbat review sheet: ${name}</title>
<style>@page{size:A4 landscape;margin:10mm}body{font:13px/1.4 system-ui,sans-serif;color:#111;background:#fff;margin:16px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #777;padding:5px;vertical-align:top;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}.part{background:#eee}small{color:#444}thead{display:table-header-group}.who td:first-child{width:45%}</style></head><body>
<h1>Tabbat review sheet: ${name}</h1>
<p><b>${PRIVATE}</b></p>
<p>Drafts. No native speaker has approved this wording unless docs/language-review.md names one. Wording version: ${version}.</p>
<table class="who">${HEAD.map((h) => `<tr><td>${esc(h)}</td><td></td></tr>`).join("")}</table>
<p>Keep words in {curly brackets} as they are. Leave a box empty if you are unsure, or write "unsure". "Risk" means: could this wording mislead a voter?</p>
<table><colgroup><col style="width:4%"><col style="width:18%"><col style="width:18%"><col style="width:15%"><col style="width:7%"><col style="width:15%"><col style="width:10%"><col style="width:13%"></colgroup>
<thead><tr>${["No.", "English meaning", "Current wording", "Draft notes (questions, not facts)", ...BLANK].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>
${body}</tbody></table></body></html>
`;
}

// ---------------------------------------------------------------------------
// Reading a filled-in sheet.

/** Reads CSV as written by Excel, Google Sheets, LibreOffice or this script (commas, quotes, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { quoted = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { quoted = true; i++; continue; }
    if (c === ",") { row.push(field); field = ""; i++; continue; }
    if (c === "\r" || c === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
      i += c === "\r" && s[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Undoes the formula guard and spreadsheet line endings, and tidies the text. */
export function cleanCell(v: string | undefined): string {
  let s = (v ?? "").replace(/\r\n?/g, "\n");
  if (s.startsWith("'") && GUARD.test(s.slice(1))) s = s.slice(1);
  return s.trim().normalize("NFC");
}

export interface SheetRow { line: number; id: string; now: string; correction: string }
export interface Sheet { lang?: ReviewLang; version?: string; rows: SheetRow[] }

/** Finds the language, wording version and every row that has a correction. Reviewer details are not read. */
export function readSheet(text: string): Sheet {
  const grid = parseCsv(text);
  const title = grid[0]?.[0] ?? "";
  const lang = SHEETS.find((s) => title.trim().toLowerCase() === `tabbat review sheet: ${s.name.toLowerCase()}`)?.lang;
  const version = grid.find((r) => r[0]?.trim() === "Wording version")?.[1]?.trim() || undefined;
  const h = grid.findIndex((r) => r.some((c) => c.trim() === "Row id"));
  if (h < 0) throw new Error("This does not look like a Tabbat review sheet: no 'Row id' column.");
  const head = grid[h].map((c) => c.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((c) => names.some((n) => c.startsWith(n)));
  const idC = col("row id"), nowC = col("current wording"), fixC = col("correction", "better wording");
  if (nowC < 0 || fixC < 0) throw new Error("The sheet needs 'Current wording' and 'Correction' columns.");
  const rows: SheetRow[] = [];
  grid.slice(h + 1).forEach((r, k) => {
    const id = (r[idC] ?? "").trim();
    const correction = cleanCell(r[fixC]);
    if (id && correction) rows.push({ line: h + k + 2, id, now: cleanCell(r[nowC]), correction });
  });
  return { lang, version, rows };
}

// ---------------------------------------------------------------------------
// Planning the changes.

export const placeholders = (s: string) => [...new Set(s.match(PLACE) ?? [])].sort();

/** Why a correction cannot be used, or null if it can. */
export function checkCorrection(row: Row, correction: string): string | null {
  if (!correction.trim()) return "the correction is empty";
  if (correction === MISSING) return "the correction is the 'no text yet' marker";
  if (/^(unsure|n\/a|none|-+)$/i.test(correction.trim())) return `"${correction}" is a note, not wording`;
  const want = placeholders(row.now === MISSING ? row.en : row.now);
  const got = placeholders(correction);
  const lost = want.filter((p) => !got.includes(p)), extra = got.filter((p) => !want.includes(p));
  if (lost.length || extra.length) return `placeholders must stay the same (need ${want.join(" ") || "none"}${lost.length ? `; missing ${lost.join(" ")}` : ""}${extra.length ? `; unknown ${extra.join(" ")}` : ""})`;
  if (/[{}]/.test(correction.replace(PLACE, ""))) return "a curly bracket is not part of a {placeholder}";
  return null;
}

export interface Edit { id: string; file: string; line: number; before: string; after: string }
export interface Skip { id: string; line?: number; reason: string }
export interface Plan { edits: Edit[]; skipped: Skip[]; files: Map<string, string> }

const LANG_KEY = /\b(en|pcm|ha|yo|ig)\s*:\s*/g;

/** Every way the text may be written as a string literal in the source. */
function literals(text: string): string[] {
  const out = new Set<string>();
  for (const t of [text, text.normalize("NFC"), text.normalize("NFD")]) {
    out.add(JSON.stringify(t));
    out.add(`'${JSON.stringify(t).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`);
  }
  return [...out];
}

/** Where the row's current wording sits in the file, or why it cannot be found once. */
export function locate(content: string, row: Row, lang: ReviewLang): { start: number; end: number; quote: string } | string {
  type Hit = { start: number; end: number; quote: string };
  let hits: Hit[] = [];
  for (const lit of literals(row.now)) {
    for (let at = content.indexOf(lit); at >= 0; at = content.indexOf(lit, at + 1)) hits.push({ start: at, end: at + lit.length, quote: lit[0] });
  }
  hits = hits.filter((h, i) => hits.findIndex((x) => x.start === h.start) === i);
  if (!hits.length) return "the current wording was not found in the file";
  const key = row.id.split(".").pop() ?? "";
  const before = (h: Hit) => content.slice(Math.max(0, h.start - 400), h.start);
  const filters: ((h: Hit) => boolean)[] = [
    // Written right after its own key, such as  ticket: "…"
    (h) => new RegExp(`(?:^|[\\s{,"'])${key.replace(/[^\w-]/g, "")}["']?\\s*:\\s*$`).test(before(h)),
    // Inside this language's block: the nearest language key above it is this language.
    (h) => [...content.slice(0, h.start).matchAll(LANG_KEY)].pop()?.[1] === lang,
  ];
  for (const f of filters) {
    if (hits.length === 1) break;
    const next = hits.filter(f);
    if (next.length) hits = next;
  }
  if (hits.length !== 1) return `the current wording appears ${hits.length} times in the file; change it by hand`;
  return hits[0];
}

/**
 * Plans the changes. `read` gives a source file's text (path relative to
 * tabbat/). Nothing is written: the caller decides.
 */
export function plan(sheet: SheetRow[], current: Row[], lang: ReviewLang, read: (file: string) => string): Plan {
  const byId = new Map(current.map((r) => [r.id, r]));
  const files = new Map<string, string>();
  const edits: Edit[] = [], skipped: Skip[] = [];
  const seen = new Set<string>();
  for (const s of sheet) {
    const skip = (reason: string) => skipped.push({ id: s.id, line: s.line, reason });
    if (seen.has(s.id)) { skip("this row id is in the sheet twice"); continue; }
    seen.add(s.id);
    const row = byId.get(s.id);
    if (!row) { skip("no such row in the app any more"); continue; }
    if (s.now && s.now !== row.now.normalize("NFC").trim()) { skip("the app's wording changed since this sheet was made; look at this row again on a new sheet"); continue; }
    if (s.correction === row.now.normalize("NFC").trim()) { skip("the correction is the same as the current wording"); continue; }
    if (!row.src) { skip(row.now === MISSING ? "there is no text yet to replace; add it by hand" : "this row is built from other text (a sample, template or speech rule); change it by hand"); continue; }
    const bad = checkCorrection(row, s.correction);
    if (bad) { skip(bad); continue; }
    if (!files.has(row.src)) files.set(row.src, read(row.src));
    const content = files.get(row.src)!;
    const at = locate(content, row, lang);
    if (typeof at === "string") { skip(at); continue; }
    const json = JSON.stringify(s.correction);
    const lit = at.quote === '"' ? json : `'${json.slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
    files.set(row.src, content.slice(0, at.start) + lit + content.slice(at.end));
    edits.push({ id: s.id, file: row.src, line: content.slice(0, at.start).split("\n").length, before: row.now, after: s.correction });
  }
  return { edits, skipped, files };
}

/** A short, readable diff of the planned changes. */
export function diff(p: Plan): string {
  const out: string[] = [];
  for (const e of p.edits) out.push(`${e.file}:${e.line}  ${e.id}`, `- ${JSON.stringify(e.before)}`, `+ ${JSON.stringify(e.after)}`, "");
  for (const s of p.skipped) out.push(`skipped ${s.id}${s.line ? ` (sheet line ${s.line})` : ""}: ${s.reason}`);
  return out.join("\n");
}
