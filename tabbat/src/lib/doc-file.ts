/**
 * One SQLite file that holds one plain object (Node's built-in node:sqlite,
 * Node 22.13 or newer, so there is nothing native to install).
 *
 * Each top-level field is a row in `fields`. A field that is a list of objects
 * is stored one object per row in `rows`, so a save only writes the objects
 * that were added, changed or removed. The file runs in WAL mode ("write-ahead
 * log": readers are not blocked while one writer adds to a side file).
 *
 * Saves from several processes are safe: each save is one transaction, and a
 * process only changes or removes the rows it has loaded or written itself.
 * Plain fields (not lists) are still "last save wins".
 */
import { existsSync, linkSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync, type StatementSync } from "node:sqlite";

export const SCHEMA_VERSION = 1;

const SCHEMA = `
CREATE TABLE fields (name TEXT PRIMARY KEY, json TEXT);
CREATE TABLE rows (rid INTEGER PRIMARY KEY AUTOINCREMENT, field TEXT NOT NULL, ord INTEGER NOT NULL, json TEXT NOT NULL);
CREATE INDEX rows_by_field ON rows (field, ord, rid);
CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
PRAGMA user_version = ${SCHEMA_VERSION};
`;

type Doc = Record<string, unknown>;
type Row = { ord: number; json: string };

/** A list of plain objects is stored one object per row. Anything else is stored whole. */
const isList = (v: unknown): v is object[] => Array.isArray(v) && v.every((x) => x !== null && typeof x === "object" && !Array.isArray(x));

export class DamagedFileError extends Error {
  override name = "DamagedFileError";
}

export class FileExistsError extends Error {
  override name = "FileExistsError";
}

export class DocFile {
  private readonly db: DatabaseSync;
  private blobs = new Map<string, string>();
  private lists = new Map<string, Map<number, Row>>();
  /** Which row each loaded or saved object lives in. Weak, so dropped objects are forgotten. */
  private readonly ids = new Map<string, WeakMap<object, number>>();
  private readonly q: Record<"setField" | "dropField" | "dropRows" | "insert" | "update" | "remove", StatementSync>;

  private constructor(db: DatabaseSync) {
    this.db = db;
    this.q = {
      setField: db.prepare("INSERT INTO fields (name, json) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET json = excluded.json"),
      dropField: db.prepare("DELETE FROM fields WHERE name = ?"),
      dropRows: db.prepare("DELETE FROM rows WHERE field = ?"),
      insert: db.prepare("INSERT INTO rows (field, ord, json) VALUES (?, ?, ?)"),
      update: db.prepare("UPDATE rows SET ord = ?, json = ? WHERE rid = ?"),
      remove: db.prepare("DELETE FROM rows WHERE rid = ?"),
    };
  }

