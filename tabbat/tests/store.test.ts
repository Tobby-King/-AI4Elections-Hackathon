// SQLite store: the one-time move from JSON, and saves from several places at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA = (process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-store-")));

import * as T from "../src/lib/tabbat";
import { generateEd25519 } from "../src/lib/crypto";
import { DocFile, FileExistsError } from "../src/lib/doc-file";
import { FILES, loadDb, resetDbCache } from "../src/lib/store";

const noNewKeys = () => {
  throw new Error("keys must come from the old files, not be made again");
};
const use = (dir: string) => {
  resetDbCache();
  process.env.TABBAT_DATA_DIR = dir;
};
const backups = (dir: string, kind = "json-backup") => readdirSync(dir).filter((f) => f.startsWith(`${kind}-`));

/** A data folder in the old layout: state.json and keys.json, as the JSON store wrote them. */
async function oldFolder(): Promise<{ dir: string; state: string; keys: string }> {
  use(DATA);
  const d = T.db();
  await T.verify("INEC says voting in Gombe moves to Sunday, share before they delete it", { channel: "web", lang: "en" });
  const dir = mkdtempSync(path.join(tmpdir(), "tabbat-old-"));
  const state = JSON.stringify(d.state, null, 1);
  const keys = JSON.stringify(d.keys, null, 1);
  writeFileSync(path.join(dir, FILES.oldState), state, { mode: 0o600 });
  writeFileSync(path.join(dir, FILES.oldKeys), keys, { mode: 0o600 });
  return { dir, state, keys };
}

test("JSON data is moved into SQLite once, and the JSON files are kept unchanged", async () => {
  const old = await oldFolder();
  try {
    use(old.dir);
    const d = loadDb(noNewKeys);
    assert.deepEqual(d.state, JSON.parse(old.state));
    assert.deepEqual(d.keys, JSON.parse(old.keys));
    assert.ok(existsSync(path.join(old.dir, FILES.state)) && existsSync(path.join(old.dir, FILES.keys)));
    assert.ok(!existsSync(path.join(old.dir, FILES.oldState)) && !existsSync(path.join(old.dir, FILES.oldKeys)));
    const [b] = backups(old.dir);
    assert.ok(b, "a backup folder");
    assert.equal(readFileSync(path.join(old.dir, b, FILES.oldState), "utf8"), old.state);
    assert.equal(readFileSync(path.join(old.dir, b, FILES.oldKeys), "utf8"), old.keys);

    // The app works on the moved data, and a restart reads it back the same.
    const v = await T.verify("INEC says voting in Gombe moves to Sunday, share before they delete it", { channel: "web", lang: "en" });
    assert.ok(v.ticket);
    const after = structuredClone(d.state);
    use(old.dir);
    assert.deepEqual(loadDb(noNewKeys).state, after);
    // A second start does not move anything again.
    assert.deepEqual(backups(old.dir), [b]);
  } finally {
    use(DATA);
  }
});

test("a move that stopped half-way is finished on the next start, and nothing is lost", async () => {
  const old = await oldFolder();
  try {
    // Stopped after both .db files were made, before the JSON files were moved.
    use(old.dir);
    loadDb(noNewKeys);
    const [b] = backups(old.dir);
    for (const f of [FILES.oldState, FILES.oldKeys]) copyFileSync(path.join(old.dir, b, f), path.join(old.dir, f));
    use(old.dir);
    assert.deepEqual(loadDb(noNewKeys).state, JSON.parse(old.state));
    assert.equal(backups(old.dir).length, 2);
    assert.ok(!existsSync(path.join(old.dir, FILES.oldState)));

    // Stopped after keys.db was made, before state.db.
    use(old.dir);
    loadDb(noNewKeys);
    resetDbCache();
    rmSync(path.join(old.dir, FILES.state));
    for (const f of [FILES.oldState, FILES.oldKeys]) copyFileSync(path.join(old.dir, b, f), path.join(old.dir, f));
    use(old.dir);
    const d = loadDb(noNewKeys);
    assert.deepEqual(d.state, JSON.parse(old.state));
    assert.deepEqual(d.keys, JSON.parse(old.keys));
    assert.equal(backups(old.dir, "unfinished-move").length, 1, "the half-made keys.db is kept, not deleted");
  } finally {
    use(DATA);
  }
});

test("JSON files that do not match the SQLite data are left alone", async () => {
  const old = await oldFolder();
  try {
    use(old.dir);
    loadDb(noNewKeys);
    const other = JSON.stringify({ ...JSON.parse(old.state), createdAt: "2020-01-01T00:00:00.000Z" });
    writeFileSync(path.join(old.dir, FILES.oldState), other);
    use(old.dir);
    assert.deepEqual(loadDb(noNewKeys).state, JSON.parse(old.state));
    assert.equal(readFileSync(path.join(old.dir, FILES.oldState), "utf8"), other);
  } finally {
    use(DATA);
  }
});

