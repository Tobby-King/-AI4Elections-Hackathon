/** Private keys at rest: AES-256-GCM with a key from the environment. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { generateEd25519 } from "../src/lib/crypto";
import { encryptionKey, KEY_ENV, requireKeyInProduction, seal, unseal } from "../src/lib/key-encryption";
import { loadDb, resetDbCache } from "../src/lib/store";

const env = process.env as Record<string, string | undefined>;
const KEY = randomBytes(32).toString("base64");
let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tabbat-enc-"));
  env.TABBAT_DATA_DIR = dir;
  delete env[KEY_ENV];
  resetDbCache();
});

/** A data folder with a registry, saved the way the app saves it. */
function makeData() {
  const d = loadDb(generateEd25519);
  d.state.registry.push({ body: {} } as never);
  d.save();
  return d.keys.operator.privateKeyPem;
}

const keysFile = () => readFileSync(path.join(dir, "keys.json"), "utf8");

test("sealed text opens with the same key only, and any change is caught", () => {
  const key = randomBytes(32);
  const box = seal("secret text", key);
  assert.equal(unseal(box, key), "secret text");
  assert.throws(() => unseal(box, randomBytes(32)), /wrong/);
  const data = Buffer.from(box.data, "base64");
  data[0] ^= 1;
  assert.throws(() => unseal({ ...box, data: data.toString("base64") }, key), /changed/);
  assert.notEqual(seal("secret text", key).iv, box.iv, "a new random IV every time");
});

test("with the key set, keys.json never holds a private key in plain text", () => {
  env[KEY_ENV] = KEY;
  const pem = makeData();
  const file = keysFile();
  assert.doesNotMatch(file, /PRIVATE KEY|sessionSecret/);
  assert.equal(JSON.parse(file).enc, "aes-256-gcm");
  resetDbCache();
  assert.equal(loadDb(generateEd25519).keys.operator.privateKeyPem, pem, "reads back after a restart");
});

test("a plain-text keys.json is encrypted when it is first loaded with a key", () => {
  const pem = makeData();
  assert.match(keysFile(), /PRIVATE KEY/);
  resetDbCache();
  env[KEY_ENV] = KEY;
  assert.equal(loadDb(generateEd25519).keys.operator.privateKeyPem, pem);
  assert.doesNotMatch(keysFile(), /PRIVATE KEY/, "migrated at load, before any other change");
});

test("an encrypted file without its key, or with another key, stops with a clear message", () => {
  env[KEY_ENV] = KEY;
  makeData();
  resetDbCache();
  delete env[KEY_ENV];
  assert.throws(() => loadDb(generateEd25519), new RegExp(`encrypted. Set ${KEY_ENV}`));
  resetDbCache();
  env[KEY_ENV] = randomBytes(32).toString("base64");
  assert.throws(() => loadDb(generateEd25519), /cannot be opened/);
});

test("production refuses to start without the key; a badly formed key is never ignored", () => {
  const was = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    assert.throws(requireKeyInProduction, /will not start in production/);
    assert.throws(() => loadDb(generateEd25519), /will not start in production/);
    env[KEY_ENV] = KEY;
    assert.doesNotThrow(requireKeyInProduction);
  } finally {
    if (was === undefined) delete env.NODE_ENV; else env.NODE_ENV = was;
  }
  env[KEY_ENV] = Buffer.alloc(16).toString("base64");
  assert.throws(encryptionKey, /32 bytes/);
  env[KEY_ENV] = randomBytes(32).toString("base64url");
  assert.equal(encryptionKey()?.length, 32, "base64url is accepted too");
});
