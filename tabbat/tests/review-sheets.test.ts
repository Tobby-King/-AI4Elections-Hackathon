/**
 * Native-speaker review sheets: they can be read back, and a reviewer's
 * corrections land on the right string and nowhere else. These tests use
 * invented corrections in a temporary copy; they never change the app's
 * wording and never mark a language as reviewed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MISSING, SHEETS, checkCorrection, csv, locate, parseCsv, plan, readSheet, rowsFor, wordingVersion, type Row } from "../scripts/review-sheets";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");

/** A filled sheet: the blank one with corrections typed into the Correction column. */
function filled(name: string, rows: Row[], fixes: Record<string, string>) {
  const grid = parseCsv(csv(name, wordingVersion(rows), rows));
  const h = grid.findIndex((r) => r[1] === "Row id");
  const fixC = grid[h].findIndex((c) => c.startsWith("Correction"));
  for (const r of grid.slice(h + 1)) if (fixes[r[1]] !== undefined) r[fixC] = fixes[r[1]];
  return grid.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

test("a blank sheet reads back: every row, its wording and no corrections", async () => {
  for (const s of SHEETS) {
    const rows = await rowsFor(s.lang, ROOT);
    const text = csv(s.name, wordingVersion(rows), rows);
    const sheet = readSheet(text);
    assert.equal(sheet.lang, s.lang);
    assert.equal(sheet.version, wordingVersion(rows));
    assert.equal(sheet.rows.length, 0, "a blank sheet has no corrections");
    const grid = parseCsv(text);
    const h = grid.findIndex((r) => r[1] === "Row id");
    for (const c of ["Row id", "English meaning", "Current wording", "Correction (better wording)", "Reviewer notes"]) assert.ok(grid[h].includes(c), c);
    assert.equal(grid.length - h - 1, rows.length);
    // Wording with line breaks, quotes and leading signs survives the round trip.
    grid.slice(h + 1).forEach((r, i) => assert.equal(r[4].replace(/^'(?=[=+\-@])/, ""), rows[i].now));
  }
});

test("CSV reading copes with spreadsheet quirks", () => {
  assert.deepEqual(parseCsv('﻿a,"b, c","d ""e"""\r\n"x\r\ny",,z\n'), [["a", "b, c", 'd "e"'], ["x\r\ny", "", "z"]]);
  const sheet = readSheet(['"Tabbat review sheet: Hausa"', '"Wording version","abc"', '"No.","Row id","Part","English meaning","Current wording","Notes","Correct?","Better wording"', '"1","X.y","p","e","old","","no","\'=new {n}"', '"2","X.z","p","e","old","","yes",""'].join("\n"));
  assert.equal(sheet.lang, "ha");
  assert.deepEqual(sheet.rows, [{ line: 4, id: "X.y", now: "old", correction: "=new {n}" }], "old sheets with 'Better wording' still work; the formula guard is removed");
});

test("a correction must keep its placeholders", () => {
  const row: Row = { id: "LABELS.ticket", section: "", en: "Ticket {x}", now: "Tikiti {x}", note: "", src: "src/lib/i18n.ts" };
  assert.equal(checkCorrection(row, "Tikitin {x}"), null);
  assert.match(checkCorrection(row, "Tikitin") ?? "", /missing \{x\}/);
  assert.match(checkCorrection(row, "Tikitin {x} {n}") ?? "", /unknown \{n\}/);
  assert.match(checkCorrection(row, "Tikitin {X}") ?? "", /missing \{x\}/);
  assert.match(checkCorrection(row, "Tikitin {x}}") ?? "", /curly bracket/);
  assert.match(checkCorrection(row, "unsure") ?? "", /note, not wording/);
});

test("every row that can be written back is found exactly once in its file", async () => {
  for (const s of SHEETS) {
    for (const r of (await rowsFor(s.lang, ROOT)).filter((x) => x.src)) {
      const at = locate(read(r.src!), r, s.lang);
      assert.notEqual(typeof at, "string", `${s.name} ${r.id}: ${at}`);
    }
  }
});

test("a plan skips what it cannot do safely, and says why", async () => {
  const rows = await rowsFor("ha", ROOT);
  const label = rows.find((r) => r.id === "LABELS.ticket")!;
  const derived = rows.find((r) => !r.src && r.now !== MISSING)!;
  const p = plan(
    [
      { line: 20, id: label.id, now: label.now, correction: `${label.now} (gyara)` },
      { line: 21, id: "NO.such.row", now: "x", correction: "y" },
      { line: 22, id: derived.id, now: derived.now, correction: "sabo" },
      { line: 23, id: "BIG_WORDS.verified", now: "older wording", correction: "sabo" },
      { line: 24, id: "LABELS.claimsToBe", now: rows.find((r) => r.id === "LABELS.claimsToBe")!.now, correction: "babu wuri" },
    ],
    rows, "ha", read,
  );
  assert.deepEqual(p.edits.map((e) => [e.id, e.file]), [["LABELS.ticket", "src/lib/i18n.ts"]]);
  assert.deepEqual(p.skipped.map((s) => s.id), ["NO.such.row", derived.id, "BIG_WORDS.verified", "LABELS.claimsToBe"]);
  assert.match(p.skipped[1].reason, /by hand/);
  assert.match(p.skipped[2].reason, /changed since this sheet was made/);
  assert.match(p.skipped[3].reason, /placeholders/);
  assert.equal(read("src/lib/i18n.ts").includes("(gyara)"), false, "planning never writes");
});

test("apply-review writes every correction to the right string, in a copy of the app", { timeout: 120_000 }, async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "tabbat-review-"));
  try {
    for (const d of ["src", "scripts"]) cpSync(path.join(ROOT, d), path.join(tmp, "tabbat", d), { recursive: true });
    for (const f of ["tsconfig.json", "package.json"]) cpSync(path.join(ROOT, f), path.join(tmp, "tabbat", f));
    symlinkSync(path.join(ROOT, "node_modules"), path.join(tmp, "tabbat", "node_modules"));
    for (const s of SHEETS) {
      const rows = await rowsFor(s.lang, ROOT);
      // An invented correction for every row the script can write: the old text with a marker on the end.
      const fixes = Object.fromEntries(rows.filter((r) => r.src).map((r, i) => [r.id, `${r.now} [R${i}]`]));
      const sheetPath = path.join(tmp, `review-${s.file}.csv`);
      writeFileSync(sheetPath, filled(s.name, rows, fixes));
      const cli = path.join(tmp, "tabbat", "scripts", "apply-review.mts");
      const env = { ...process.env, ANTHROPIC_API_KEY: "", TABBAT_LLM_URL: "" };
      const copy = path.join(tmp, "tabbat/src/lib/i18n.ts");
      const untouched = readFileSync(copy, "utf8");
      const dry = spawnSync(process.execPath, ["--import", "tsx", cli, sheetPath], { cwd: path.join(tmp, "tabbat"), encoding: "utf8", env });
      assert.equal(dry.status, 0, dry.stderr);
      const skips = dry.stdout.split("\n").filter((l) => l.startsWith("skipped "));
      assert.deepEqual(skips, [], `${s.name}: nothing may be skipped`);
      assert.match(dry.stdout, new RegExp(`${Object.keys(fixes).length} to change, 0 skipped`));
      assert.match(dry.stdout, /Dry run: nothing was written/);
      assert.equal(readFileSync(copy, "utf8"), untouched, "a dry run writes nothing");
      // --write checks the result in a fresh process and puts the files back if any row is wrong.
      const wet = spawnSync(process.execPath, ["--import", "tsx", cli, sheetPath, "--write"], { cwd: path.join(tmp, "tabbat"), encoding: "utf8", env });
      assert.equal(wet.status, 0, `${s.name}: ${wet.stderr}`);
      assert.match(wet.stdout, /Written and checked/);
      assert.ok(readFileSync(copy, "utf8").includes("[R0]"));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
