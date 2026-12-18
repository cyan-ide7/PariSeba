-- AlterTable
ALTER TABLE "services" ADD COLUMN     "min_price_paise" INTEGER,
ADD COLUMN     "max_price_paise" INTEGER;

-- CreateTable
CREATE TABLE "provider_service_offerings" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "custom_price_paise" INTEGER NOT NULL,
    "custom_duration_minutes" INTEGER,
    "custom_notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_service_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "provider_service_offerings_service_id_is_active_idx" ON "provider_service_offerings"("service_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "provider_service_offerings_provider_id_service_id_key" ON "provider_service_offerings"("provider_id", "service_id");

-- AddForeignKey
ALTER TABLE "provider_service_offerings" ADD CONSTRAINT "provider_service_offerings_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "provider_profiles"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_service_offerings" ADD CONSTRAINT "provider_service_offerings_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
