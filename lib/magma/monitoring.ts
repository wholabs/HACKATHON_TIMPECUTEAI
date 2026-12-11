import { normalizeVolcanoActivityStatus } from "./volcano";

export type VolcanoMonitoringCard = {
  code: string;
  name: string;
  location: string | null;
  elevation: number | null;
  level: number | null;
  activityStatus: string | null;
  observation: string | null;
  seismicSummary: string | null;
  reportDate: string | null;
  reportTime: string | null;
  reportTimeZone: string | null;
  statusHistory: string | null;
};

const featuredVolcanoNames = ["Merapi", "Semeru", "Lewotobi Laki-laki"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function records(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter(isRecord);
  if (isRecord(value) && Array.isArray(value["data"])) {
    return value["data"].filter(isRecord);
  }
  return [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function volcanoInfo(record: Record<string, unknown>) {
  return isRecord(record["gunung_api"]) ? record["gunung_api"] : null;
}

function shortStatus(status: string | null) {
  return status?.match(/\(([^)]+)\)/)?.[1] ?? status;
}

function compactLocation(name: string, value: string) {
  const areas = value.split(",").map((area) => area.trim()).filter(Boolean);
  if (name === "Merapi" && areas.length > 1) {
    return areas
      .slice(1)
      .join(" & ")
      .replace("Daerah Istimewa Yogyakarta", "DI Yogyakarta")
      .replace(" dan ", " & ");
  }
  if (name === "Semeru" && areas.length > 2) {
    const province = areas[areas.length - 1];
    const districts = areas.slice(0, -1);
    return `${districts.slice(0, 2).join(" & ")} +${districts.length - 2}, ${province}`;
  }
  return value
    .replace("Daerah Istimewa Yogyakarta", "DI Yogyakarta")
    .replace("Nusa Tenggara Timur", "NTT")
    .replace(" dan ", " & ");
}

function summarizeSeismicEvent(value: string) {
  const summary = value.match(
    /^\s*(\d+\s+kali\s+gempa\s+[^,.]+?)(?:\s+dengan|\s+S-P|\s+dan lama|\s*,|$)/i,
  )?.[1];
  return summary?.trim() ?? value;
}

function summarizeEruption(value: string) {
  const height = value.match(
    /tinggi kolom abu teramati\s*[±~]?\s*([\d.,]+)\s*m/i,
  )?.[1];
  if (!height) return value;

  const intensity = value.match(/intensitas\s+([^.\n]+)\./i)?.[1]?.trim();
  return [
    `Kolom abu teramati ± ${height} m di atas puncak.`,
    intensity ? `Intensitas ${intensity}.` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" ");
}

function summarizeVisual(name: string, value: string | null) {
  if (name !== "Lewotobi Laki-laki" || !value) return value;

  const observation = value.match(
    /Teramati asap kawah utama berwarna\s+(.+?)\s+dengan intensitas\s+(.+?)\s+tinggi sekitar\s+([\d.-]+)\s+meter/i,
  );
  if (!observation) return value;

  return `Asap kawah ${observation[1]} dengan intensitas ${observation[2]}, tinggi sekitar ${observation[3]} m.`;
}

function reportDates(payload: unknown) {
  const dates = new Map<string, string>();
  const root = isRecord(payload) ? payload : null;
  const latest = root?.["latest"];
  if (!Array.isArray(latest)) return dates;

  for (const group of latest.filter(isRecord)) {
    const entries = group["daftar_gunungapi"];
    if (!Array.isArray(entries)) continue;

    for (const entry of entries) {
      if (!isRecord(entry)) continue;
      const name = text(entry["name"]);
      const date = text(entry["date"]);
      if (name && date) dates.set(name, date);
    }
  }

  return dates;
}

function historyByCode(payload: unknown) {
  return new Map(
    records(payload)
      .map((record) => {
        const info = volcanoInfo(record);
        const code = text(info?.["code"]);
        return code ? [code, info?.["status"]] as const : null;
      })
      .filter((entry): entry is readonly [string, unknown] => entry !== null),
  );
}

export function buildVolcanoMonitoringCards(
  currentPayload: unknown,
  statusDatePayload: unknown,
  latestEruptionPayload: unknown,
  previousPayload: unknown,
): VolcanoMonitoringCard[] {
  const currentRecords = records(currentPayload);
  const previousStatuses = historyByCode(previousPayload);
  const dates = reportDates(statusDatePayload);
  const eruptionRoot = isRecord(latestEruptionPayload)
    ? latestEruptionPayload
    : null;
  const eruption = isRecord(eruptionRoot?.["data"])
    ? eruptionRoot["data"]
    : eruptionRoot;
  const eruptionDescription = isRecord(eruption?.["deskripsi"])
    ? text(eruption["deskripsi"]["visual"])
    : null;

  return featuredVolcanoNames.flatMap((name) => {
    const report = currentRecords.find((item) => volcanoInfo(item)?.["nama"] === name);
    if (!report) return [];

    const info = volcanoInfo(report);
    if (!info) return [];

    const code = text(info["code"]);
    if (!code) return [];

    const level = numberValue(info["status"]);
    const activityStatus = normalizeVolcanoActivityStatus(info["status"]);
    const description = text(info["deskripsi"]);
    const locationMatch = description?.match(
      /Terletak di Kab\/Kota\s+(.+?)(?:\s+dengan posisi geografis|$)/i,
    );
    const location = locationMatch?.[1]
      ? compactLocation(name, locationMatch[1])
      : null;
    const latestReport = isRecord(report["laporan_terakhir"])
      ? report["laporan_terakhir"]
      : null;
    const rawVisualReport = isRecord(latestReport?.["visual"])
      ? text(latestReport["visual"]["deskripsi"])
      : null;
    const seismicReport = isRecord(latestReport?.["gempa"])
      ? latestReport["gempa"]["deskripsi"]
      : null;
    const seismicSummary = Array.isArray(seismicReport)
      ? seismicReport
          .map(text)
          .filter((value): value is string => value !== null)
          .slice(0, 2)
          .map(summarizeSeismicEvent)
          .join(" dan ")
      : null;
    const eruptionCode = text(eruption?.["code_ga"]);
    const isLatestEruptionForVolcano = eruptionCode === code;
    const observation = isLatestEruptionForVolcano
      ? eruptionDescription
        ? summarizeEruption(eruptionDescription)
        : summarizeVisual(name, rawVisualReport)
      : summarizeVisual(name, rawVisualReport);
    const reportDate =
      dates.get(name) ??
      (latestReport ? text(latestReport["tanggal"]) : null);
    const eruptionDate = isLatestEruptionForVolcano
      ? text(eruption?.["local_date"])
      : null;
    const reportTime =
      eruptionDate && eruptionDate === reportDate
        ? text(eruption?.["local_time"])
        : null;
    const reportTimeZone =
      reportTime && isLatestEruptionForVolcano
        ? text(eruption?.["time_zone"])
        : null;
    const previousLevel = previousStatuses.get(code);
    const previousStatus = normalizeVolcanoActivityStatus(previousLevel);
    const statusHistory =
      previousStatus && activityStatus
        ? previousStatus === activityStatus
          ? `Stabil di ${shortStatus(activityStatus)}`
          : `${shortStatus(previousStatus)} → ${shortStatus(activityStatus)}`
        : null;

    return [{
      code,
      name,
      location,
      elevation: numberValue(info["elevation"]),
      level: level !== null && level >= 1 && level <= 4 ? level : null,
      activityStatus,
      observation,
      seismicSummary:
        isLatestEruptionForVolcano || !seismicSummary
          ? null
          : seismicSummary,
      reportDate,
      reportTime,
      reportTimeZone,
      statusHistory,
    }];
  });
}
