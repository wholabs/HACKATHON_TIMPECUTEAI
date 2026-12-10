-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "MagmaSyncStatus" AS ENUM ('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED');

-- CreateTable
CREATE TABLE "MagmaAuthToken" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "ciphertext" TEXT,
    "nonce" TEXT,
    "authTag" TEXT,
    "expiresAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagmaAuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagmaResource" (
    "endpoint" TEXT NOT NULL,
    "resourceKey" TEXT NOT NULL DEFAULT 'snapshot',
    "payload" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "sourceUpdatedAt" TIMESTAMP(3),
    "lastFetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagmaResource_pkey" PRIMARY KEY ("endpoint","resourceKey")
);

-- CreateTable
CREATE TABLE "MagmaResourceVersion" (
    "id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "resourceKey" TEXT NOT NULL DEFAULT 'snapshot',
    "previousHash" TEXT,
    "contentHash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MagmaResourceVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagmaSyncState" (
    "endpoint" TEXT NOT NULL,
    "status" "MagmaSyncStatus" NOT NULL DEFAULT 'FAILED',
    "lastAttemptAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastPayloadHash" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MagmaSyncState_pkey" PRIMARY KEY ("endpoint")
);

-- CreateTable
CREATE TABLE "MagmaSyncRun" (
    "id" TEXT NOT NULL,
    "status" "MagmaSyncStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "results" JSONB,
    "error" TEXT,

    CONSTRAINT "MagmaSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MagmaSyncLock" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "owner" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MagmaSyncLock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MagmaResource_lastFetchedAt_idx" ON "MagmaResource"("lastFetchedAt");

-- CreateIndex
CREATE INDEX "MagmaResourceVersion_endpoint_resourceKey_observedAt_idx" ON "MagmaResourceVersion"("endpoint", "resourceKey", "observedAt");

-- CreateIndex
CREATE INDEX "MagmaSyncRun_startedAt_idx" ON "MagmaSyncRun"("startedAt");
