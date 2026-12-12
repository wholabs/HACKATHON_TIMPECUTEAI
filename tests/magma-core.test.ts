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
import { buildVolcanoMonitoringCards } from "../lib/magma/monitoring";
import {
  normalizeVolcanoActivityStatus,
  volcanoActivityStatusFromRecord,
  volcanoCoordinateFromRecord,
  volcanoNameFromRecord,
} from "../lib/magma/volcano";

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

test("MAGMA volcano status codes map to their official activity levels", () => {
  assert.equal(normalizeVolcanoActivityStatus(1), "Level I (Normal)");
  assert.equal(normalizeVolcanoActivityStatus("2"), "Level II (Waspada)");
  assert.equal(normalizeVolcanoActivityStatus(3), "Level III (Siaga)");
  assert.equal(normalizeVolcanoActivityStatus(4), "Level IV (Awas)");
  assert.equal(normalizeVolcanoActivityStatus("Level I (Normal)"), "Level I (Normal)");
  assert.equal(normalizeVolcanoActivityStatus(5), null);
  assert.equal(normalizeVolcanoActivityStatus(null), null);
  assert.equal(
    volcanoActivityStatusFromRecord({ ga_status: 2 }),
    "Level II (Waspada)",
  );
  assert.equal(
    volcanoActivityStatusFromRecord({ status: "Level III (Siaga)" }),
    "Level III (Siaga)",
  );
  assert.equal(
    volcanoNameFromRecord({ ga_nama_gapi: " Agung " }),
    "Agung",
  );
  assert.equal(
    volcanoCoordinateFromRecord(
      { ga_lat_gapi: "-8.342" },
      "ga_lat_gapi",
    ),
    -8.342,
  );
});

test("MAGMA monitoring cards include API volcanoes ordered by activity level", () => {
  const currentPayload = [
    {
      gunung_api: {
        code: "AGU",
        nama: "Agung",
        status: 4,
        deskripsi:
          "Terletak di Kab/Kota Karangasem, Bali dengan posisi geografis.",
        elevation: 3142,
      },
      laporan_terakhir: {
        tanggal: "2026-12-11",
        visual: { deskripsi: "Asap kawah teramati." },
      },
    },
    {
      gunung_api: {
        code: "SMR",
        nama: "Semeru",
        status: 3,
        deskripsi:
          "Terletak di Kab/Kota Malang, Lumajang, Jawa Timur dengan posisi geografis.",
        elevation: 3676,
      },
      laporan_terakhir: {
        tanggal: "2026-12-11",
        visual: { deskripsi: "Asap kawah tidak teramati." },
        gempa: { deskripsi: ["29 kali gempa erupsi."] },
      },
    },
    {
      gunung_api: {
        code: "LWK",
        nama: "Lewotobi Laki-laki",
        status: 2,
        deskripsi:
          "Terletak di Kab/Kota Larantuka, Nusa Tenggara Timur dengan posisi geografis.",
        elevation: 1584,
      },
      laporan_terakhir: {
        tanggal: "2026-12-10",
        visual: { deskripsi: "Asap kawah putih teramati." },
        gempa: { deskripsi: ["12 kali gempa tektonik jauh."] },
      },
    },
    {
      gunung_api: {
        code: "MER",
        nama: "Merapi",
        status: 3,
        deskripsi:
          "Terletak di Kab/Kota Boyolali, Daerah Istimewa Yogyakarta dan Jawa Tengah dengan posisi geografis.",
        elevation: 2968,
      },
      laporan_terakhir: {
        tanggal: "2026-12-11",
        visual: { deskripsi: "Asap kawah nihil." },
        gempa: { deskripsi: ["18 kali gempa guguran."] },
      },
    },
  ];
  const previousPayload = [
    {
      gunung_api: { code: "MER", nama: "Merapi", status: 2 },
    },
  ];
  const cards = buildVolcanoMonitoringCards(
    currentPayload,
    {
      latest: [
        {
          daftar_gunungapi: [
            { name: "Merapi", date: "2026-12-11" },
            { name: "Semeru", date: "2026-12-11" },
            { name: "Lewotobi Laki-laki", date: "2026-12-10" },
          ],
        },
      ],
    },
    {
      data: {
        code_ga: "SMR",
        deskripsi: { visual: "Kolom abu teramati 600 m." },
        local_date: "2026-12-11",
        local_time: "19:30",
        time_zone: "WIB",
      },
    },
    previousPayload,
  );

  assert.deepEqual(
    cards.map(({ name }) => name),
    ["Agung", "Merapi", "Semeru", "Lewotobi Laki-laki"],
  );
  assert.equal(cards[0].code, "AGU");
  assert.equal(cards[0].activityStatus, "Level IV (Awas)");
  assert.equal(cards[1].location, "Boyolali, DI Yogyakarta & Jawa Tengah");
  assert.equal(cards[1].activityStatus, "Level III (Siaga)");
  assert.equal(cards[1].statusHistory, "Waspada → Siaga");
  assert.equal(cards[2].observation, "Kolom abu teramati 600 m.");
  assert.equal(cards[2].reportTime, "19:30");
  assert.equal(cards[3].activityStatus, "Level II (Waspada)");
  assert.equal(cards[3].reportDate, "2026-12-10");
});
