// The rules the phone runs by itself. Built into Shared/phone-rules.js by build-rules.sh.
// normalize.ts is imported, not copied, so phone and server use the same text rules.
import { extractCheckCode, forwardedCore, isBareCheckCode, isHarmlessCopy, normalize } from "../../src/lib/normalize";
import { containment, jaccard, shingles, wordDiff } from "../../src/lib/similarity";

// Same form the server signs (canonicalJson in src/lib/crypto.ts, which needs Node and cannot run here).
function canonical(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
}

/** Registry JSON in; per entry, the exact signed bytes and cleaned text out. Swift does the hashing and signatures. */
globalThis.prepareRegistry = (json) =>
  JSON.stringify(
    JSON.parse(json).entries.map((e) => {
      const { seq, ts, type, actor, keyId, body, prevHash, sig, hash } = e;
      const text = (k) => (typeof body[k] === "string" ? body[k] : undefined);
      const fields = {};
      for (const k of Object.keys(body)) if (typeof body[k] === "string") fields[k] = body[k];
      return { seq, ts, type, actor, keyId, prevHash, sig, hash, fields, bytes: canonical({ seq, ts, type, actor, keyId, body, prevHash }), normalized: type === "message.sign" ? normalize(text("text") ?? "") : undefined };
    }),
  );
globalThis.harmlessCopy = (signed, raw, code) => isHarmlessCopy(signed, raw, code);
globalThis.bareCode = (raw) => (isBareCheckCode(raw) ? extractCheckCode(raw) : null);
// For checking with no connection, against the signed list saved on the phone.
// The received text is cleaned as the server cleans it in verify(): app lines and prefixes ("Fwd:", "Sent from my iPhone") set aside first.
// Signed texts are still cleaned with normalize() alone (prepareRegistry), so their fingerprints do not change.
globalThis.normalizeText = (raw) => normalize(forwardedCore(raw));
globalThis.findCode = (raw) => extractCheckCode(raw);
/**
 * The closest cleaned text at or above the threshold, scored as NearDuplicateIndex.query in src/lib/similarity.ts
 * (exact scores for every text; the server's MinHash pre-filter only drops candidates, so this can find slightly more).
 * Returns its index in the list, or -1.
 */
globalThis.nearest = (query, listJSON, threshold) => {
  const sh = shingles(query);
  let best = -1, top = -1;
  JSON.parse(listJSON).forEach((t, i) => {
    const c = shingles(t);
    const score = Math.max(jaccard(sh, c), sh.size >= 40 ? containment(sh, c) * 0.95 : 0);
    if (score >= threshold && score > top) { best = i; top = score; }
  });
  return best;
};
/** Word changes between a signed text and a received one, as the server shows them. */
globalThis.diffWords = (signed, received) => JSON.stringify(wordDiff(signed, received));
