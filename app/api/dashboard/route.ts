import { connection } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { magmaSyncEndpoints } from "@/lib/magma/sync";

const dashboardKeys = new Set([
  "highlights",
  "volcanoList",
  "volcanoStatus",
  "latestEruption",
  "latestVona",
  "latestLandslide",
  "latestEarthquake",
  "statistics",
  "pressReleases",
]);

export async function GET() {
  await connection();

  try {
    const prisma = getPrisma();
    const [resources, states, latestRun, lastSuccessfulRun] = await Promise.all([
      prisma.magmaResource.findMany({
        where: {
          endpoint: {
            in: magmaSyncEndpoints.map(([, path]) => path),
          },
        },
      }),
      prisma.magmaSyncState.findMany({
        where: {
          endpoint: {
            in: magmaSyncEndpoints.map(([, path]) => path),
          },
        },
      }),
      prisma.magmaSyncRun.findFirst({ orderBy: { startedAt: "desc" } }),
      prisma.magmaSyncRun.findFirst({
        where: { status: "SUCCESS", completedAt: { not: null } },
        orderBy: { completedAt: "desc" },
      }),
    ]);


  
    const endpointKeys = new Map<string, string>(
      magmaSyncEndpoints.map(([key, path]): [string, string] => [path, key]),
    );
    const data: Record<string, unknown> = {};
    for (const resource of resources) {
      const key = endpointKeys.get(resource.endpoint);
      if (key && dashboardKeys.has(key)) {
        data[key] = resource.payload;
      }
    }

    const errors: Record<string, string> = {};
    for (const state of states) {
      const key = endpointKeys.get(state.endpoint);
      if (key && dashboardKeys.has(key) && state.lastError) {
        errors[key] = state.lastError;
      }
    }

    const lastSyncedAt = lastSuccessfulRun?.completedAt?.toISOString() ?? null;
    const stale =
      !lastSuccessfulRun?.completedAt ||
      Date.now() - lastSuccessfulRun.completedAt.getTime() > 60 * 60 * 1000;

    return Response.json({
      data,
      errors,
      lastSyncedAt,
      syncStatus: latestRun?.status ?? "NOT_SYNCED",
      latestRunError: latestRun?.error ?? null,
      stale,
    });
  } catch (error) {
    console.error(
      "Dashboard cache query failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return Response.json(
      {
        message:
          "Penyimpanan dashboard belum tersedia. Konfigurasikan DATABASE_URL dan jalankan migrasi.",
      },
      { status: 503 },
    );
  }
}
