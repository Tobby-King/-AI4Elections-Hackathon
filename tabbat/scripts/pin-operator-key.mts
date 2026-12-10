/**
 * Builds the registry operator's PUBLIC key into the iPhone and Android apps.
 *
 *   npx tsx scripts/pin-operator-key.mts https://your-server.example   reads /api/registry from your own server
 *   npx tsx scripts/pin-operator-key.mts registry.json                 reads a saved copy of /api/registry
 *   npx tsx scripts/pin-operator-key.mts --clear                       removes the release key (test builds only)
 *   add --print to show the key and write nothing
 *
 * It writes the RELEASE key in ios/Config/Pinning.xcconfig and android/pinning.properties. Then build both apps.
 * A release build accepts only a signed list whose first entry (the "genesis") carries this key.
 * Debug builds get no key from these files, for testing against a local server.
 * The committed files pin release builds to the hosted demo: HOSTED_DEMO_KEY below.
 *
 * The key is checked before it is written: the whole list must verify, and the genesis entry must be
 * signed by the key it names. That does not prove the server is yours. Compare the printed key with the
 * one your own server shows, over a channel you trust, before you ship. Only a public key is ever written.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Registry from "../src/lib/registry";
// Run directly with tsx, this .mts file sees registry.ts as CommonJS, so its exports sit under "default".
const { verifyChain } = ((Registry as { default?: typeof Registry }).default ?? Registry) as typeof Registry;
import type { RegistryEntry } from "../src/lib/types";

const KEY = /^[A-Za-z0-9_-]{43}$/;

/** The hosted public demo and its operator public key. Release builds are pinned to it by default. */
export const HOSTED_DEMO = "https://tabbat-production.up.railway.app";
export const HOSTED_DEMO_KEY = "rPwE5Z5ofDdQb5GuDKLziFkJQ-S8O_qltb3QssZR8uU";

/** The operator key from a public registry export. Throws a plain-English error if the list is not sound. */
export function operatorKeyFromExport(json: string): string {
  let data: unknown;
  try { data = JSON.parse(json); } catch { throw new Error("That is not a registry export: it is not JSON."); }
  const entries = (data as { entries?: unknown })?.entries;
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("That is not a registry export: it has no entries.");
  const first = entries[0] as RegistryEntry;
  if (first?.type !== "registry.genesis") throw new Error("The list does not start with a genesis entry.");
  const key = (first.body as { publicKey?: unknown })?.publicKey;
  if (typeof key !== "string" || !KEY.test(key)) throw new Error("The genesis entry has no valid public key.");
  const report = verifyChain(entries as RegistryEntry[]);
  if (!report.ok) throw new Error(`The list does not verify, so its key was not used. Entry #${report.errors[0].seq}: ${report.errors[0].problem}.`);
  return key;
}

export function xcconfig(key: string): string {
  return `// The registry operator's PUBLIC key for release builds: 43 letters, digits, - or _.
// A release build accepts only a signed list whose first entry carries this key.
// Never put a private key here.
//
// Set it from the tabbat folder with:
//   npx tsx scripts/pin-operator-key.mts <server address or registry file>
//
// The committed key is the hosted demo's (${HOSTED_DEMO}).
// Debug builds are never pinned: they trust the key the server sends, for testing
// against a local demo server. An empty release key makes release builds unpinned too.
TABBAT_OPERATOR_KEY =
TABBAT_OPERATOR_KEY[config=Release] = ${key}
`;
}

export function gradleProperties(key: string): string {
  return `# The registry operator's PUBLIC key for release builds: 43 letters, digits, - or _.
# A release build accepts only a signed list whose first entry carries this key.
# Never put a private key here.
#
# Set it from the tabbat folder with:
#   npx tsx scripts/pin-operator-key.mts <server address or registry file>
# or for one build: ./gradlew assembleRelease -Ptabbat.operatorKey=<key>
#
# The committed key is the hosted demo's (${HOSTED_DEMO}).
# Debug builds are not pinned (unless you pass -Ptabbat.operatorKey): they trust the key
# the server sends, for testing against a local demo server. An empty release key makes
# release builds unpinned too.
tabbat.operatorKey=${key}
`;
}

async function read(source: string): Promise<string> {
  if (/^https?:\/\//.test(source)) {
    const url = new URL("/api/registry", source);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} answered ${res.status}.`);
    return res.text();
  }
  return readFileSync(source, "utf8");
}

async function main(args: string[]) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const print = args.includes("--print");
  const rest = args.filter((a) => a !== "--print");
  let key = "";
  if (rest[0] === "--clear") {
    console.log("Clearing the release key. Release builds made now trust the key the server sends.");
  } else if (rest.length === 1) {
    key = operatorKeyFromExport(await read(rest[0]));
    console.log(`Operator public key: ${key}`);
    console.log("Compare it with the key your own server shows before you ship.");
  } else {
    console.error("Usage: npx tsx scripts/pin-operator-key.mts <server address | registry file | --clear> [--print]");
    process.exit(2);
  }
  if (print) return;
  writeFileSync(path.join(root, "ios/Config/Pinning.xcconfig"), xcconfig(key));
  writeFileSync(path.join(root, "android/pinning.properties"), gradleProperties(key));
  console.log("Wrote the release key to ios/Config/Pinning.xcconfig and android/pinning.properties. Rebuild both apps.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
