/**
 * Makes the blank language review sheets in docs/kits/sheets/.
 *   npx tsx docs/kits/make-sheets.mts          write the sheets
 *   npx tsx docs/kits/make-sheets.mts --check  fail if a sheet is out of date
 * It reads the app's current wording, so run it again after any wording change.
 * It never fills in an answer, a reviewer, a date or consent.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The debunk template must be read as written, so no model may be called.
for (const k of ["ANTHROPIC_API_KEY", "TABBAT_LLM_URL"]) delete process.env[k];
globalThis.fetch = () => Promise.reject(new Error("make-sheets never uses the network"));

const i18n = await import("../../src/lib/i18n");
const speech = await import("../../src/lib/speech-text");
const { SEED_FACTCHECKS, SEED_MESSAGES } = await import("../../src/lib/seed-data");
const { draftDebunk } = await import("../../src/lib/debunk");
type L = "en" | "pcm" | "ha" | "yo" | "ig";
type DraftIn = Parameters<typeof draftDebunk>[0];

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");
const LANGS = ["en", "pcm", "ha", "yo", "ig"] as const;
const SHEETS: { lang: Exclude<L, "en">; name: string; file: string }[] = [
  { lang: "pcm", name: "Pidgin", file: "pidgin" },
  { lang: "ha", name: "Hausa", file: "hausa" },
  { lang: "yo", name: "Yoruba", file: "yoruba" },
  { lang: "ig", name: "Igbo", file: "igbo" },
];
const MISSING = "(no text in this language yet)";
const PLACE = /\{\w+\}/g;

interface Row { id: string; section: string; en: string; now: string; note: string }

/** Every text in a table, as path -> text. Arrays of language keys (such as REVIEWED_LANGS) are not tables. */
function leaves(v: unknown, path: string, out: Map<string, string>) {
  if (typeof v === "string") out.set(path, v);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) leaves(x, path ? `${path}.${k}` : k, out);
}
const isTable = (v: unknown): v is Record<L, unknown> => Boolean(v) && typeof v === "object" && LANGS.every((l) => l in (v as object));

