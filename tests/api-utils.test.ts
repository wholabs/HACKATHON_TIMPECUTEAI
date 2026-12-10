import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { isSameOriginRequest, parseJson } from "../lib/api-utils";
import { getFirebaseWebConfig } from "../lib/notifications";

const schema = z.object({ name: z.string().min(2) }).strict();

test("JSON parsing returns validated input and structured validation errors", async () => {
  const valid = await parseJson(
    new Request("https://kentong.test/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Warga" }),
    }),
    schema,
  );
  assert.deepEqual(valid, { data: { name: "Warga" } });

  const invalid = await parseJson(
    new Request("https://kentong.test/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "A", unexpected: true }),
    }),
    schema,
  );
  assert.ok("response" in invalid);
  if ("response" in invalid) assert.equal(invalid.response.status, 422);
});

test("JSON parsing rejects invalid and oversized request bodies", async () => {
  const invalid = await parseJson(
    new Request("https://kentong.test/api", {
      method: "POST",
      body: "{invalid-json",
    }),
    schema,
  );
  assert.ok("response" in invalid);
  if ("response" in invalid) assert.equal(invalid.response.status, 400);

  const oversized = await parseJson(
    new Request("https://kentong.test/api", {
      method: "POST",
      headers: { "content-length": "1000001" },
      body: "{}",
    }),
    schema,
  );
  assert.ok("response" in oversized);
  if ("response" in oversized) assert.equal(oversized.response.status, 413);
});

test("mutating browser requests must match the request host", () => {
  assert.equal(
    isSameOriginRequest(
      new Request("https://kentong.test/api", {
        method: "POST",
        headers: { origin: "https://kentong.test", host: "kentong.test" },
      }),
    ),
    true,
  );
  assert.equal(
    isSameOriginRequest(
      new Request("https://kentong.test/api", {
        method: "POST",
        headers: { origin: "https://attacker.test", host: "kentong.test" },
      }),
    ),
    false,
  );
});

test("Firebase Web configuration is returned only when complete", () => {
  const keys = [
    "FCM_WEB_API_KEY",
    "FCM_WEB_AUTH_DOMAIN",
    "FCM_PROJECT_ID",
    "FCM_MESSAGING_SENDER_ID",
    "FCM_WEB_APP_ID",
    "FCM_WEB_VAPID_KEY",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );

  try {
    for (const key of keys) delete process.env[key];
    assert.equal(getFirebaseWebConfig(), null);

    process.env.FCM_WEB_API_KEY = "public-api-key";
    process.env.FCM_WEB_AUTH_DOMAIN = "kentong.firebaseapp.com";
    process.env.FCM_PROJECT_ID = "kentong-test";
    process.env.FCM_MESSAGING_SENDER_ID = "123456789";
    process.env.FCM_WEB_APP_ID = "1:123:web:abc";
    process.env.FCM_WEB_VAPID_KEY = "public-vapid-key";

    assert.deepEqual(getFirebaseWebConfig(), {
      config: {
        apiKey: "public-api-key",
        authDomain: "kentong.firebaseapp.com",
        projectId: "kentong-test",
        messagingSenderId: "123456789",
        appId: "1:123:web:abc",
      },
      vapidKey: "public-vapid-key",
    });
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
