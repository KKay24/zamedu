-- CreateEnum
CREATE TYPE "IntegrationCategory" AS ENUM ('PAYMENT', 'SMS', 'EMAIL', 'STORAGE');

-- CreateEnum
CREATE TYPE "IntegrationEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "DocumentOwnerType" AS ENUM ('STUDENT', 'ADMISSION', 'INSTITUTION', 'STAFF', 'FINANCE');

-- CreateTable
CREATE TABLE "integration_configs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID,
    "category" "IntegrationCategory" NOT NULL,
    "provider" VARCHAR(60) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "environment" "IntegrationEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB NOT NULL DEFAULT '{}',
    "webhook_secret_cipher" TEXT,
    "last_verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "provider" VARCHAR(60) NOT NULL,
    "external_event_id" VARCHAR(160) NOT NULL,
    "payment_id" UUID,
    "signature_valid" BOOLEAN NOT NULL,
    "status" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "owner_type" "DocumentOwnerType" NOT NULL,
    "owner_id" UUID,
    "file_name" VARCHAR(200) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_provider" VARCHAR(40) NOT NULL DEFAULT 'CLOUDFLARE_R2',
    "storage_key" VARCHAR(400) NOT NULL,
    "sha256_checksum" VARCHAR(64) NOT NULL,
    "uploaded_by_user_id" UUID,
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "integration_configs_tenant_id_category_idx" ON "integration_configs"("tenant_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "integration_configs_tenant_id_institution_id_provider_key" ON "integration_configs"("tenant_id", "institution_id", "provider");

-- CreateIndex
CREATE INDEX "payment_webhook_events_tenant_id_received_at_idx" ON "payment_webhook_events"("tenant_id", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_provider_external_event_id_key" ON "payment_webhook_events"("provider", "external_event_id");

-- CreateIndex
CREATE INDEX "documents_tenant_id_institution_id_owner_type_idx" ON "documents"("tenant_id", "institution_id", "owner_type");

-- CreateIndex
CREATE INDEX "documents_tenant_id_owner_id_idx" ON "documents"("tenant_id", "owner_id");

-- AddForeignKey
ALTER TABLE "integration_configs" ADD CONSTRAINT "integration_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_configs" ADD CONSTRAINT "integration_configs_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
