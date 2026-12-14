-- AlterTable
ALTER TABLE "bills" ADD COLUMN     "reprint_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "whatsapp_shared_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "product_code" VARCHAR(40),
ADD COLUMN     "short_name" VARCHAR(100),
ADD COLUMN     "unit_clause_label" VARCHAR(60) NOT NULL DEFAULT 'Unit';

-- CreateTable
CREATE TABLE "product_unit_options" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "clean_unit" VARCHAR(30) NOT NULL,
    "rate_per_unit" DECIMAL(12,2) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_unit_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_items" (
    "id" TEXT NOT NULL,
    "bill_id" TEXT NOT NULL,
    "product_id" TEXT,
    "product_name" VARCHAR(150) NOT NULL,
    "short_name" VARCHAR(100) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_label" VARCHAR(80) NOT NULL,
    "clean_unit" VARCHAR(30) NOT NULL,
    "rate_per_unit" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bill_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_unit_options_product_id_sort_order_idx" ON "product_unit_options"("product_id", "sort_order");

-- CreateIndex
CREATE INDEX "bill_items_bill_id_idx" ON "bill_items"("bill_id");

-- CreateIndex
CREATE INDEX "bills_shop_id_billed_at_idx" ON "bills"("shop_id", "billed_at");

-- CreateIndex
CREATE INDEX "customer_reviews_bill_no_idx" ON "customer_reviews"("bill_no");

-- AddForeignKey
ALTER TABLE "product_unit_options" ADD CONSTRAINT "product_unit_options_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
