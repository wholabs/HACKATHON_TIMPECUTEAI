const activityStatuses: Record<number, string> = {
  1: "Level I (Normal)",
  2: "Level II (Waspada)",
  3: "Level III (Siaga)",
  4: "Level IV (Awas)",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value as Record<string, unknown>;
}

export function normalizeVolcanoActivityStatus(value: unknown): string | null {
  if (typeof value === "number" && Number.isInteger(value)) {
    return activityStatuses[value] ?? null;
  }

  if (typeof value !== "string" || !value.trim()) return null;

  const status = value.trim();
  if (/^[1-4]$/.test(status)) {
    return activityStatuses[Number(status)];
  }

  return status;
}

export function volcanoActivityStatusFromRecord(value: unknown): string | null {
  const record = asRecord(value);
  if (!record) return null;
  return normalizeVolcanoActivityStatus(record["ga_status"] ?? record["status"]);
}

export function volcanoNameFromRecord(value: unknown): string | null {
  const record = asRecord(value);
  const name = record?.["ga_nama_gapi"] ?? record?.["nama_gunung_api"];
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export function volcanoCoordinateFromRecord(
  value: unknown,
  field: "ga_lat_gapi" | "ga_lon_gapi",
): number | null {
  const record = asRecord(value);
  const fallbackField = field === "ga_lat_gapi" ? "latitude" : "longitude";
  const coordinate = record?.[field] ?? record?.[fallbackField];

  if (typeof coordinate === "number" && Number.isFinite(coordinate)) {
    return coordinate;
  }
  if (typeof coordinate === "string" && coordinate.trim()) {
    const parsed = Number(coordinate);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
