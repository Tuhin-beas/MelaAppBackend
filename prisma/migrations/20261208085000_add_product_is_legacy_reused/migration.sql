-- AlterTable
ALTER TABLE "products" ADD COLUMN     "is_legacy_reused" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: preserve Legacy Reused only for Excel-imported legacy products, clear badge from regular seeded products
UPDATE "products"
SET "is_legacy_reused" = true,
    "badge" = 'Legacy Reused'
WHERE "product_code" IS NULL
  AND "status" = 'ACTIVE'
  AND "name" NOT LIKE 'Handicraft Item #%';

UPDATE "products"
SET "badge" = NULL
WHERE "is_legacy_reused" = false
  AND "status" = 'ACTIVE'
  AND "badge" = 'Legacy Reused';

-- CreateIndex
CREATE INDEX "products_shop_id_is_legacy_reused_idx" ON "products"("shop_id", "is_legacy_reused");

-- CreateIndex
CREATE UNIQUE INDEX "products_shop_id_name_key" ON "products"("shop_id", "name");
