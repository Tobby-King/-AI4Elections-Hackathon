// The rules the phone runs by itself. Built into Shared/phone-rules.js by build-rules.sh.
// normalize.ts is imported, not copied, so phone and server use the same text rules.
import { extractCheckCode, isBareCheckCode, isHarmlessCopy, normalize } from "../../src/lib/normalize";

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
