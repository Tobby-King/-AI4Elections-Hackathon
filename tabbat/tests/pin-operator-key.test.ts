/**
 * The script that builds the registry operator's public key into the phone apps.
 * Uses the public registry export the phone tests use. It holds no private keys.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradleProperties, HOSTED_DEMO_KEY, operatorKeyFromExport, xcconfig } from "../scripts/pin-operator-key.mjs";

const json = readFileSync(new URL("../ios/TabbatTests/registry.json", import.meta.url), "utf8");
const genesisKey = JSON.parse(json).entries[0].body.publicKey as string;

test("takes the operator key from a sound registry export", () => {
  assert.equal(operatorKeyFromExport(json), genesisKey);
});

test("refuses an export that does not verify", () => {
  assert.throws(() => operatorKeyFromExport(json.replace("20 February 2027", "27 February 2027")), /does not verify/);
  assert.throws(() => operatorKeyFromExport(json.replace(genesisKey, "A".repeat(43))), /does not verify/);
  assert.throws(() => operatorKeyFromExport("{\"entries\":[]}"), /no entries/);
  assert.throws(() => operatorKeyFromExport("not json"), /not JSON/);
});

test("writes only the public key, as the release key; debug stays empty", () => {
  const ios = xcconfig(genesisKey);
  assert.match(ios, new RegExp(`^TABBAT_OPERATOR_KEY\\[config=Release\\] = ${genesisKey}$`, "m"));
  assert.match(ios, /^TABBAT_OPERATOR_KEY =$/m);
  assert.match(gradleProperties(genesisKey), new RegExp(`^tabbat.operatorKey=${genesisKey}$`, "m"));
  assert.doesNotMatch(ios + gradleProperties(genesisKey), /PRIVATE KEY|privateKey/);
  // --clear writes an empty release key.
  assert.match(xcconfig(""), /^TABBAT_OPERATOR_KEY\[config=Release\] = $/m);
  assert.match(gradleProperties(""), /^tabbat.operatorKey=$/m);
});

test("the committed files pin release builds to the hosted demo's public key, and debug builds to none", () => {
  assert.match(HOSTED_DEMO_KEY, /^[A-Za-z0-9_-]{43}$/);
  const ios = readFileSync(new URL("../ios/Config/Pinning.xcconfig", import.meta.url), "utf8");
  const android = readFileSync(new URL("../android/pinning.properties", import.meta.url), "utf8");
  assert.equal(ios, xcconfig(HOSTED_DEMO_KEY));
  assert.equal(android, gradleProperties(HOSTED_DEMO_KEY));
  // Each setting line holds only a public key or nothing; no private key anywhere.
  const settings = [...ios.split("\n"), ...android.split("\n")].filter((l) => l.trim() && !/^\s*(\/\/|#)/.test(l));
  assert.deepEqual(settings, [
    "TABBAT_OPERATOR_KEY =",
    `TABBAT_OPERATOR_KEY[config=Release] = ${HOSTED_DEMO_KEY}`,
    `tabbat.operatorKey=${HOSTED_DEMO_KEY}`,
  ]);
  assert.doesNotMatch(ios + android, /PRIVATE KEY|privateKey|-----BEGIN/);
});
