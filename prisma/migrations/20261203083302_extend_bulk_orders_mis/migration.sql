-- AlterTable
ALTER TABLE "bulk_orders" ADD COLUMN     "created_by_name" VARCHAR(120),
ADD COLUMN     "created_by_user_id" TEXT,
ADD COLUMN     "mela_name" VARCHAR(150) NOT NULL DEFAULT 'State Sabala Mela 2026',
ADD COLUMN     "product_details" VARCHAR(255);

-- CreateIndex
CREATE INDEX "bulk_orders_shop_id_created_at_idx" ON "bulk_orders"("shop_id", "created_at");

-- AddForeignKey
ALTER TABLE "bulk_orders" ADD CONSTRAINT "bulk_orders_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
