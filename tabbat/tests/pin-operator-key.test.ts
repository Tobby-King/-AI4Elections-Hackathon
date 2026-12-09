/**
 * The script that builds the registry operator's public key into the phone apps.
 * Uses the public registry export the phone tests use. It holds no private keys.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradleProperties, operatorKeyFromExport, xcconfig } from "../scripts/pin-operator-key.mjs";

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

test("writes only the public key, and the committed files are the unpinned ones", () => {
  assert.match(xcconfig(genesisKey), new RegExp(`^TABBAT_OPERATOR_KEY = ${genesisKey}$`, "m"));
  assert.match(gradleProperties(genesisKey), new RegExp(`^tabbat.operatorKey=${genesisKey}$`, "m"));
  assert.doesNotMatch(xcconfig(genesisKey) + gradleProperties(genesisKey), /PRIVATE KEY|privateKey/);
  assert.equal(readFileSync(new URL("../ios/Config/Pinning.xcconfig", import.meta.url), "utf8"), xcconfig(""));
  assert.equal(readFileSync(new URL("../android/pinning.properties", import.meta.url), "utf8"), gradleProperties(""));
});
