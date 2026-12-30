import crypto from "crypto";

function getEncryptionKey(): Buffer {
  const secret =
    process.env.CREDENTIAL_ENCRYPTION_KEY ||
    process.env.DOCUMENT_SIGNING_SECRET ||
    process.env.SESSION_SECRET ||
    "hyperscript-hrms-dev-encryption-key";
  return crypto.createHash("sha256").update(secret).digest();
}

/**
 * AES-256-GCM authenticated encryption for storing admin-recoverable
 * employee login passwords separately from bcrypt passwordHash.
 * Format: v1:<iv_b64>:<tag_b64>:<cipher_b64>
 */
export function encryptSecret(plain: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload?: string | null): string | null {
  if (!payload || !payload.startsWith("v1:")) return null;
  try {
    const [, ivB64, tagB64, dataB64] = payload.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
