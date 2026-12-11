import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/prisma";
import { fetchMagmaJson, getMagmaAccessToken } from "./client";
import { hashJson } from "./json";
import {
  volcanoActivityStatusFromRecord,
  volcanoCoordinateFromRecord,
  volcanoNameFromRecord,
} from "./volcano";

export const magmaSyncEndpoints = [
  ["highlights", "/api/v2/home/esdm"],
  ["volcanoList", "/api/v2/volcano/list"],
  ["volcanoStatus", "/api/v2/volcano/list/status"],
  ["volcanoStatusDate", "/api/v2/volcano/list/status-date"],
  ["volcanoVar", "/api/v2/volcano/var"],
  ["volcanoVen", "/api/v2/volcano/ven?page=1"],
  ["latestEruption", "/api/v2/volcano/ven/latest"],
  ["volcanoVona", "/api/v2/volcano/vona?page=1"],
  ["latestVona", "/api/v2/volcano/vona/latest"],
  ["volcanoVisual", "/api/v2/volcano/visual"],
  ["helicorder", "/api/v2/volcano/helicorder"],
  ["latestLandslide", "/api/v2/ground-movement/latest"],
  ["latestEarthquake", "/api/v2/earthquake-tsunami/latest"],
  ["technicalRecommendations", "/api/v2/geohazard-dashboard/rektek"],
  ["statistics", "/api/v2/geohazard-dashboard/statistics"],
  ["pressReleases", "/api/v2/press-release?page=1&limit=5"],
] as const;

function isJsonObject(
  payload: Prisma.InputJsonValue,
): payload is Prisma.InputJsonObject {
  return (
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
  );
}

