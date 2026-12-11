// Moving the public state to SQL tables: nothing lost, every hash still checks, no keys exported.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

process.env.TABBAT_DATA_DIR = mkdtempSync(path.join(tmpdir(), "tabbat-sql-"));

import * as T from "../src/lib/tabbat";
import { verifyChain } from "../src/lib/registry";
import { exportSql, registryFromRows } from "../src/lib/sql-export";

async function filled() {
  const d = T.db();
  await T.verify("INEC says voting in Gombe moves to Sunday, share before they delete it. Call 08012345678", { channel: "web", lang: "en" });
  await T.verify("Na true say dem don shift election? O'Brien's cousin said so", { channel: "web", lang: "pcm" });
  return d.state;
}

test("the export loads into a database and the registry re-verifies, hash for hash", async () => {
  const state = await filled();
  const sql = exportSql(state, "sqlite");
  const db = new DatabaseSync(":memory:");
  db.exec(sql);
  const rows = db.prepare("SELECT * FROM registry_entries").all() as Parameters<typeof registryFromRows>[0];
  const back = registryFromRows(rows);
  assert.equal(back.length, state.registry.length);
  assert.deepEqual(back.map((e) => e.hash), state.registry.map((e) => e.hash));
  assert.equal(verifyChain(back).ok, true);
  const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
  assert.equal(count("fact_checks"), state.factChecks.length);
  assert.equal(count("review_items"), state.queue.length);
  assert.ok(state.queue.length >= 2);
  assert.equal(count("social_posts"), state.xPosts.length);
  assert.equal(count("audit_events"), state.audit.length);
  assert.equal(count("counts"), Object.keys(state.metrics).length);
  const item = db.prepare("SELECT doc FROM review_items WHERE id = ?").get(state.queue[0].id) as { doc: string };
  assert.deepEqual(JSON.parse(item.doc), JSON.parse(JSON.stringify(state.queue[0])));
  const head = db.prepare("SELECT value FROM export_meta WHERE name = 'registryHead'").get() as { value: string };
  assert.equal(head.value, state.registry.at(-1)!.hash);
});

test("the tables refuse a forked registry", async () => {
  const state = await filled();
  const db = new DatabaseSync(":memory:");
  db.exec(exportSql(state, "sqlite"));
  const last = state.registry.at(-1)!;
  // A second entry that claims to follow the same entry as an existing one.
  const fork = db.prepare("INSERT INTO registry_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  assert.throws(() => fork.run(last.seq + 1, last.ts, last.type, last.actor, last.keyId, "{}", last.prevHash, "sig", "a-new-hash"), /UNIQUE/);
});

test("the PostgreSQL export is add-only for the registry and holds no keys", async () => {
  const state = await filled();
  const sql = exportSql(state, "postgres");
  assert.match(sql, /CREATE TRIGGER registry_entries_add_only BEFORE UPDATE OR DELETE ON registry_entries/);
  assert.match(sql, /doc JSONB NOT NULL/);
  assert.match(sql, /^BEGIN;$/m);
  assert.match(sql, /^COMMIT;$/m);
  assert.doesNotMatch(sql, /PRIVATE KEY|privateKeyPem|sessionSecret/);
  // Quotes are doubled, so text cannot end a string early.
  assert.match(sql, /O''Brien/);
  assert.doesNotMatch(sql.replace(/''/g, ""), /O'Brien/);
});
