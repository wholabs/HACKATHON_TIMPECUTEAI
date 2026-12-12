import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { isSameOriginRequest, parseJson } from "../lib/api-utils";
import { getFirebaseWebConfig } from "../lib/notifications";
import {
  magmaRateLimitConfig,
  scheduleMagmaRequest,
} from "../lib/magma/rate-limit";
import { magmaApiBaseUrlSchema } from "../lib/magma/client";
import { profileLocationSchema } from "../lib/profile-location";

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

test("profile location accepts district updates without requesting coordinates", () => {
  assert.deepEqual(
    profileLocationSchema.parse({ districtCode: " SLEMAN " }),
    { districtCode: "SLEMAN" },
  );
});

test("profile location requires explicit consent for complete coordinates", () => {
  assert.equal(
    profileLocationSchema.safeParse({
      latitude: -7.7,
      longitude: 110.3,
    }).success,
    false,
  );
  assert.equal(
    profileLocationSchema.safeParse({
      consent: true,
      latitude: -7.7,
    }).success,
    false,
  );
  assert.equal(
    profileLocationSchema.safeParse({
      consent: true,
      latitude: -7.7,
      longitude: 110.3,
    }).success,
    true,
  );
});

test("MAGMA base URL only accepts the official HTTPS API origin", () => {
  assert.equal(
    magmaApiBaseUrlSchema.safeParse("https://vsi.esdm.go.id/data").success,
    true,
  );
  assert.equal(
    magmaApiBaseUrlSchema.safeParse("http://vsi.esdm.go.id/data").success,
    false,
  );
  assert.equal(
    magmaApiBaseUrlSchema.safeParse("https://attacker.example/data").success,
    false,
  );
  assert.equal(
    magmaApiBaseUrlSchema.safeParse("https://vsi.esdm.go.id/other").success,
    false,
  );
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

test("MAGMA rate limits read from environment and preserve the 3-second minimum", () => {
  const keys = [
    "MAGMA_REQUESTS_PER_MINUTE",
    "MAGMA_REQUESTS_PER_DAY",
    "MAGMA_MIN_REQUEST_INTERVAL_MS",
    "MAGMA_AUTH_COOLDOWN_MS",
  ] as const;
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );

  try {
    process.env.MAGMA_REQUESTS_PER_MINUTE = "12";
    process.env.MAGMA_REQUESTS_PER_DAY = "240";
    process.env.MAGMA_MIN_REQUEST_INTERVAL_MS = "150";
    process.env.MAGMA_AUTH_COOLDOWN_MS = "1800000";

    assert.deepEqual(magmaRateLimitConfig(), {
      minIntervalMs: 3000,
      authCooldownMs: 3600000,
    });

    process.env.MAGMA_MIN_REQUEST_INTERVAL_MS = "2000";
    assert.equal(magmaRateLimitConfig().minIntervalMs, 3000);
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("MAGMA request reservations schedule once and track the scheduled UTC window", () => {
  const reservation = scheduleMagmaRequest(
    {
      minuteWindow: new Date("2026-12-11T12:00:00.000Z"),
      minuteCount: 9,
      dayWindow: new Date("2026-12-11T00:00:00.000Z"),
      dayCount: 100,
      lastRequestAt: new Date("2026-12-11T12:00:59.000Z"),
    },
    new Date("2026-12-11T12:01:00.000Z"),
    3000,
  );

  assert.equal(reservation.scheduledAt.toISOString(), "2026-12-11T12:01:02.000Z");
  assert.equal(reservation.waitMs, 2000);
  assert.equal(reservation.minuteCount, 1);
  assert.equal(reservation.dayCount, 101);
});
