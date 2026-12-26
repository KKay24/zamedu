-- CreateEnum
CREATE TYPE "MobilePlatform" AS ENUM ('IOS', 'ANDROID', 'WEB');

-- CreateEnum
CREATE TYPE "MobileSyncMutationStatus" AS ENUM ('APPLIED', 'DUPLICATE_IGNORED', 'CONFLICT', 'REJECTED_POLICY', 'FAILED');

-- CreateTable
CREATE TABLE "mobile_device_tokens" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID,
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(120) NOT NULL,
    "platform" "MobilePlatform" NOT NULL DEFAULT 'ANDROID',
    "expo_push_token" VARCHAR(255) NOT NULL,
    "app_version" VARCHAR(32),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mobile_device_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_sync_mutations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID,
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(120) NOT NULL,
    "client_mutation_id" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(60) NOT NULL,
    "operation_type" VARCHAR(80) NOT NULL,
    "payload" JSONB NOT NULL,
    "base_updated_at" TIMESTAMP(3),
    "status" "MobileSyncMutationStatus" NOT NULL,
    "server_entity_id" UUID,
    "conflict_snapshot" JSONB,
    "error_message" VARCHAR(400),
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_sync_mutations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_sync_checkpoints" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" VARCHAR(120) NOT NULL,
    "last_pulled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_pushed_at" TIMESTAMP(3),
    "app_version" VARCHAR(32),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mobile_sync_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mobile_device_tokens_tenant_id_user_id_is_active_idx" ON "mobile_device_tokens"("tenant_id", "user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_device_tokens_tenant_id_user_id_device_id_key" ON "mobile_device_tokens"("tenant_id", "user_id", "device_id");

-- CreateIndex
CREATE INDEX "mobile_sync_mutations_tenant_id_user_id_processed_at_idx" ON "mobile_sync_mutations"("tenant_id", "user_id", "processed_at");

-- CreateIndex
CREATE INDEX "mobile_sync_mutations_tenant_id_status_idx" ON "mobile_sync_mutations"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_sync_mutations_tenant_id_client_mutation_id_key" ON "mobile_sync_mutations"("tenant_id", "client_mutation_id");

-- CreateIndex
CREATE INDEX "mobile_sync_checkpoints_tenant_id_user_id_idx" ON "mobile_sync_checkpoints"("tenant_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_sync_checkpoints_tenant_id_user_id_device_id_key" ON "mobile_sync_checkpoints"("tenant_id", "user_id", "device_id");

-- AddForeignKey
ALTER TABLE "mobile_device_tokens" ADD CONSTRAINT "mobile_device_tokens_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_device_tokens" ADD CONSTRAINT "mobile_device_tokens_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_device_tokens" ADD CONSTRAINT "mobile_device_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_mutations" ADD CONSTRAINT "mobile_sync_mutations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_mutations" ADD CONSTRAINT "mobile_sync_mutations_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_mutations" ADD CONSTRAINT "mobile_sync_mutations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_checkpoints" ADD CONSTRAINT "mobile_sync_checkpoints_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_checkpoints" ADD CONSTRAINT "mobile_sync_checkpoints_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
