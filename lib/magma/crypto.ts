import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

export function decodeTokenEncryptionKey(encoded: string) {
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new Error(
      "MAGMA_TOKEN_ENCRYPTION_KEY harus berupa base64 dari 32 byte acak.",
    );
  }
  return key;
}

export function encryptToken(token: string, key: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);

  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptToken(
  ciphertext: string,
  nonce: string,
  authTag: string,
  key: Buffer,
) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(nonce, "base64"),
  );
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function getTokenExpiry(expiredAt: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2}) \d{2}:\d{2}:\d{2}$/.exec(expiredAt);
  if (!match) {
    throw new Error("Respons login MAGMA memiliki expired_at yang tidak valid.");
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Respons login MAGMA memiliki expired_at yang tidak valid.");
  }

  return new Date(date.getTime() + 24 * 60 * 60 * 1000);
}
