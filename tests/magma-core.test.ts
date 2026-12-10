import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  decodeTokenEncryptionKey,
  decryptToken,
  encryptToken,
  getTokenExpiry,
} from "../lib/magma/crypto";
import { hashJson } from "../lib/magma/json";

test("encrypted MAGMA token decrypts and rejects tampering", () => {
  const key = randomBytes(32);
  const token = "test-access-token";
  const encrypted = encryptToken(token, key);

  assert.notEqual(encrypted.ciphertext, token);
  assert.equal(
    decryptToken(
      encrypted.ciphertext,
      encrypted.nonce,
      encrypted.authTag,
      key,
    ),
    token,
  );
  assert.throws(() =>
    decryptToken(
      encrypted.ciphertext,
      encrypted.nonce,
      Buffer.alloc(16).toString("base64"),
      key,
    ),
  );
});

test("token encryption key must decode to exactly 32 bytes", () => {
  assert.equal(
    decodeTokenEncryptionKey(randomBytes(32).toString("base64")).length,
    32,
  );
  assert.throws(() => decodeTokenEncryptionKey("invalid"));
});

test("MAGMA token expires at 00:00 UTC after expired_at day", () => {
  assert.equal(
    getTokenExpiry("2026-12-10 00:00:00").toISOString(),
    "2026-12-11T00:00:00.000Z",
  );
  assert.throws(() => getTokenExpiry("not-a-date"));
  assert.throws(() => getTokenExpiry("2026-02-30 00:00:00"));
});

test("JSON content hash ignores object key order but detects changes", () => {
  assert.equal(
    hashJson({ activity: "normal", volcano: { code: "ABC", level: 1 } }),
    hashJson({ volcano: { level: 1, code: "ABC" }, activity: "normal" }),
  );
  assert.notEqual(
    hashJson({ volcano: "ABC", level: 1 }),
    hashJson({ volcano: "ABC", level: 2 }),
  );
});
