-- CreateEnum
CREATE TYPE "LibraryResourceType" AS ENUM ('BOOK', 'TEXTBOOK', 'PAST_PAPER', 'NOTES', 'LEARNING_MATERIAL', 'AUDIOBOOK', 'VIDEO', 'JOURNAL', 'REFERENCE');

-- CreateEnum
CREATE TYPE "LibraryResourceFormat" AS ENUM ('PDF', 'EPUB', 'AUDIO', 'VIDEO', 'DOCX', 'SLIDES', 'OTHER');

-- CreateEnum
CREATE TYPE "LibraryResourceStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'REJECTED', 'ARCHIVED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "LibraryAccessMode" AS ENUM ('ONLINE_ONLY', 'ONLINE_AND_DOWNLOAD', 'BORROW_REQUIRED');

-- CreateEnum
CREATE TYPE "LibraryFileStatus" AS ENUM ('PENDING', 'SCANNING', 'READY', 'QUARANTINED', 'FAILED');

-- CreateEnum
CREATE TYPE "LibraryLicenceType" AS ENUM ('INSTITUTION_OWNED', 'PUBLIC_DOMAIN', 'CREATIVE_COMMONS', 'SUBSCRIPTION', 'PUBLISHER_LICENCE', 'OPEN_EDUCATIONAL', 'FAIR_USE_EDUCATIONAL');

