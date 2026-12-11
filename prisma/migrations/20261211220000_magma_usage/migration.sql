CREATE TABLE "MagmaUsage" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minuteWindow" TIMESTAMP(3),
    "minuteCount" INTEGER NOT NULL DEFAULT 0,
    "dayWindow" TIMESTAMP(3),
    "dayCount" INTEGER NOT NULL DEFAULT 0,
    "lastRequestAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagmaUsage_pkey" PRIMARY KEY ("id")
);
