import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

// AI 服務金鑰的加解密（AES-256-GCM）。加密金鑰由 AI_SETTINGS_SECRET 衍生，
// 沒設定時退回 AUTH_SECRET；更換該密鑰後，已存的 AI 金鑰會無法解密，需在後台重新輸入。
const SALT = "itouoj-ai-settings-v1";
let cachedKey: { material: string; key: Buffer } | null = null;

function key() {
  const material = process.env.AI_SETTINGS_SECRET || process.env.AUTH_SECRET || "dev-secret-please-change";
  if (cachedKey?.material !== material) cachedKey = { material, key: scryptSync(material, SALT, 32) };
  return cachedKey.key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string | null {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
