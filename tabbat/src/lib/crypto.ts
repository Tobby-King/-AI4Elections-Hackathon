import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign as edSign,
  timingSafeEqual,
  verify as edVerify,
} from "node:crypto";

/** Deterministic JSON: object keys sorted at every level. Shared with the browser verifier. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export interface KeyPair {
  keyId: string;
  /** Raw 32-byte Ed25519 public key, base64url. */
  publicKey: string;
  /** PKCS#8 PEM. Never leaves the server. */
  privateKeyPem: string;
  createdAt: string;
}

export function generateEd25519(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const jwk = publicKey.export({ format: "jwk" }) as { x: string };
  const pem = privateKey.export({ format: "pem", type: "pkcs8" }).toString();
  return {
    keyId: `k_${sha256Hex(Buffer.from(jwk.x, "base64url")).slice(0, 12)}`,
    publicKey: jwk.x,
    privateKeyPem: pem,
    createdAt: new Date().toISOString(),
  };
}

export function signText(privateKeyPem: string, data: string): string {
  return edSign(null, Buffer.from(data, "utf8"), createPrivateKey(privateKeyPem)).toString("base64url");
}

export function verifyText(publicKeyB64url: string, data: string, signatureB64url: string): boolean {
  try {
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: publicKeyB64url }, format: "jwk" });
    return edVerify(null, Buffer.from(data, "utf8"), key, Buffer.from(signatureB64url, "base64url"));
  } catch {
    return false;
  }
}

export function hmac(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function randomId(prefix: string, bytes = 8): string {
  return `${prefix}_${randomBytes(bytes).toString("hex")}`;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Short human code (e.g. TB-7K3Q, TQ-4M9X) from a hex digest, with a salt for collisions. */
export function shortCode(prefix: string, hexDigest: string, salt = 0): string {
  const h = sha256Hex(`${hexDigest}:${salt}`);
  let n = parseInt(h.slice(0, 10), 16);
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += CROCKFORD[n % 32];
    n = Math.floor(n / 32);
  }
  return `${prefix}-${code}`;
}
