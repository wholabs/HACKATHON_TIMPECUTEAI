import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearedSessionCookie,
  hashPassword,
  matchesSecret,
  sessionCookie,
  verifyPassword,
} from "../lib/auth";
import { POST as register } from "../app/api/v1/auth/register/route";

test("public registration rejects agency accounts", async () => {
  const response = await register(
    new Request("https://kentong.test/api/v1/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "kentong.test",
        Origin: "https://kentong.test",
      },
      body: JSON.stringify({
        name: "Instansi Demo",
        email: "agency@example.test",
        password: "a-secure-demo-password",
        role: "AGENCY",
      }),
    }),
  );

  assert.equal(response.status, 422);
  const body = (await response.json()) as {
    issues?: Array<{ path: string[] }>;
  };
  assert.ok(body.issues?.some((issue) => issue.path.includes("role")));
});

test("passwords are hashed and only the correct password verifies", async () => {
  const hash = await hashPassword("correct horse battery staple");
  assert.notEqual(hash, "correct horse battery staple");
  assert.equal(await verifyPassword("correct horse battery staple", hash), true);
  assert.equal(await verifyPassword("incorrect password", hash), false);
});

test("missing accounts use the password verification path", async () => {
  assert.equal(await verifyPassword("incorrect password", null), false);
});

test("shared secrets compare only equal byte sequences", () => {
  assert.equal(matchesSecret("same-secret", "same-secret"), true);
  assert.equal(matchesSecret("other-secret", "same-secret"), false);
  assert.equal(matchesSecret("short", "longer-secret"), false);
});

test("session cookies are HttpOnly and can be expired", () => {
  const expiresAt = new Date("2026-12-12T00:00:00.000Z");
  const cookie = sessionCookie("opaque-session", expiresAt);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /Expires=/);
  assert.match(clearedSessionCookie(), /Max-Age=0/);
});
