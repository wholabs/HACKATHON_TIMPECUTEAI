export const MAX_REPORT_ATTACHMENT_COUNT = 3;
export const MAX_REPORT_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const MAX_REPORT_UPLOAD_BYTES = 13 * 1024 * 1024;

const imageSignatures: Record<string, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) =>
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff,
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a,
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50,
};

export function validateReportImage(
  contentType: string,
  bytes: Uint8Array,
): string | undefined {
  if (bytes.length === 0) return "Berkas gambar kosong.";
  if (bytes.length > MAX_REPORT_ATTACHMENT_BYTES) {
    return "Ukuran setiap foto maksimal 4 MB.";
  }
  const matchesSignature = imageSignatures[contentType]?.(bytes);
  if (!matchesSignature) {
    return "Foto harus berupa JPEG, PNG, atau WebP yang valid.";
  }
  return undefined;
}
