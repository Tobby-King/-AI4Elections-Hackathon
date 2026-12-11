/**
 * Moving the public state out of SQLite: writes it as plain SQL, one table per
 * list, for PostgreSQL (or SQLite, which the tests use as a stand-in).
 *
 * This is the first, tested step of the migration in docs/growth-cost-pilot.md
 * ("Move to PostgreSQL"). It copies data; it does not make the app run on
 * PostgreSQL. Private keys (keys.db) are never exported: they belong in a key
 * service, not a database.
 *
 * Registry entries keep their body as the exact JSON text, so every hash and
 * signature can be checked again after the move. Two rules from the plan are
 * enforced by the database itself:
 * - prev_hash is UNIQUE, so two entries can never follow the same entry;
 * - on PostgreSQL a trigger refuses UPDATE and DELETE: the registry is add-only.
 */
import type { PublicState } from "./store";
import type { RegistryEntry } from "./types";

export type Dialect = "postgres" | "sqlite";

const q = (v: unknown): string => (v === undefined || v === null ? "NULL" : typeof v === "number" ? (Number.isFinite(v) ? String(v) : "NULL") : `'${String(v).replace(/'/g, "''")}'`);
const json = (v: unknown) => q(JSON.stringify(v));

function types(d: Dialect) {
  return d === "postgres" ? { json: "JSONB", int: "BIGINT", float: "DOUBLE PRECISION" } : { json: "TEXT", int: "INTEGER", float: "REAL" };
}

/** The tables. Same names and columns in both dialects. */
export function schemaSql(d: Dialect): string {
  const t = types(d);
  const out = [
    `CREATE TABLE registry_entries (seq ${t.int} PRIMARY KEY, ts TEXT NOT NULL, type TEXT NOT NULL, actor TEXT NOT NULL, key_id TEXT NOT NULL, body TEXT NOT NULL, prev_hash TEXT NOT NULL UNIQUE, sig TEXT NOT NULL, hash TEXT NOT NULL UNIQUE);`,
    `CREATE TABLE fact_checks (id TEXT PRIMARY KEY, origin TEXT NOT NULL, rating TEXT NOT NULL, published_at TEXT NOT NULL, doc ${t.json} NOT NULL);`,
    `CREATE TABLE review_items (id TEXT PRIMARY KEY, ticket TEXT NOT NULL, status TEXT NOT NULL, lang TEXT NOT NULL, score ${t.float} NOT NULL, created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, doc ${t.json} NOT NULL);`,
    `CREATE INDEX review_items_open ON review_items (status, score, last_seen_at);`,
    `CREATE TABLE social_posts (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, doc ${t.json} NOT NULL);`,
    `CREATE TABLE audit_events (n ${t.int} PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, ref TEXT, detail TEXT);`,
    `CREATE TABLE counts (name TEXT PRIMARY KEY, n ${t.int} NOT NULL);`,
    `CREATE TABLE export_meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  ];
  if (d === "postgres") {
    out.push(
      `CREATE FUNCTION tabbat_add_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '% is add-only', TG_TABLE_NAME; END $$;`,
      `CREATE TRIGGER registry_entries_add_only BEFORE UPDATE OR DELETE ON registry_entries FOR EACH ROW EXECUTE FUNCTION tabbat_add_only();`,
      `CREATE TRIGGER audit_events_add_only BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION tabbat_add_only();`,
    );
  }
  return out.join("\n");
}

/** The whole public state as SQL, in one transaction. */
export function exportSql(state: PublicState, d: Dialect = "postgres", exportedAt = new Date().toISOString()): string {
  const lines: string[] = [
    `-- Tabbat public state, exported ${exportedAt}. No private keys. Dialect: ${d}.`,
    "BEGIN;",
    schemaSql(d),
  ];
  for (const e of state.registry) {
    lines.push(`INSERT INTO registry_entries VALUES (${[e.seq, e.ts, e.type, e.actor, e.keyId, JSON.stringify(e.body), e.prevHash, e.sig, e.hash].map(q).join(", ")});`);
  }
  for (const f of state.factChecks) lines.push(`INSERT INTO fact_checks VALUES (${[q(f.id), q(f.origin), q(f.rating), q(f.publishedAt), json(f)].join(", ")});`);
  for (const r of state.queue) lines.push(`INSERT INTO review_items VALUES (${[q(r.id), q(r.ticket), q(r.status), q(r.lang), q(r.score), q(r.createdAt), q(r.lastSeenAt), json(r)].join(", ")});`);
  for (const p of state.xPosts) lines.push(`INSERT INTO social_posts VALUES (${[q(p.id), q(p.createdAt), json(p)].join(", ")});`);
  state.audit.forEach((a, n) => lines.push(`INSERT INTO audit_events VALUES (${[n, a.at, a.actor, a.action, a.ref, a.detail].map(q).join(", ")});`));
  for (const [name, n] of Object.entries(state.metrics ?? {})) lines.push(`INSERT INTO counts VALUES (${q(name)}, ${q(n)});`);
  const meta: Record<string, string | undefined> = {
    createdAt: state.createdAt,
    demoTrafficAt: state.demoTrafficAt,
    exportedAt,
    registryLength: String(state.registry.length),
    registryHead: state.registry.at(-1)?.hash,
  };
  for (const [k, v] of Object.entries(meta)) if (v !== undefined) lines.push(`INSERT INTO export_meta VALUES (${q(k)}, ${q(v)});`);
  lines.push("COMMIT;", "");
  return lines.join("\n");
}

/** Rebuilds registry entries from rows read back out of registry_entries, oldest first. */
export function registryFromRows(rows: { seq: number | bigint; ts: string; type: string; actor: string; key_id: string; body: string; prev_hash: string; sig: string; hash: string }[]): RegistryEntry[] {
  return [...rows]
    .sort((a, b) => Number(a.seq) - Number(b.seq))
    .map((r) => ({ seq: Number(r.seq), ts: r.ts, type: r.type as RegistryEntry["type"], actor: r.actor, keyId: r.key_id, body: JSON.parse(r.body), prevHash: r.prev_hash, sig: r.sig, hash: r.hash }));
}