  /**
   * Opens a file made by create(). Throws DamagedFileError if it is not one,
   * without writing anything to it first.
   */
  static open(file: string): DocFile {
    if (!existsSync(file)) throw new DamagedFileError(`${file} is missing`);
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(file);
      db.exec("PRAGMA busy_timeout = 10000");
      const v = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
      if (v !== SCHEMA_VERSION) throw new DamagedFileError(`${file} has schema version ${v}, expected ${SCHEMA_VERSION}`);
      const check = db.prepare("PRAGMA quick_check").all() as { quick_check: string }[];
      if (check.length !== 1 || check[0].quick_check !== "ok") throw new DamagedFileError(`${file} failed its check`);
      // WAL: one writer at a time, readers never wait. NORMAL: safe if the app crashes; the last
      // save can be lost if the whole machine loses power. secure_delete: removed rows are overwritten.
      db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;");
      return new DocFile(db);
    } catch (e) {
      try {
        db?.close();
      } catch {
        /* already closed */
      }
      throw e instanceof DamagedFileError ? e : new DamagedFileError(`${file}: ${(e as Error).message}`);
    }
  }

  /**
   * Makes a new file holding `doc` (and `meta`), in one step: it is written
   * under a temporary name and linked into place when complete. It never
   * replaces a file that is already there: it throws FileExistsError instead.
   * The file is private to the server's user; SQLite gives its side files the
   * same permissions.
   */
  static create(file: string, doc: Doc, meta: Record<string, string> = {}): void {
    if (existsSync(file)) throw new FileExistsError(`${file} is already there`);
    const tmp = `${file}.${process.pid}.new`;
    const drop = () => {
      for (const f of [tmp, `${tmp}-journal`, `${tmp}-wal`, `${tmp}-shm`]) rmSync(f, { force: true });
    };
    // A leftover from a crash of this same process number; the data it was made from is still there.
    drop();
    try {
      writeFileSync(tmp, "", { mode: 0o600, flag: "wx" });
      const db = new DatabaseSync(tmp);
      try {
        db.exec("PRAGMA journal_mode = DELETE;");
        db.exec(SCHEMA);
        const f = new DocFile(db);
        f.save(doc);
        for (const [k, v] of Object.entries(meta)) f.setMeta(k, v);
      } finally {
        db.close();
      }
      // A link fails if the name is taken, so two processes starting at once cannot replace each other's file.
      try {
        linkSync(tmp, file);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new FileExistsError(`${file} is already there`);
        throw e;
      }
    } finally {
      drop();
    }
  }

  /** Reads the whole object. Remembers what was read, so the next save only writes changes. */
  load(): Doc {
    const out: Doc = {};
    const rowsOf = this.db.prepare("SELECT rid, ord, json FROM rows WHERE field = ? ORDER BY ord, rid");
    for (const { name, json } of this.db.prepare("SELECT name, json FROM fields ORDER BY rowid").all() as { name: string; json: string | null }[]) {
      if (json === null) {
        const rows = rowsOf.all(name) as { rid: number; ord: number; json: string }[];
        const list = rows.map((r) => JSON.parse(r.json) as object);
        const known = new Map<number, Row>();
        const ids = new WeakMap<object, number>();
        rows.forEach((r, i) => {
          known.set(r.rid, { ord: r.ord, json: r.json });
          ids.set(list[i], r.rid);
        });
        out[name] = list;
        this.lists.set(name, known);
        this.ids.set(name, ids);
      } else {
        out[name] = JSON.parse(json);
        this.blobs.set(name, json);
      }
    }
    return out;
  }

  /** Writes what changed since the last load or save, in one transaction. */
  save(doc: Doc): void {
    const blobs = new Map(this.blobs);
    const lists = new Map(this.lists);
    const newIds: [string, object, number][] = [];
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const seen = new Set<string>();
      for (const [name, value] of Object.entries(doc)) {
        if (value === undefined || typeof value === "function") continue;
        seen.add(name);
        if (isList(value)) {
          if (!lists.has(name)) {
            blobs.delete(name);
            this.q.setField.run(name, null);
          }
          lists.set(name, this.saveList(name, value, lists.get(name) ?? new Map(), newIds));
        } else {
          const json = JSON.stringify(value);
          if (lists.delete(name)) this.q.dropRows.run(name);
          if (blobs.get(name) !== json) {
            this.q.setField.run(name, json);
            blobs.set(name, json);
          }
        }
      }
      for (const name of [...blobs.keys(), ...lists.keys()]) {
        if (seen.has(name)) continue;
        this.q.dropField.run(name);
        this.q.dropRows.run(name);
        blobs.delete(name);
        lists.delete(name);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        /* nothing to undo */
      }
      throw e;
    }
    this.blobs = blobs;
    this.lists = lists;
    for (const [name, obj, rid] of newIds) {
      if (!this.ids.has(name)) this.ids.set(name, new WeakMap());
      this.ids.get(name)!.set(obj, rid);
    }
  }

  /**
   * Rows keep the list's order through `ord`, which only has to rise along the
   * list. Adding to the end or removing from anywhere changes no other row.
   */
  private saveList(name: string, list: object[], known: Map<number, Row>, newIds: [string, object, number][]): Map<number, Row> {
    const ids = this.ids.get(name);
    const next = new Map<number, Row>();
    let prev = 0;
    for (const item of list) {
      const json = JSON.stringify(item);
      let rid = ids?.get(item);
      // The same object twice, or a row this process no longer has: store it as a new row.
      if (rid !== undefined && (!known.has(rid) || next.has(rid))) rid = undefined;
      if (rid !== undefined) {
        const old = known.get(rid)!;
        const ord = old.ord > prev ? old.ord : prev + 1;
        if (ord === old.ord && json === old.json) {
          next.set(rid, old);
          prev = ord;
          continue;
        }
        // 0 changes: another process removed the row. Then it is added again below.
        if (Number(this.q.update.run(ord, json, rid).changes) > 0) {
          next.set(rid, { ord, json });
          prev = ord;
          continue;
        }
      }
      const ord = prev + 1;
      const added = Number(this.q.insert.run(name, ord, json).lastInsertRowid);
      next.set(added, { ord, json });
      newIds.push([name, item, added]);
      prev = ord;
    }
    for (const rid of known.keys()) if (!next.has(rid)) this.q.remove.run(rid);
    return next;
  }

  getMeta(name: string): string | undefined {
    return (this.db.prepare("SELECT value FROM meta WHERE name = ?").get(name) as { value: string } | undefined)?.value;
  }

  setMeta(name: string, value: string): void {
    this.db.prepare("INSERT INTO meta (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value").run(name, value);
  }

  /**
   * Copies the write-ahead log into the main file and empties it. Removed rows
   * are then gone from the side file too, not only from the main file.
   */
  checkpoint(): void {
    this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}
