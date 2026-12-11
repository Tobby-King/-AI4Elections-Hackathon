/**
 * Writes Tabbat's public state (state.db) as SQL for PostgreSQL, the first step
 * of the move in docs/growth-cost-pilot.md. Private keys are never exported.
 *
 *   npx tsx scripts/export-sql.mts --data-dir /path/to/data --out tabbat.sql [--dialect postgres|sqlite]
 *   createdb tabbat && psql -v ON_ERROR_STOP=1 -d tabbat -f tabbat.sql
 *
 * It checks the registry chain before writing and refuses a broken one.
 * Run it on a stopped server or a copy of the data folder.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { Dialect } from "../src/lib/sql-export";
import type { PublicState } from "../src/lib/store";

const { DocFile } = await import("../src/lib/doc-file");
const { verifyChain } = await import("../src/lib/registry");
const { exportSql } = await import("../src/lib/sql-export");

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const dir = arg("data-dir") ?? process.env.TABBAT_DATA_DIR ?? path.join(process.cwd(), "data");
const out = arg("out") ?? "tabbat-export.sql";
const dialect = (arg("dialect") ?? "postgres") as Dialect;
if (!["postgres", "sqlite"].includes(dialect)) throw new Error("--dialect must be postgres or sqlite");

const f = DocFile.open(path.join(dir, "state.db"));
const state = f.load() as unknown as PublicState;
f.close();
const chain = verifyChain(state.registry);
if (!chain.ok) {
  console.error(`Refused: the registry fails its check (${chain.errors.length} problem(s)). Restore from a backup first.`);
  process.exit(1);
}
writeFileSync(out, exportSql(state, dialect), { mode: 0o600 });
console.log(`Wrote ${out}: ${state.registry.length} registry entries (head ${chain.headHash.slice(0, 12)}), ${state.factChecks.length} fact-checks, ${state.queue.length} review items, ${state.audit.length} audit events.`);
