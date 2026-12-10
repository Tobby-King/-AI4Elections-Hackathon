/**
 * Sealed sets (scripts/eval-sets/final*.jsonl, or any set with a .meta.json
 * seal beside it) are scored only by scripts/eval-final.mts, which checks the
 * seal and counts the runs. Other evaluation scripts call refuseSealed first.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const SEALED_MESSAGE = "this is a sealed set: only scripts/eval-final.mts may score it (it checks the seal and counts the runs)";

/**
 * Throws if `set` (a name in `dir`, or a path) is sealed. The name and the
 * seal file are checked before the set is read; a renamed copy is caught by
 * its SHA-256, compared with the values in the seal files of `dir`.
 */
export function refuseSealed(set: string, dir = path.resolve("scripts/eval-sets")): void {
  const file = path.resolve(dir, set);
  if (/^final/i.test(path.basename(file)) || existsSync(file.replace(/\.jsonl$/i, "") + ".meta.json")) throw new Error(SEALED_MESSAGE);
  const seals = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".meta.json")) : [];
  const sealed = seals.flatMap((f) => readFileSync(path.join(dir, f), "utf8").toLowerCase().match(/\b[0-9a-f]{64}\b/g) ?? []);
  if (sealed.length && existsSync(file) && sealed.includes(createHash("sha256").update(readFileSync(file)).digest("hex"))) throw new Error(SEALED_MESSAGE);
}
