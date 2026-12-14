-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('ACTIVE', 'PENDING_APPROVAL', 'INACTIVE');

-- CreateEnum
CREATE TYPE "BillMode" AS ENUM ('ONLINE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "BillSyncStatus" AS ENUM ('SYNCED', 'PENDING');

-- CreateEnum
CREATE TYPE "BulkOrderStatus" AS ENUM ('CONFIRMED', 'BOOKED', 'IN_PRODUCTION', 'DELIVERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "shops" (
    "id" TEXT NOT NULL,
    "shop_id" VARCHAR(30) NOT NULL,
    "stall_no" VARCHAR(20) NOT NULL,
    "shg_name" VARCHAR(150) NOT NULL,
    "mela_name" VARCHAR(150) NOT NULL,
    "is_online" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "shop_id" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "event_price" DECIMAL(10,2) NOT NULL,
    "status" "ProductStatus" NOT NULL DEFAULT 'ACTIVE',
    "badge" VARCHAR(60),
    "submitted_by" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bills" (
    "id" TEXT NOT NULL,
    "shop_id" VARCHAR(30) NOT NULL,
    "bill_no" VARCHAR(40) NOT NULL,
    "mela_name" VARCHAR(150) NOT NULL,
    "billed_by_user_id" TEXT,
    "billed_by_name" VARCHAR(120) NOT NULL,
    "billed_by_role" VARCHAR(60) NOT NULL,
    "customer_name" VARCHAR(120),
    "customer_phone" VARCHAR(30),
    "item_count" INTEGER NOT NULL,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "mode" "BillMode" NOT NULL DEFAULT 'ONLINE',
    "sync_status" "BillSyncStatus" NOT NULL DEFAULT 'SYNCED',
    "is_reprint_ready" BOOLEAN NOT NULL DEFAULT true,
    "billed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bulk_orders" (
    "id" TEXT NOT NULL,
    "shop_id" VARCHAR(30) NOT NULL,
    "order_code" VARCHAR(30) NOT NULL,
    "buyer_name" VARCHAR(150) NOT NULL,
    "product_summary" VARCHAR(255) NOT NULL,
    "status" "BulkOrderStatus" NOT NULL DEFAULT 'BOOKED',
    "estimated_value" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bulk_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_reviews" (
    "id" TEXT NOT NULL,
    "shop_id" VARCHAR(30) NOT NULL,
    "bill_no" VARCHAR(40),
    "rating" INTEGER NOT NULL,
    "feedback" TEXT,
    "customer_name" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shops_shop_id_key" ON "shops"("shop_id");

-- CreateIndex
CREATE INDEX "products_shop_id_status_idx" ON "products"("shop_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "bills_bill_no_key" ON "bills"("bill_no");

-- CreateIndex
CREATE INDEX "bills_shop_id_sync_status_idx" ON "bills"("shop_id", "sync_status");

-- CreateIndex
CREATE INDEX "bills_shop_id_billed_by_name_billed_by_role_idx" ON "bills"("shop_id", "billed_by_name", "billed_by_role");

-- CreateIndex
CREATE UNIQUE INDEX "bulk_orders_order_code_key" ON "bulk_orders"("order_code");

-- CreateIndex
CREATE INDEX "bulk_orders_shop_id_status_idx" ON "bulk_orders"("shop_id", "status");

-- CreateIndex
CREATE INDEX "customer_reviews_shop_id_idx" ON "customer_reviews"("shop_id");

-- Backfill shops from existing users before adding foreign key constraint
INSERT INTO "shops" ("id", "shop_id", "stall_no", "shg_name", "mela_name", "is_online", "created_at", "updated_at")
SELECT DISTINCT ON (u."shop_id")
    gen_random_uuid()::text,
    u."shop_id",
    u."stall_no",
    COALESCE(u."shg_name", 'Maa Tara SHG Terracotta & Handloom'),
    u."assigned_mela",
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "users" u
ON CONFLICT ("shop_id") DO NOTHING;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("shop_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bills" ADD CONSTRAINT "bills_billed_by_user_id_fkey" FOREIGN KEY ("billed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_orders" ADD CONSTRAINT "bulk_orders_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("shop_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("shop_id") ON DELETE CASCADE ON UPDATE CASCADE;
