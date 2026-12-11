import { getPrisma } from "@/lib/prisma";

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function magmaRateLimitConfig() {
  const configuredMinInterval = positiveInteger(
    process.env.MAGMA_MIN_REQUEST_INTERVAL_MS,
    3000,
  );
  const configuredAuthCooldown = positiveInteger(
    process.env.MAGMA_AUTH_COOLDOWN_MS,
    3600000,
  );
  return {
    minIntervalMs: Math.max(3000, configuredMinInterval),
    authCooldownMs: Math.max(3600000, configuredAuthCooldown),
  };
}

type MagmaUsageSnapshot = {
  minuteWindow: Date | null;
  minuteCount: number;
  dayWindow: Date | null;
  dayCount: number;
  lastRequestAt: Date | null;
};

function utcMinuteStart(date: Date) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      date.getUTCHours(),
      date.getUTCMinutes(),
    ),
  );
}

function utcDayStart(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function scheduleMagmaRequest(
  usage: MagmaUsageSnapshot,
  now: Date,
  minIntervalMs: number,
) {
  const scheduledAt = new Date(
    Math.max(
      now.getTime(),
      (usage.lastRequestAt?.getTime() ?? 0) + minIntervalMs,
    ),
  );
  const minuteWindow = utcMinuteStart(scheduledAt);
  const dayWindow = utcDayStart(scheduledAt);

  return {
    scheduledAt,
    waitMs: Math.max(0, scheduledAt.getTime() - now.getTime()),
    minuteWindow,
    minuteCount:
      usage.minuteWindow?.getTime() === minuteWindow.getTime()
        ? usage.minuteCount + 1
        : 1,
    dayWindow,
    dayCount:
      usage.dayWindow?.getTime() === dayWindow.getTime()
        ? usage.dayCount + 1
        : 1,
  };
}

export async function reserveMagmaRequest() {
  const config = magmaRateLimitConfig();
  const prisma = getPrisma();

  await prisma.magmaUsage.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });

  const waitMs = await prisma.$transaction(
    async (transaction) => {
      await transaction.$queryRaw`
        SELECT "id" FROM "MagmaUsage" WHERE "id" = 1 FOR UPDATE
      `;
      const usage = await transaction.magmaUsage.findUniqueOrThrow({
        where: { id: 1 },
      });
      const reservation = scheduleMagmaRequest(
        usage,
        new Date(),
        config.minIntervalMs,
      );

      await transaction.magmaUsage.update({
        where: { id: 1 },
        data: {
          minuteWindow: reservation.minuteWindow,
          minuteCount: reservation.minuteCount,
          dayWindow: reservation.dayWindow,
          dayCount: reservation.dayCount,
          lastRequestAt: reservation.scheduledAt,
        },
      });

      return reservation.waitMs;
    },
    { maxWait: 10_000, timeout: 25_000 },
  );

  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}
