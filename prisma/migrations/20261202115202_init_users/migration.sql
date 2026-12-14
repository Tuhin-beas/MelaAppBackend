-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ARTISAN_SHOP_OWNER', 'TAGGED_VOLUNTEER', 'FIELD_SUPERVISOR_AUDITOR', 'ASSISTANT_BILLING_OPERATOR');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "mobile_number" VARCHAR(20) NOT NULL,
    "user_code" VARCHAR(30),
    "pin_hash" TEXT NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ARTISAN_SHOP_OWNER',
    "shop_id" VARCHAR(30) NOT NULL,
    "stall_no" VARCHAR(20) NOT NULL,
    "shg_name" VARCHAR(150),
    "assigned_mela" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_mobile_number_key" ON "users"("mobile_number");

-- CreateIndex
CREATE UNIQUE INDEX "users_user_code_key" ON "users"("user_code");