/** Cuts an unexported table out of a source file. Stops loudly if the file changed shape. */
function cut(file: string, re: RegExp): string {
  const m = readFileSync(join(ROOT, file), "utf8").match(re);
  if (!m) throw new Error(`${file}: expected text not found; update make-sheets.mts`);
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

async function rowsFor(lang: Exclude<L, "en">): Promise<Row[]> {
  const rows: Row[] = [];
  const add = (section: string, id: string, en: string, now: string | undefined, extra = "") => {
    const text = now || MISSING;
    rows.push({ id, section, en, now: text, note: [extra, notes(lang, text, en)].filter(Boolean).join(" ") });
  };
  const table = (section: string, name: string, t: Record<L, unknown>) => {
    const en = new Map<string, string>(), mine = new Map<string, string>();
    leaves(t.en, "", en);
    leaves(t[lang], "", mine);
    for (const k of new Set([...en.keys(), ...mine.keys()])) add(section, `${name}${k ? `.${k}` : ""}`, en.get(k) ?? "(no English text)", mine.get(k));
  };

  // 1-2. Everything in i18n.ts, big words first. New language tables are found automatically.
  table("1. Big answer words", "BIG_WORDS", i18n.BIG_WORDS);
  for (const [name, v] of Object.entries(i18n)) if (name !== "BIG_WORDS" && isTable(v)) table("2. Answers", name, v);
  add("2. Answers", "shortHeadline.unknownCode", i18n.STRINGS.en.unverified.headline.split(",")[0], i18n.STRINGS[lang].unverified.headline.split(",")[0], "The app shows the headline up to its first comma when a code is not found.");
  const day = "2027-02-20T12:00:00+01:00";
  add("2. Answers", "formatDate", i18n.formatDate(day, "en"), i18n.formatDate(day, lang), `A sample date, as the app writes it.${lang === "yo" ? " Draft concern, not a fact: the app writes February as 'Oṣù Èrèlè' here but one fact-check says 'Oṣù Kejì'. Which should voters see?" : ""}`);

  // 3. Basic phone menu.
  table("3. Basic phone (USSD) menu", "MENU", literal(cut("src/lib/channels.ts", /const MENU[^=]*=\s*(\{[\s\S]*?\n\});/)));

  // 4. Fact-checks.
  for (const f of SEED_FACTCHECKS) {
    add("4. Fact-check answers (synthetic)", `${f.id}.summary`, f.summary.en, f.summary[lang], f.summary[lang] ? "" : "Voters see the English text instead.");
  }
  for (const f of SEED_FACTCHECKS)
    f.variants.forEach((v, i) => {
      if (v.lang === lang) add("5. Sample rumours used for matching (invented; do not forward)", `${f.id}.variant${i + 1}`, `Main claim, not word for word: ${f.claim}`, v.text, "Does it sound like something a person would really forward?");
    });

  // 6. Signed sample notices and draft templates.
  for (const m of SEED_MESSAGES)
    if (m.lang === lang) for (const k of ["title", "text"] as const) add("6. Sample notices and staff draft templates", `${m.key}.${k}`, NOTICE_MEANING[m[k]] ?? "(English meaning needed; text has changed)", m[k], "Synthetic notice, not from INEC.");
  for (const withNotice of [false, true]) {
    const ev = withNotice ? [{ issuer: { shortName: "{issuer}", name: "{issuer}" }, checkCode: "{code}", title: "{title}", text: "{text}" }] : [];
    const d = await draftDebunk({ claim: "{claim}", lang, evidence: ev } as unknown as DraftIn);
    if (d.generator !== "template") throw new Error("expected the template draft");
    add("6. Sample notices and staff draft templates", `debunk.reply.${withNotice ? "withNotice" : "noNotice"}`, d.reply.en!, d.reply[lang]);
  }
  const src = "src/lib/monitor/draft.ts";
  const proven = cut(src, /\?\s*(\{ en: "This isn't accurate[^}]*\})\[req\.lang\]/);
  const open = cut(src, /:\s*(\{ en: "No official source has confirmed[^}]*\})\[req\.lang\]/);
  table("6. Sample notices and staff draft templates", "monitor.lead.proven", literal(proven));
  table("6. Sample notices and staff draft templates", "monitor.lead.unconfirmed", literal(open));

  // 7. Speech. The rules are English-only, so show what they do to this language.
  const S = "7. Read aloud (today only the Ask Tabbat page reads aloud, with an English voice)";
  for (const [name, v] of Object.entries(speech)) if (isTable(v)) table(S, name, v);
  for (const t of ["TB-K4Z3", "<5", "18+", "60%", "9-3", "vs.", "e.g. PVC", "i.e. PVC", "PVC", "A & B", "A → B"])
    add(S, `speech.rule ${t}`, `On screen: ${t}`, speech.toSpeech(t), "What the voice is given in every language today. The added words are English. Write how it should be said.");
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

const BLANK = ["Correct? (yes / no / unsure)", "Better wording", "Risk if wrong (none / low / high) and why"];
const COLS = ["No.", "Row id", "Part", "English meaning", "Current wording", "Draft notes (questions, not facts)", ...BLANK];
const HEAD = ["Reviewer name (or 'keep me anonymous')", "Can you read and write this language as a first language? (yes / no)", "Dialect or area (optional)", "Date reviewed", "I agree that Tabbat may use my corrections (yes / no)", "I agree that my name may appear as reviewer in Tabbat's public documents (yes / no)", "Signature or typed initials"];
const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
const PRIVATE = "PRIVATE ONCE FILLED. Never commit, upload or post a completed sheet. Keep it outside the project folder.";

function csv(name: string, version: string, rows: Row[]) {
  const line = (xs: string[]) => [...xs, ...Array(Math.max(0, COLS.length - xs.length)).fill("")].map(cell).join(",");
  const out = [line([`Tabbat review sheet: ${name}`]), line(["Wording version", version]), line([PRIVATE]), line(["Drafts. No native speaker has approved this wording unless docs/language-review.md names one."]), ...HEAD.map((h) => line([h])), line([]), line(COLS)];
  rows.forEach((r, i) => out.push(line([String(i + 1), r.id, r.section, r.en, r.now, r.note, "", "", ""])));
  return `﻿${out.join("\r\n")}\r\n`;
}

function html(name: string, lang: L, version: string, rows: Row[]) {
  let body = "", part = "";
  rows.forEach((r, i) => {
    if (r.section !== part) { part = r.section; body += `<tr><th colspan="7" class="part">${esc(part)}</th></tr>\n`; }
    body += `<tr><td>${i + 1}</td><td>${esc(r.en)}<br><small>${esc(r.id)}</small></td><td${r.now === MISSING ? "" : ` lang="${lang}"`}>${esc(r.now)}</td><td><small>${esc(r.note)}</small></td><td></td><td></td><td></td></tr>\n`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Tabbat review sheet: ${name}</title>
<style>@page{size:A4 landscape;margin:10mm}body{font:13px/1.4 system-ui,sans-serif;color:#111;background:#fff;margin:16px}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{border:1px solid #777;padding:5px;vertical-align:top;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}.part{background:#eee}small{color:#444}thead{display:table-header-group}.who td:first-child{width:45%}</style></head><body>
<h1>Tabbat review sheet: ${name}</h1>
<p><b>${PRIVATE}</b></p>
<p>Drafts. No native speaker has approved this wording unless docs/language-review.md names one. Wording version: ${version}.</p>
<table class="who">${HEAD.map((h) => `<tr><td>${esc(h)}</td><td></td></tr>`).join("")}</table>
<p>Keep words in {curly brackets} as they are. Leave a box empty if you are unsure, or write "unsure". "Risk" means: could this wording mislead a voter?</p>
<table><colgroup><col style="width:4%"><col style="width:20%"><col style="width:20%"><col style="width:18%"><col style="width:9%"><col style="width:17%"><col style="width:12%"></colgroup>
<thead><tr>${["No.", "English meaning", "Current wording", "Draft notes (questions, not facts)", ...BLANK].map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>
${body}</tbody></table></body></html>
`;
}

const check = process.argv.includes("--check");
let stale = 0;
for (const s of SHEETS) {
  const rows = await rowsFor(s.lang);
  const version = createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 10);
  for (const [ext, text] of [["csv", csv(s.name, version, rows)], ["html", html(s.name, s.lang, version, rows)]]) {
    const path = join(HERE, "sheets", `review-${s.file}.${ext}`);
    if (!check) writeFileSync(path, text);
    else if (!existsSync(path) || readFileSync(path, "utf8") !== text) { stale++; console.error(`out of date: ${path}`); }
  }
  console.log(`${s.name}: ${rows.length} rows, ${rows.filter((r) => r.now === MISSING).length} with no text yet, version ${version}`);
}
if (stale) process.exit(1);
