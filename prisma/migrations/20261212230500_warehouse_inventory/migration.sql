CREATE TYPE "WarehouseMovementType" AS ENUM ('INBOUND', 'OUTBOUND', 'RESERVED', 'RELEASED');
CREATE TYPE "ReportUrgency" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

ALTER TABLE "CitizenReport"
ADD COLUMN "urgency" "ReportUrgency" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN "locationDescription" VARCHAR(500);

CREATE TABLE "ReportAttachment" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "contentType" VARCHAR(32) NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportAttachment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WarehouseItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
    "reorderLevel" INTEGER NOT NULL DEFAULT 0,
    "location" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WarehouseItem_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "WarehouseItem"
ADD CONSTRAINT "WarehouseItem_stock_nonnegative_check"
CHECK ("quantity" >= 0 AND "reservedQuantity" >= 0 AND "reservedQuantity" <= "quantity");

ALTER TABLE "AidDistribution"
ADD COLUMN "warehouseItemId" TEXT;

CREATE TABLE "WarehouseStockMovement" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "type" "WarehouseMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WarehouseStockMovement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WarehouseItem_name_idx" ON "WarehouseItem"("name");
CREATE INDEX "WarehouseItem_quantity_reorderLevel_idx" ON "WarehouseItem"("quantity", "reorderLevel");
CREATE INDEX "ReportAttachment_reportId_createdAt_idx" ON "ReportAttachment"("reportId", "createdAt");
CREATE INDEX "ReportAttachment_uploadedById_createdAt_idx" ON "ReportAttachment"("uploadedById", "createdAt");
CREATE INDEX "AidDistribution_warehouseItemId_idx" ON "AidDistribution"("warehouseItemId");
CREATE INDEX "WarehouseStockMovement_itemId_createdAt_idx" ON "WarehouseStockMovement"("itemId", "createdAt");
CREATE INDEX "WarehouseStockMovement_createdById_createdAt_idx" ON "WarehouseStockMovement"("createdById", "createdAt");

ALTER TABLE "WarehouseItem"
ADD CONSTRAINT "WarehouseItem_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReportAttachment"
ADD CONSTRAINT "ReportAttachment_reportId_fkey"
FOREIGN KEY ("reportId") REFERENCES "CitizenReport"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportAttachment"
ADD CONSTRAINT "ReportAttachment_uploadedById_fkey"
FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AidDistribution"
ADD CONSTRAINT "AidDistribution_warehouseItemId_fkey"
FOREIGN KEY ("warehouseItemId") REFERENCES "WarehouseItem"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "WarehouseStockMovement"
ADD CONSTRAINT "WarehouseStockMovement_itemId_fkey"
FOREIGN KEY ("itemId") REFERENCES "WarehouseItem"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WarehouseStockMovement"
ADD CONSTRAINT "WarehouseStockMovement_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
