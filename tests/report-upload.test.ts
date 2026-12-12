import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_REPORT_ATTACHMENT_BYTES,
  validateReportImage,
} from "../lib/report-upload";

test("report image validation accepts matching JPEG, PNG and WebP signatures", () => {
  assert.equal(
    validateReportImage(
      "image/jpeg",
      Uint8Array.from([0xff, 0xd8, 0xff, 0x00]),
    ),
    undefined,
  );
  assert.equal(
    validateReportImage(
      "image/png",
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
    undefined,
  );
  assert.equal(
    validateReportImage(
      "image/webp",
      Uint8Array.from([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42,
        0x50,
      ]),
    ),
    undefined,
  );
});

test("report image validation rejects spoofed mime types, empty files and oversized files", () => {
  assert.match(
    validateReportImage(
      "image/png",
      Uint8Array.from([0xff, 0xd8, 0xff]),
    ) ?? "",
    /JPEG, PNG, atau WebP/,
  );
  assert.match(validateReportImage("image/jpeg", new Uint8Array()) ?? "", /kosong/);
  assert.match(
    validateReportImage(
      "image/jpeg",
      new Uint8Array(MAX_REPORT_ATTACHMENT_BYTES + 1),
    ) ?? "",
    /4 MB/,
  );
  assert.match(
    validateReportImage("image/svg+xml", new Uint8Array([0x3c, 0x73, 0x76, 0x67])) ?? "",
    /JPEG, PNG, atau WebP/,
  );
});