function sourceUpdatedAt(payload: Prisma.InputJsonValue) {
  if (!isJsonObject(payload)) return null;

  const value = payload["updated_at"];
  if (typeof value !== "string") return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function volcanoRecords(payload: Prisma.InputJsonValue) {
  if (Array.isArray(payload)) return payload.filter(isJsonObject);
  if (isJsonObject(payload) && Array.isArray(payload["data"])) {
    return payload["data"].filter(isJsonObject);
  }
  return null;
}

function coordinateValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

async function materializeVolcanoList(
  transaction: Prisma.TransactionClient,
  payload: Prisma.InputJsonValue,
  endpoint: string,
  now: Date,
) {
  const records = volcanoRecords(payload);
  if (!records || records.length === 0) return;

  const volcanoes = records.map((record) => {
    const code = record["ga_code"];
    if (typeof code !== "string" || code.trim().length === 0) {
      throw new Error("Daftar gunung MAGMA berisi record tanpa ga_code.");
    }

    return {
      code: code.trim(),
      name: volcanoNameFromRecord(record) ?? code.trim(),
      latitude:
        volcanoCoordinateFromRecord(record, "ga_lat_gapi") ??
        coordinateValue(record["latitude"]),
      longitude:
        volcanoCoordinateFromRecord(record, "ga_lon_gapi") ??
        coordinateValue(record["longitude"]),
      activityStatus: volcanoActivityStatusFromRecord(record),
      sourcePayload: record,
      sourceEndpoint: endpoint,
      lastFetchedAt: now,
    };
  });

  for (const volcano of volcanoes) {
    await transaction.volcano.upsert({
      where: { code: volcano.code },
      create: volcano,
      update: volcano,
    });
  }

  await transaction.volcano.deleteMany({
    where: { code: { notIn: volcanoes.map(({ code }) => code) } },
  });
}

async function saveEndpoint(
  key: string,
  path: string,
  payload: Prisma.InputJsonValue,
) {
  const prisma = getPrisma();
  const resourceKey = "snapshot";
  const now = new Date();
  const hash = hashJson(payload);
  const updatedAt = sourceUpdatedAt(payload);
  let changed = false;

  await prisma.$transaction(async (transaction) => {
    const previous = await transaction.magmaResource.findUnique({
      where: { endpoint_resourceKey: { endpoint: path, resourceKey } },
    });
    changed = previous?.contentHash !== hash;

    await transaction.magmaResource.upsert({
      where: { endpoint_resourceKey: { endpoint: path, resourceKey } },
      create: {
        endpoint: path,
        resourceKey,
        payload,
        contentHash: hash,
        sourceUpdatedAt: updatedAt,
        lastFetchedAt: now,
      },
      update: {
        payload,
        contentHash: hash,
        sourceUpdatedAt: updatedAt,
        lastFetchedAt: now,
      },
    });

    if (changed) {
      await transaction.magmaResourceVersion.create({
        data: {
          endpoint: path,
          resourceKey,
          previousHash: previous?.contentHash ?? null,
          contentHash: hash,
          payload,
          observedAt: now,
        },
      });
    }

    if (key === "volcanoList") {
      await materializeVolcanoList(transaction, payload, path, now);
    }

    await transaction.magmaSyncState.upsert({
      where: { endpoint: path },
      create: {
        endpoint: path,
        status: "SUCCESS",
        lastAttemptAt: now,
        lastSuccessAt: now,
        lastPayloadHash: hash,
      },
      update: {
        status: "SUCCESS",
        lastAttemptAt: now,
        lastSuccessAt: now,
        lastError: null,
        lastPayloadHash: hash,
      },
    });
  });

  return { key, endpoint: path, status: "success", changed };
}

async function saveEndpointError(path: string, error: unknown) {
  const prisma = getPrisma();
  const now = new Date();
  const message =
    error instanceof Error ? error.message : "Sinkronisasi endpoint gagal.";

  await prisma.magmaSyncState.upsert({
    where: { endpoint: path },
    create: {
      endpoint: path,
      status: "FAILED",
      lastAttemptAt: now,
      lastError: message,
    },
    update: {
      status: "FAILED",
      lastAttemptAt: now,
      lastError: message,
    },
  });

  return { endpoint: path, status: "failed", error: message };
}

async function syncOne(
  key: string,
  path: string,
  token: string,
): Promise<Prisma.InputJsonObject> {
  try {
    const payload = await fetchMagmaJson(path, token);
    if (payload === null) {
      throw new Error(`Respons MAGMA untuk ${path} tidak boleh null.`);
    }
    const result = await saveEndpoint(key, path, payload);
    return result;
  } catch (error) {
    return saveEndpointError(path, error);
  }
}

export async function synchronizeMagma() {
  const prisma = getPrisma();
  const owner = randomUUID();
  const leaseExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const acquired = await prisma.$executeRaw`
    INSERT INTO "MagmaSyncLock" ("id", "owner", "expiresAt")
    VALUES (1, ${owner}, ${leaseExpiresAt})
    ON CONFLICT ("id") DO UPDATE
      SET "owner" = EXCLUDED."owner", "expiresAt" = EXCLUDED."expiresAt"
      WHERE "MagmaSyncLock"."expiresAt" <= CURRENT_TIMESTAMP
  `;

  if (acquired === 0) {
    return { status: "already-running" as const };
  }

  let runId: string | undefined;
  try {
    const run = await prisma.magmaSyncRun.create({
      data: { status: "RUNNING" },
    });
    runId = run.id;
    const token = await getMagmaAccessToken();
    const outcomes: Prisma.InputJsonObject[] = [];
    for (let index = 0; index < magmaSyncEndpoints.length; index += 4) {
      const batch = magmaSyncEndpoints.slice(index, index + 4);
      outcomes.push(
        ...(await Promise.all(
          batch.map(([key, path]) => syncOne(key, path, token)),
        )),
      );
    }

    const failures = outcomes.filter((outcome) => outcome.status === "failed");
    const status =
      failures.length === 0
        ? "SUCCESS"
        : failures.length === outcomes.length
          ? "FAILED"
          : "PARTIAL";

    await prisma.magmaSyncRun.update({
      where: { id: run.id },
      data: {
        status,
        completedAt: new Date(),
        results: outcomes,
        error: failures.length > 0 ? `${failures.length} endpoint gagal.` : null,
      },
    });

    return {
      id: run.id,
      status,
      succeeded: outcomes.length - failures.length,
      failed: failures.length,
      results: outcomes,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Sinkronisasi MAGMA gagal.";
    if (runId) {
      await prisma.magmaSyncRun.update({
        where: { id: runId },
        data: { status: "FAILED", completedAt: new Date(), error: message },
      });
    }
    throw error;
  } finally {
    await prisma.$executeRaw`
      UPDATE "MagmaSyncLock"
      SET "owner" = NULL, "expiresAt" = CURRENT_TIMESTAMP
      WHERE "id" = 1 AND "owner" = ${owner}
    `;
  }
}
