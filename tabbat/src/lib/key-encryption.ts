/**
 * Encrypts the private key file (data/keys.json) at rest.
 *
 * AES-256-GCM: a standard cipher that also detects any change to the file.
 * The 32-byte key comes from TABBAT_KEY_ENCRYPTION_KEY (base64). Make one with:
 *   openssl rand -base64 32
 * Keep it outside the data folder (for example in the server's secret store),
 * so a copy of the data folder alone does not give away the signing keys.
 *
 * Rules:
 * - Key set: the file is written encrypted. A plain-text file is encrypted
 *   the first time it is loaded (migration).
 * - Key not set, production: Tabbat refuses to start.
 * - Key not set, local: the file stays plain text, with a warning.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const KEY_ENV = "TABBAT_KEY_ENCRYPTION_KEY";
const ALG = "aes-256-gcm";
/** Bound into the tag, so an encrypted file from another purpose is refused. */
const AAD = Buffer.from("tabbat keys.json v1");

export interface SealedFile {
  enc: typeof ALG;
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

export class KeyEncryptionError extends Error {}

/** The key from the environment, or null when unset. A badly formed key is an error, never ignored. */
export function encryptionKey(): Buffer | null {
  const raw = (process.env[KEY_ENV] ?? "").trim();
  if (!raw) return null;
  const key = Buffer.from(raw, /[-_]/.test(raw) ? "base64url" : "base64");
  if (key.length !== 32) throw new KeyEncryptionError(`${KEY_ENV} must be 32 bytes in base64 (make one with: openssl rand -base64 32).`);
  return key;
}

/** Throws in production when there is no key. */
export function requireKeyInProduction(): void {
  if (process.env.NODE_ENV === "production" && !encryptionKey())
    throw new KeyEncryptionError(`Tabbat will not start in production without ${KEY_ENV}: the private keys must be encrypted at rest. Make one with: openssl rand -base64 32`);
}

export function isSealed(v: unknown): v is SealedFile {
  return Boolean(v && typeof v === "object" && (v as SealedFile).enc === ALG);
}

export function seal(plain: string, key: Buffer): SealedFile {
  const iv = randomBytes(12);
  const c = createCipheriv(ALG, key, iv);
  c.setAAD(AAD);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { enc: ALG, v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}

export function unseal(file: SealedFile, key: Buffer): string {
  try {
    const d = createDecipheriv(ALG, key, Buffer.from(file.iv, "base64"));
    d.setAAD(AAD);
    d.setAuthTag(Buffer.from(file.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(file.data, "base64")), d.final()]).toString("utf8");
  } catch {
    throw new KeyEncryptionError(`keys.json cannot be opened: ${KEY_ENV} is wrong, or the file was changed.`);
  }
}