-- CreateEnum
CREATE TYPE "LibraryAudienceType" AS ENUM ('ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'LIBRARIANS', 'GRADE_LEVEL', 'CLASS_GROUP', 'PROGRAM');

-- CreateEnum
CREATE TYPE "DigitalLoanStatus" AS ENUM ('ACTIVE', 'RETURNED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('WAITING', 'AVAILABLE', 'FULFILLED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LibraryAccessAction" AS ENUM ('VIEW', 'READ', 'STREAM', 'DOWNLOAD', 'BORROW', 'RETURN');

-- CreateEnum
CREATE TYPE "CopyrightComplaintStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

-- AlterEnum
ALTER TYPE "DocumentOwnerType" ADD VALUE 'LIBRARY';

-- CreateTable
CREATE TABLE "libraries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL DEFAULT 'Digital E-Library',
    "description" TEXT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "storage_quota_bytes" BIGINT NOT NULL DEFAULT 5368709120,
    "storage_used_bytes" BIGINT NOT NULL DEFAULT 0,
    "max_file_size_bytes" INTEGER NOT NULL DEFAULT 104857600,
    "borrowing_enabled" BOOLEAN NOT NULL DEFAULT false,
    "default_loan_days" INTEGER NOT NULL DEFAULT 14,
    "max_active_loans" INTEGER NOT NULL DEFAULT 5,
    "max_renewals" INTEGER NOT NULL DEFAULT 2,
    "allow_parent_access" BOOLEAN NOT NULL DEFAULT true,
    "allow_teacher_uploads" BOOLEAN NOT NULL DEFAULT true,
    "require_approval" BOOLEAN NOT NULL DEFAULT true,
    "max_concurrent_default" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "libraries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_authors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "biography" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_authors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_publishers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "website" VARCHAR(255),
    "country" VARCHAR(80),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_publishers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400),
    "parent_id" UUID,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resources" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "resource_type" "LibraryResourceType" NOT NULL,
    "format" "LibraryResourceFormat" NOT NULL,
    "status" "LibraryResourceStatus" NOT NULL DEFAULT 'DRAFT',
    "title" VARCHAR(250) NOT NULL,
    "subtitle" VARCHAR(250),
    "description" TEXT,
    "isbn" VARCHAR(40),
    "edition" VARCHAR(60),
    "language" VARCHAR(20) NOT NULL DEFAULT 'en',
    "publication_year" INTEGER,
    "author_id" UUID,
    "author_text" VARCHAR(300),
    "publisher_id" UUID,
    "education_level_id" UUID,
    "grade_level_id" UUID,
    "class_group_id" UUID,
    "subject_id" UUID,
    "program_id" UUID,
    "exam_board" VARCHAR(100),
    "exam_year" INTEGER,
    "paper_number" VARCHAR(40),
    "qualification" VARCHAR(100),
    "access_mode" "LibraryAccessMode" NOT NULL DEFAULT 'ONLINE_ONLY',
    "allow_download" BOOLEAN NOT NULL DEFAULT false,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "copyright_suspended" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_by_user_id" UUID,
    "submitted_at" TIMESTAMP(3),
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" VARCHAR(500),
    "published_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "download_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_files" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "storage_provider" VARCHAR(40) NOT NULL DEFAULT 'LOCAL_PRIVATE',
    "storage_key" VARCHAR(450) NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "file_extension" VARCHAR(16) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256_checksum" VARCHAR(64) NOT NULL,
    "status" "LibraryFileStatus" NOT NULL DEFAULT 'PENDING',
    "scan_status" VARCHAR(32) NOT NULL DEFAULT 'CLEAN',
    "scan_detail" VARCHAR(400),
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "is_cover" BOOLEAN NOT NULL DEFAULT false,
    "duration_seconds" INTEGER,
    "page_count" INTEGER,
    "thumbnail_key" VARCHAR(450),
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_resource_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "library_resource_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_tags" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "tag" VARCHAR(60) NOT NULL,

    CONSTRAINT "library_resource_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_audiences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "audience_type" "LibraryAudienceType" NOT NULL,
    "target_id" UUID,

    CONSTRAINT "library_resource_audiences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_licences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "copyright_owner" VARCHAR(200) NOT NULL,
    "licence_type" "LibraryLicenceType" NOT NULL,
    "source" VARCHAR(250),
    "permission_reference" VARCHAR(150),
    "attribution" TEXT,
    "allow_online_read" BOOLEAN NOT NULL DEFAULT true,
    "allow_download" BOOLEAN NOT NULL DEFAULT false,
    "max_concurrent_readers" INTEGER,
    "starts_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_resource_licences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_copyright_complaints" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "reported_by_user_id" UUID,
    "complainant_name" VARCHAR(160) NOT NULL,
    "complainant_email" VARCHAR(255) NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence_ref" VARCHAR(250),
    "status" "CopyrightComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_note" TEXT,
    "resolved_by_user_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_copyright_complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_digital_loans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "borrower_user_id" UUID NOT NULL,
    "status" "DigitalLoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "borrowed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_at" TIMESTAMP(3) NOT NULL,
    "returned_at" TIMESTAMP(3),
    "renew_count" INTEGER NOT NULL DEFAULT 0,
    "notes" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_digital_loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reservations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'WAITING',
    "queue_position" INTEGER NOT NULL DEFAULT 1,
    "notified_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_progress" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "progress_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "last_position" VARCHAR(255),
    "total_reading_sec" INTEGER NOT NULL DEFAULT 0,
    "last_read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_reading_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_bookmarks" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(180) NOT NULL,
    "position" VARCHAR(255) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_collections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_collection_resources" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_collection_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_lists" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "library_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "created_by_user_id" UUID NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_reading_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_list_resources" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reading_list_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "notes" VARCHAR(400),
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_reading_list_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_reading_list_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "reading_list_id" UUID NOT NULL,
    "class_group_id" UUID,
    "grade_level_id" UUID,
    "subject_id" UUID,
    "program_id" UUID,
    "due_date" DATE,
    "assigned_by_user_id" UUID NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_reading_list_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_resource_access_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" "LibraryAccessAction" NOT NULL,
    "bytes_served" BIGINT,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(400),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_resource_access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "libraries_tenant_id_id_key" ON "libraries"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "libraries_tenant_id_institution_id_key" ON "libraries"("tenant_id", "institution_id");

-- CreateIndex
CREATE INDEX "library_authors_tenant_id_institution_id_idx" ON "library_authors"("tenant_id", "institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_authors_tenant_id_id_key" ON "library_authors"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_authors_tenant_id_institution_id_name_key" ON "library_authors"("tenant_id", "institution_id", "name");

-- CreateIndex
CREATE INDEX "library_publishers_tenant_id_institution_id_idx" ON "library_publishers"("tenant_id", "institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_publishers_tenant_id_id_key" ON "library_publishers"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_publishers_tenant_id_institution_id_name_key" ON "library_publishers"("tenant_id", "institution_id", "name");

-- CreateIndex
CREATE INDEX "library_categories_tenant_id_institution_id_idx" ON "library_categories"("tenant_id", "institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_categories_tenant_id_id_key" ON "library_categories"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_categories_tenant_id_institution_id_slug_key" ON "library_categories"("tenant_id", "institution_id", "slug");

-- CreateIndex
CREATE INDEX "library_resources_tenant_id_institution_id_status_idx" ON "library_resources"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE INDEX "library_resources_tenant_id_institution_id_resource_type_idx" ON "library_resources"("tenant_id", "institution_id", "resource_type");

-- CreateIndex
CREATE INDEX "library_resources_tenant_id_institution_id_subject_id_idx" ON "library_resources"("tenant_id", "institution_id", "subject_id");

-- CreateIndex
CREATE INDEX "library_resources_tenant_id_institution_id_is_featured_idx" ON "library_resources"("tenant_id", "institution_id", "is_featured");

-- CreateIndex
CREATE INDEX "library_resources_tenant_id_institution_id_published_at_idx" ON "library_resources"("tenant_id", "institution_id", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "library_resources_tenant_id_id_key" ON "library_resources"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_resource_files_tenant_id_resource_id_idx" ON "library_resource_files"("tenant_id", "resource_id");

-- CreateIndex
CREATE INDEX "library_resource_files_tenant_id_institution_id_status_idx" ON "library_resource_files"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_files_tenant_id_id_key" ON "library_resource_files"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_resource_categories_tenant_id_category_id_idx" ON "library_resource_categories"("tenant_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_categories_tenant_id_resource_id_category__key" ON "library_resource_categories"("tenant_id", "resource_id", "category_id");

-- CreateIndex
CREATE INDEX "library_resource_tags_tenant_id_tag_idx" ON "library_resource_tags"("tenant_id", "tag");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_tags_tenant_id_resource_id_tag_key" ON "library_resource_tags"("tenant_id", "resource_id", "tag");

-- CreateIndex
CREATE INDEX "library_resource_audiences_tenant_id_resource_id_idx" ON "library_resource_audiences"("tenant_id", "resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_audiences_tenant_id_resource_id_audience_t_key" ON "library_resource_audiences"("tenant_id", "resource_id", "audience_type", "target_id");

-- CreateIndex
CREATE INDEX "library_resource_licences_tenant_id_institution_id_expires__idx" ON "library_resource_licences"("tenant_id", "institution_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_licences_tenant_id_id_key" ON "library_resource_licences"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_resource_licences_tenant_id_resource_id_key" ON "library_resource_licences"("tenant_id", "resource_id");

-- CreateIndex
CREATE INDEX "library_copyright_complaints_tenant_id_institution_id_statu_idx" ON "library_copyright_complaints"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_copyright_complaints_tenant_id_id_key" ON "library_copyright_complaints"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_digital_loans_tenant_id_institution_id_status_idx" ON "library_digital_loans"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE INDEX "library_digital_loans_tenant_id_borrower_user_id_status_idx" ON "library_digital_loans"("tenant_id", "borrower_user_id", "status");

-- CreateIndex
CREATE INDEX "library_digital_loans_tenant_id_resource_id_status_idx" ON "library_digital_loans"("tenant_id", "resource_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_digital_loans_tenant_id_id_key" ON "library_digital_loans"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_reservations_tenant_id_resource_id_status_idx" ON "library_reservations"("tenant_id", "resource_id", "status");

-- CreateIndex
CREATE INDEX "library_reservations_tenant_id_user_id_status_idx" ON "library_reservations"("tenant_id", "user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "library_reservations_tenant_id_id_key" ON "library_reservations"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_reading_progress_tenant_id_user_id_last_read_at_idx" ON "library_reading_progress"("tenant_id", "user_id", "last_read_at");

-- CreateIndex
CREATE UNIQUE INDEX "library_reading_progress_tenant_id_user_id_resource_id_key" ON "library_reading_progress"("tenant_id", "user_id", "resource_id");

-- CreateIndex
CREATE INDEX "library_bookmarks_tenant_id_user_id_resource_id_idx" ON "library_bookmarks"("tenant_id", "user_id", "resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_bookmarks_tenant_id_id_key" ON "library_bookmarks"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_collections_tenant_id_institution_id_is_featured_idx" ON "library_collections"("tenant_id", "institution_id", "is_featured");

-- CreateIndex
CREATE UNIQUE INDEX "library_collections_tenant_id_id_key" ON "library_collections"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_collection_resources_tenant_id_collection_id_resour_key" ON "library_collection_resources"("tenant_id", "collection_id", "resource_id");

-- CreateIndex
CREATE INDEX "library_reading_lists_tenant_id_institution_id_created_by_u_idx" ON "library_reading_lists"("tenant_id", "institution_id", "created_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_reading_lists_tenant_id_id_key" ON "library_reading_lists"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "library_reading_list_resources_tenant_id_reading_list_id_re_key" ON "library_reading_list_resources"("tenant_id", "reading_list_id", "resource_id");

-- CreateIndex
CREATE INDEX "library_reading_list_assignments_tenant_id_reading_list_id_idx" ON "library_reading_list_assignments"("tenant_id", "reading_list_id");

-- CreateIndex
CREATE INDEX "library_reading_list_assignments_tenant_id_class_group_id_idx" ON "library_reading_list_assignments"("tenant_id", "class_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_reading_list_assignments_tenant_id_id_key" ON "library_reading_list_assignments"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "library_resource_access_logs_tenant_id_institution_id_creat_idx" ON "library_resource_access_logs"("tenant_id", "institution_id", "created_at");

-- CreateIndex
CREATE INDEX "library_resource_access_logs_tenant_id_resource_id_action_idx" ON "library_resource_access_logs"("tenant_id", "resource_id", "action");

-- CreateIndex
CREATE INDEX "library_resource_access_logs_tenant_id_user_id_created_at_idx" ON "library_resource_access_logs"("tenant_id", "user_id", "created_at");

-- AddForeignKey
ALTER TABLE "libraries" ADD CONSTRAINT "libraries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "libraries" ADD CONSTRAINT "libraries_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_authors" ADD CONSTRAINT "library_authors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_authors" ADD CONSTRAINT "library_authors_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_publishers" ADD CONSTRAINT "library_publishers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_publishers" ADD CONSTRAINT "library_publishers_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_categories" ADD CONSTRAINT "library_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_categories" ADD CONSTRAINT "library_categories_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_categories" ADD CONSTRAINT "library_categories_tenant_id_parent_id_fkey" FOREIGN KEY ("tenant_id", "parent_id") REFERENCES "library_categories"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_library_id_fkey" FOREIGN KEY ("tenant_id", "library_id") REFERENCES "libraries"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_author_id_fkey" FOREIGN KEY ("tenant_id", "author_id") REFERENCES "library_authors"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_publisher_id_fkey" FOREIGN KEY ("tenant_id", "publisher_id") REFERENCES "library_publishers"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_education_level_id_fkey" FOREIGN KEY ("tenant_id", "education_level_id") REFERENCES "education_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_files" ADD CONSTRAINT "library_resource_files_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_files" ADD CONSTRAINT "library_resource_files_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_files" ADD CONSTRAINT "library_resource_files_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_categories" ADD CONSTRAINT "library_resource_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_categories" ADD CONSTRAINT "library_resource_categories_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_categories" ADD CONSTRAINT "library_resource_categories_tenant_id_category_id_fkey" FOREIGN KEY ("tenant_id", "category_id") REFERENCES "library_categories"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_tags" ADD CONSTRAINT "library_resource_tags_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_tags" ADD CONSTRAINT "library_resource_tags_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_audiences" ADD CONSTRAINT "library_resource_audiences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_audiences" ADD CONSTRAINT "library_resource_audiences_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_licences" ADD CONSTRAINT "library_resource_licences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_licences" ADD CONSTRAINT "library_resource_licences_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_licences" ADD CONSTRAINT "library_resource_licences_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_copyright_complaints" ADD CONSTRAINT "library_copyright_complaints_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_copyright_complaints" ADD CONSTRAINT "library_copyright_complaints_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_copyright_complaints" ADD CONSTRAINT "library_copyright_complaints_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_digital_loans" ADD CONSTRAINT "library_digital_loans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_digital_loans" ADD CONSTRAINT "library_digital_loans_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_digital_loans" ADD CONSTRAINT "library_digital_loans_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_digital_loans" ADD CONSTRAINT "library_digital_loans_borrower_user_id_fkey" FOREIGN KEY ("borrower_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reservations" ADD CONSTRAINT "library_reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_progress" ADD CONSTRAINT "library_reading_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_bookmarks" ADD CONSTRAINT "library_bookmarks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_bookmarks" ADD CONSTRAINT "library_bookmarks_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_bookmarks" ADD CONSTRAINT "library_bookmarks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collections" ADD CONSTRAINT "library_collections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collections" ADD CONSTRAINT "library_collections_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collections" ADD CONSTRAINT "library_collections_tenant_id_library_id_fkey" FOREIGN KEY ("tenant_id", "library_id") REFERENCES "libraries"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collection_resources" ADD CONSTRAINT "library_collection_resources_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collection_resources" ADD CONSTRAINT "library_collection_resources_tenant_id_collection_id_fkey" FOREIGN KEY ("tenant_id", "collection_id") REFERENCES "library_collections"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_collection_resources" ADD CONSTRAINT "library_collection_resources_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_lists" ADD CONSTRAINT "library_reading_lists_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_lists" ADD CONSTRAINT "library_reading_lists_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_lists" ADD CONSTRAINT "library_reading_lists_tenant_id_library_id_fkey" FOREIGN KEY ("tenant_id", "library_id") REFERENCES "libraries"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_resources" ADD CONSTRAINT "library_reading_list_resources_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_resources" ADD CONSTRAINT "library_reading_list_resources_tenant_id_reading_list_id_fkey" FOREIGN KEY ("tenant_id", "reading_list_id") REFERENCES "library_reading_lists"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_resources" ADD CONSTRAINT "library_reading_list_resources_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_reading_list_id_fkey" FOREIGN KEY ("tenant_id", "reading_list_id") REFERENCES "library_reading_lists"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_reading_list_assignments" ADD CONSTRAINT "library_reading_list_assignments_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_access_logs" ADD CONSTRAINT "library_resource_access_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_access_logs" ADD CONSTRAINT "library_resource_access_logs_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_access_logs" ADD CONSTRAINT "library_resource_access_logs_tenant_id_resource_id_fkey" FOREIGN KEY ("tenant_id", "resource_id") REFERENCES "library_resources"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_resource_access_logs" ADD CONSTRAINT "library_resource_access_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