test("damaged or half-present JSON stops the move, and nothing is written", async () => {
  const old = await oldFolder();
  try {
    for (const [file, text] of [[FILES.oldState, "{"], [FILES.oldKeys, "{}"], [FILES.oldState, JSON.stringify({ registry: [] })]] as const) {
      const dir = mkdtempSync(path.join(tmpdir(), "tabbat-oldbad-"));
      writeFileSync(path.join(dir, FILES.oldState), old.state);
      writeFileSync(path.join(dir, FILES.oldKeys), old.keys);
      writeFileSync(path.join(dir, file), text);
      use(dir);
      assert.throws(() => loadDb(generateEd25519), (e: Error) => e.name === "DataError" && e.message.includes(file), `${file} ${text}`);
      assert.deepEqual(readdirSync(dir).sort(), [FILES.oldKeys, FILES.oldState], "no .db file and no backup folder");
      assert.equal(readFileSync(path.join(dir, file), "utf8"), text);
    }
    const dir = mkdtempSync(path.join(tmpdir(), "tabbat-oldhalf-"));
    writeFileSync(path.join(dir, FILES.oldState), old.state);
    use(dir);
    assert.throws(() => loadDb(generateEd25519), (e: Error) => e.name === "DataError" && e.message.includes(FILES.oldKeys));
    assert.deepEqual(readdirSync(dir), [FILES.oldState]);
  } finally {
    use(DATA);
  }
});

// --- Saves from several places at once --------------------------------------

test("two open copies of one file can both add and remove, without undoing each other", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "tabbat-doc-")), "d.db");
  DocFile.create(file, { list: [{ n: 0 }], title: "start" });
  assert.throws(() => DocFile.create(file, { list: [] }), FileExistsError, "never replaces a file");
  const a = DocFile.open(file), b = DocFile.open(file);
  try {
    const da = a.load() as { list: { n: number }[]; title: string };
    const db = b.load() as { list: { n: number }[]; title: string };
    da.list.push({ n: 1 });
    a.save(da);
    db.list.push({ n: 2 });
    b.save(db);
    da.list.shift();
    a.save(da);
    db.list[db.list.length - 1].n = 22;
    b.save(db);
    const c = DocFile.open(file);
    const seen = (c.load() as { list: { n: number }[] }).list.map((x) => x.n).sort();
    c.close();
    // a removed 0 and added 1; b added 2 and changed it to 22. b's old copy of 0 did not bring it back.
    assert.deepEqual(seen, [1, 22]);
  } finally {
    a.close();
    b.close();
  }
});

test("many processes saving to one file at the same time lose nothing", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tabbat-procs-"));
  const file = path.join(dir, "d.db");
  DocFile.create(file, { list: [] });
  const WORKERS = 4, EACH = 150;
  const docFile = path.resolve("src/lib/doc-file.ts");
  const code = `
    // This package's .ts files load as CommonJS, so the names sit on the default export.
    const m = await import(${JSON.stringify(docFile)});
    const { DocFile } = m.default ?? m;
    const f = DocFile.open(${JSON.stringify(file)});
    const d = f.load();
    for (let i = 0; i < ${EACH}; i++) { d.list.push({ w: process.argv[1], i }); f.save(d); }
    f.close();
  `;
  const run = (w: number) =>
    new Promise<string>((resolve) => {
      const p = spawn(process.execPath, ["--no-warnings", "--import", "tsx", "--input-type=module", "-e", code, String(w)], { stdio: ["ignore", "ignore", "pipe"] });
      let err = "";
      p.stderr.on("data", (c) => (err += c));
      p.on("close", (status) => resolve(status === 0 ? "" : `worker ${w}: ${status} ${err}`));
    });
  const errors = (await Promise.all(Array.from({ length: WORKERS }, (_, w) => run(w)))).filter(Boolean);
  assert.deepEqual(errors, []);
  const c = new DatabaseSync(file);
  try {
    assert.equal((c.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check, "ok");
    assert.equal((c.prepare("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode, "wal");
    const rows = (c.prepare("SELECT json FROM rows WHERE field = 'list'").all() as { json: string }[]).map((r) => JSON.parse(r.json) as { w: string; i: number });
    assert.equal(rows.length, WORKERS * EACH);
    for (let w = 0; w < WORKERS; w++) assert.deepEqual(rows.filter((r) => r.w === String(w)).map((r) => r.i).sort((x, y) => x - y), Array.from({ length: EACH }, (_, i) => i), `worker ${w}`);
  } finally {
    c.close();
  }
});

test("many checks at once are all saved, and a restart reads back the same data", async () => {
  use(DATA);
  T.db();
  const before = T.queue("all").length;
  const texts = Array.from({ length: 40 }, (_, i) => `INEC says polling unit ${i + 100} in Jigawa moves to a new school on the eve of voting, tell everyone`);
  await Promise.all(texts.map((t) => T.verify(t, { channel: "web", lang: "en" })));
  const mem = structuredClone(T.db().state);
  assert.ok(T.queue("all").length > before);
  use(DATA);
  assert.deepEqual(loadDb(noNewKeys).state, mem);
});
