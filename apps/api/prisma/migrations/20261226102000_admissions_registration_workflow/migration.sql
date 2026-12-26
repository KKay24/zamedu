-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('NOT_STARTED', 'REGISTRATION_PENDING', 'DOCUMENT_VERIFICATION_PENDING', 'PAYMENT_PENDING', 'AWAITING_APPROVAL', 'REGISTERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RegistrationType" AS ENUM ('NEW_ADMISSION', 'RETURNING_STUDENT', 'TRANSFER_IN', 'READMISSION');

-- CreateEnum
CREATE TYPE "PaymentPolicyMode" AS ENUM ('NOT_REQUIRED', 'FULL_REQUIRED', 'PARTIAL_ALLOWED', 'MINIMUM_DEPOSIT', 'OVERRIDE_ALLOWED');

-- CreateEnum
CREATE TYPE "OfferStatus" AS ENUM ('DRAFT', 'ISSUED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'DEFERRED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "TransferType" AS ENUM ('CLASS_CHANGE', 'CAMPUS_CHANGE', 'GRADE_CHANGE', 'PROGRAM_CHANGE', 'TRANSFER_IN', 'TRANSFER_OUT', 'WITHDRAWAL', 'READMISSION');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CourseRegistrationStatus" AS ENUM ('REGISTERED', 'DROPPED', 'EXEMPTED', 'CREDIT_TRANSFER', 'COMPLETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AdmissionStatus" ADD VALUE 'DRAFT';
ALTER TYPE "AdmissionStatus" ADD VALUE 'DOCUMENTS_PENDING';
ALTER TYPE "AdmissionStatus" ADD VALUE 'ASSESSMENT_PENDING';
ALTER TYPE "AdmissionStatus" ADD VALUE 'OFFER_ISSUED';
ALTER TYPE "AdmissionStatus" ADD VALUE 'OFFER_ACCEPTED';
ALTER TYPE "AdmissionStatus" ADD VALUE 'OFFER_DECLINED';
ALTER TYPE "AdmissionStatus" ADD VALUE 'DEFERRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EnrollmentStatus" ADD VALUE 'PENDING';
ALTER TYPE "EnrollmentStatus" ADD VALUE 'SUSPENDED';
ALTER TYPE "EnrollmentStatus" ADD VALUE 'DEFERRED';

-- DropIndex
DROP INDEX "enrollments_tenant_id_student_id_academic_year_id_key";

-- AlterTable
ALTER TABLE "admission_applications" ADD COLUMN     "applicant_type" VARCHAR(40) NOT NULL DEFAULT 'NEW',
ADD COLUMN     "birth_certificate_number" VARCHAR(60),
ADD COLUMN     "consent_snapshot" JSONB,
ADD COLUMN     "custom_responses" JSONB,
ADD COLUMN     "deferred_until" DATE,
ADD COLUMN     "education_level_id" UUID,
ADD COLUMN     "entry_route" VARCHAR(60),
ADD COLUMN     "form_version_id" UUID,
ADD COLUMN     "intake_label" VARCHAR(60),
ADD COLUMN     "invoice_id" UUID,
ADD COLUMN     "nationality" VARCHAR(80),
ADD COLUMN     "nrc_number" VARCHAR(40),
ADD COLUMN     "passport_number" VARCHAR(40),
ADD COLUMN     "place_of_birth" VARCHAR(120),
ADD COLUMN     "preferred_name" VARCHAR(80),
ADD COLUMN     "previous_academic_year" VARCHAR(32),
ADD COLUMN     "previous_exam_board" VARCHAR(80),
ADD COLUMN     "previous_exam_results" JSONB,
ADD COLUMN     "previous_exam_year" INTEGER,
ADD COLUMN     "previous_grade_or_program" VARCHAR(120),
ADD COLUMN     "previous_qualification" VARCHAR(120),
ADD COLUMN     "program_id" UUID,
ADD COLUMN     "sponsorship_type" VARCHAR(60),
ADD COLUMN     "study_mode" VARCHAR(40),
ADD COLUMN     "subject_preferences" JSONB,
ADD COLUMN     "submitted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "expires_at" DATE,
ADD COLUMN     "rejection_reason" VARCHAR(300),
ADD COLUMN     "storage_access_scope" VARCHAR(24) NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "verified_at" TIMESTAMP(3),
ADD COLUMN     "verified_by_user_id" UUID;

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN     "activated_at" TIMESTAMP(3),
ADD COLUMN     "entry_type" "RegistrationType" NOT NULL DEFAULT 'NEW_ADMISSION',
ADD COLUMN     "intake_label" VARCHAR(60),
ADD COLUMN     "program_id" UUID,
ADD COLUMN     "registration_id" UUID,
ADD COLUMN     "selected_subject_ids" JSONB,
ADD COLUMN     "source_enrollment_id" UUID,
ADD COLUMN     "status_reason" VARCHAR(300),
ADD COLUMN     "study_mode" VARCHAR(40),
ADD COLUMN     "term_id" UUID;

-- AlterTable
ALTER TABLE "student_guardians" ADD COLUMN     "collection_notes" VARCHAR(300),
ADD COLUMN     "communication_preferences" JSONB,
ADD COLUMN     "is_emergency_contact" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "admission_category" VARCHAR(60),
ADD COLUMN     "birth_certificate_number" VARCHAR(60),
ADD COLUMN     "dietary_requirements" VARCHAR(300),
ADD COLUMN     "last_completed_qualification" VARCHAR(120),
ADD COLUMN     "medication_info" TEXT,
ADD COLUMN     "nationality" VARCHAR(80),
ADD COLUMN     "nrc_number" VARCHAR(40),
ADD COLUMN     "passport_number" VARCHAR(40),
ADD COLUMN     "place_of_birth" VARCHAR(120),
ADD COLUMN     "preferred_name" VARCHAR(80),
ADD COLUMN     "previous_academic_year" VARCHAR(32),
ADD COLUMN     "previous_grade_or_program" VARCHAR(120),
ADD COLUMN     "previous_student_number" VARCHAR(60),
ADD COLUMN     "primary_program_id" UUID,
ADD COLUMN     "registration_date" TIMESTAMP(3),
ADD COLUMN     "safeguarding_notes" TEXT,
ADD COLUMN     "special_educational_needs" TEXT,
ADD COLUMN     "transfer_reason" VARCHAR(300),
ADD COLUMN     "welfare_profile" JSONB;

-- CreateTable
CREATE TABLE "admission_form_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "education_level_code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "personal_fields_config" JSONB,
    "custom_questions" JSONB,
    "consent_forms" JSONB,
    "subject_combination_rules" JSONB,
    "eligibility_rules" JSONB,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admission_form_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_requirements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "form_version_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "category" VARCHAR(30) NOT NULL DEFAULT 'DOCUMENT',
    "description" VARCHAR(300),
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "accepted_mime_types" JSONB,
    "max_size_bytes" INTEGER,
    "expires_in_days" INTEGER,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "config" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admission_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_reviews" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "stage" VARCHAR(40) NOT NULL,
    "score" DECIMAL(6,2),
    "max_score" DECIMAL(6,2),
    "outcome" VARCHAR(40) NOT NULL,
    "notes" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "reviewer_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admission_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_offers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "offer_number" VARCHAR(40) NOT NULL,
    "program_id" UUID,
    "grade_level_id" UUID,
    "campus_id" UUID,
    "academic_year_id" UUID,
    "term_id" UUID,
    "study_mode" VARCHAR(40),
    "intake_label" VARCHAR(60),
    "conditions" TEXT,
    "status" "OfferStatus" NOT NULL DEFAULT 'ISSUED',
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" DATE,
    "responded_at" TIMESTAMP(3),
    "responded_by_user_id" UUID,
    "decline_reason" VARCHAR(400),
    "defer_until_date" DATE,
    "document_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admission_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_configurations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "education_level_code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "approval_stages" JSONB,
    "payment_policy" "PaymentPolicyMode" NOT NULL DEFAULT 'PARTIAL_ALLOWED',
    "minimum_deposit_amount" DECIMAL(12,2),
    "minimum_deposit_percent" DECIMAL(5,2),
    "allow_partial_payment" BOOLEAN NOT NULL DEFAULT true,
    "allow_fee_override" BOOLEAN NOT NULL DEFAULT true,
    "registration_fee_structure_id" UUID,
    "application_fee_structure_id" UUID,
    "student_number_format" VARCHAR(80) NOT NULL DEFAULT '{INST}-{YEAR}-{SEQ:4}',
    "student_number_padding" INTEGER NOT NULL DEFAULT 4,
    "registration_deadline" DATE,
    "require_returning_doc_recheck" BOOLEAN NOT NULL DEFAULT false,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registration_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_requirement_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "config_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "category" VARCHAR(30) NOT NULL DEFAULT 'DOCUMENT',
    "description" VARCHAR(300),
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "accepted_mime_types" JSONB,
    "max_size_bytes" INTEGER,
    "expires_in_days" INTEGER,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "config" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_requirement_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_registrations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "application_id" UUID,
    "student_id" UUID,
    "config_version_id" UUID,
    "registration_type" "RegistrationType" NOT NULL DEFAULT 'NEW_ADMISSION',
    "academic_year_id" UUID,
    "term_id" UUID,
    "campus_id" UUID,
    "education_level_id" UUID,
    "grade_level_id" UUID,
    "program_id" UUID,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "generated_student_number" VARCHAR(40),
    "invoice_id" UUID,
    "fee_cleared" BOOLEAN NOT NULL DEFAULT false,
    "fee_override_by_user_id" UUID,
    "fee_override_reason" VARCHAR(300),
    "consent_snapshot" JSONB,
    "form_responses" JSONB,
    "submitted_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_reason" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_registration_documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "registration_id" UUID,
    "application_id" UUID,
    "requirement_item_id" UUID,
    "admission_requirement_id" UUID,
    "document_id" UUID NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "review_status" "DocumentReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "rejection_reason" VARCHAR(300),
    "expires_at" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_registration_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_registration_approvals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "stage_name" VARCHAR(80) NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "actor_user_id" UUID,
    "reason" VARCHAR(400),
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_registration_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_number_sequences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "scope_key" VARCHAR(80) NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_number_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_transfer_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "transfer_type" "TransferType" NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "from_campus_id" UUID,
    "to_campus_id" UUID,
    "from_grade_level_id" UUID,
    "to_grade_level_id" UUID,
    "from_class_group_id" UUID,
    "to_class_group_id" UUID,
    "from_program_id" UUID,
    "to_program_id" UUID,
    "external_institution_name" VARCHAR(180),
    "consent_document_id" UUID,
    "effective_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_transfer_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_offerings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "institution_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "term_id" UUID,
    "campus_id" UUID,
    "instructor_id" UUID,
    "capacity" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_course_registrations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "status" "CourseRegistrationStatus" NOT NULL DEFAULT 'REGISTERED',
    "credit_value" DECIMAL(5,2) NOT NULL DEFAULT 3.0,
    "exemption_reason" VARCHAR(300),
    "registered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dropped_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_course_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lifecycle_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "from_status" VARCHAR(50),
    "to_status" VARCHAR(50) NOT NULL,
    "actor_user_id" UUID,
    "actor_email" VARCHAR(255),
    "reason" VARCHAR(500),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lifecycle_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admission_form_versions_tenant_id_institution_id_education__idx" ON "admission_form_versions"("tenant_id", "institution_id", "education_level_code", "is_published");

-- CreateIndex
CREATE UNIQUE INDEX "admission_form_versions_tenant_id_id_key" ON "admission_form_versions"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_form_versions_tenant_id_institution_id_education__key" ON "admission_form_versions"("tenant_id", "institution_id", "education_level_code", "version_number");

-- CreateIndex
CREATE INDEX "admission_requirements_tenant_id_form_version_id_idx" ON "admission_requirements"("tenant_id", "form_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_requirements_tenant_id_id_key" ON "admission_requirements"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_requirements_tenant_id_form_version_id_code_key" ON "admission_requirements"("tenant_id", "form_version_id", "code");

-- CreateIndex
CREATE INDEX "admission_reviews_tenant_id_application_id_idx" ON "admission_reviews"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "admission_offers_tenant_id_application_id_idx" ON "admission_offers"("tenant_id", "application_id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_offers_tenant_id_id_key" ON "admission_offers"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_offers_tenant_id_institution_id_offer_number_key" ON "admission_offers"("tenant_id", "institution_id", "offer_number");

-- CreateIndex
CREATE INDEX "registration_configurations_tenant_id_institution_id_educat_idx" ON "registration_configurations"("tenant_id", "institution_id", "education_level_code", "is_published");

-- CreateIndex
CREATE UNIQUE INDEX "registration_configurations_tenant_id_id_key" ON "registration_configurations"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_configurations_tenant_id_institution_id_educat_key" ON "registration_configurations"("tenant_id", "institution_id", "education_level_code", "version_number");

-- CreateIndex
CREATE INDEX "registration_requirement_items_tenant_id_config_id_idx" ON "registration_requirement_items"("tenant_id", "config_id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_requirement_items_tenant_id_id_key" ON "registration_requirement_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_requirement_items_tenant_id_config_id_code_key" ON "registration_requirement_items"("tenant_id", "config_id", "code");

-- CreateIndex
CREATE INDEX "student_registrations_tenant_id_institution_id_status_idx" ON "student_registrations"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE INDEX "student_registrations_tenant_id_application_id_idx" ON "student_registrations"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "student_registrations_tenant_id_student_id_idx" ON "student_registrations"("tenant_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_registrations_tenant_id_id_key" ON "student_registrations"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "student_registration_documents_tenant_id_registration_id_idx" ON "student_registration_documents"("tenant_id", "registration_id");

-- CreateIndex
CREATE INDEX "student_registration_documents_tenant_id_application_id_idx" ON "student_registration_documents"("tenant_id", "application_id");

-- CreateIndex
CREATE INDEX "student_registration_approvals_tenant_id_registration_id_se_idx" ON "student_registration_approvals"("tenant_id", "registration_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "student_number_sequences_tenant_id_institution_id_scope_key_key" ON "student_number_sequences"("tenant_id", "institution_id", "scope_key");

-- CreateIndex
CREATE INDEX "student_transfer_records_tenant_id_institution_id_status_idx" ON "student_transfer_records"("tenant_id", "institution_id", "status");

-- CreateIndex
CREATE INDEX "student_transfer_records_tenant_id_student_id_idx" ON "student_transfer_records"("tenant_id", "student_id");

-- CreateIndex
CREATE INDEX "course_offerings_tenant_id_institution_id_academic_year_id_idx" ON "course_offerings"("tenant_id", "institution_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offerings_tenant_id_id_key" ON "course_offerings"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offerings_tenant_id_course_id_academic_year_id_term__key" ON "course_offerings"("tenant_id", "course_id", "academic_year_id", "term_id", "campus_id");

-- CreateIndex
CREATE INDEX "student_course_registrations_tenant_id_student_id_idx" ON "student_course_registrations"("tenant_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_course_registrations_tenant_id_enrollment_id_course_key" ON "student_course_registrations"("tenant_id", "enrollment_id", "course_offering_id");

-- CreateIndex
CREATE INDEX "lifecycle_status_history_tenant_id_entity_type_entity_id_cr_idx" ON "lifecycle_status_history"("tenant_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "admission_applications_tenant_id_institution_id_education_l_idx" ON "admission_applications"("tenant_id", "institution_id", "education_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "courses_tenant_id_id_key" ON "courses"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_tenant_id_id_key" ON "documents"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "enrollments_tenant_id_student_id_academic_year_id_idx" ON "enrollments"("tenant_id", "student_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "enrollments_tenant_id_institution_id_term_id_idx" ON "enrollments"("tenant_id", "institution_id", "term_id");

-- CreateIndex
CREATE INDEX "enrollments_tenant_id_program_id_idx" ON "enrollments"("tenant_id", "program_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_tenant_id_id_key" ON "enrollments"("tenant_id", "id");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_tenant_id_primary_program_id_fkey" FOREIGN KEY ("tenant_id", "primary_program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_registration_id_fkey" FOREIGN KEY ("tenant_id", "registration_id") REFERENCES "student_registrations"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_source_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "source_enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_tenant_id_education_level_id_fkey" FOREIGN KEY ("tenant_id", "education_level_id") REFERENCES "education_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_tenant_id_form_version_id_fkey" FOREIGN KEY ("tenant_id", "form_version_id") REFERENCES "admission_form_versions"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_tenant_id_invoice_id_fkey" FOREIGN KEY ("tenant_id", "invoice_id") REFERENCES "invoices"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_form_versions" ADD CONSTRAINT "admission_form_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_form_versions" ADD CONSTRAINT "admission_form_versions_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_requirements" ADD CONSTRAINT "admission_requirements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_requirements" ADD CONSTRAINT "admission_requirements_tenant_id_form_version_id_fkey" FOREIGN KEY ("tenant_id", "form_version_id") REFERENCES "admission_form_versions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_reviews" ADD CONSTRAINT "admission_reviews_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_reviews" ADD CONSTRAINT "admission_reviews_tenant_id_application_id_fkey" FOREIGN KEY ("tenant_id", "application_id") REFERENCES "admission_applications"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_application_id_fkey" FOREIGN KEY ("tenant_id", "application_id") REFERENCES "admission_applications"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_campus_id_fkey" FOREIGN KEY ("tenant_id", "campus_id") REFERENCES "campuses"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_offers" ADD CONSTRAINT "admission_offers_tenant_id_document_id_fkey" FOREIGN KEY ("tenant_id", "document_id") REFERENCES "documents"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_configurations" ADD CONSTRAINT "registration_configurations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_configurations" ADD CONSTRAINT "registration_configurations_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_configurations" ADD CONSTRAINT "registration_configurations_tenant_id_registration_fee_str_fkey" FOREIGN KEY ("tenant_id", "registration_fee_structure_id") REFERENCES "fee_structures"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_configurations" ADD CONSTRAINT "registration_configurations_tenant_id_application_fee_stru_fkey" FOREIGN KEY ("tenant_id", "application_fee_structure_id") REFERENCES "fee_structures"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_requirement_items" ADD CONSTRAINT "registration_requirement_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_requirement_items" ADD CONSTRAINT "registration_requirement_items_tenant_id_config_id_fkey" FOREIGN KEY ("tenant_id", "config_id") REFERENCES "registration_configurations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_application_id_fkey" FOREIGN KEY ("tenant_id", "application_id") REFERENCES "admission_applications"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_config_version_id_fkey" FOREIGN KEY ("tenant_id", "config_version_id") REFERENCES "registration_configurations"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_campus_id_fkey" FOREIGN KEY ("tenant_id", "campus_id") REFERENCES "campuses"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_education_level_id_fkey" FOREIGN KEY ("tenant_id", "education_level_id") REFERENCES "education_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_program_id_fkey" FOREIGN KEY ("tenant_id", "program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registrations" ADD CONSTRAINT "student_registrations_tenant_id_invoice_id_fkey" FOREIGN KEY ("tenant_id", "invoice_id") REFERENCES "invoices"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_registration_id_fkey" FOREIGN KEY ("tenant_id", "registration_id") REFERENCES "student_registrations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_application_id_fkey" FOREIGN KEY ("tenant_id", "application_id") REFERENCES "admission_applications"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_requirement_item__fkey" FOREIGN KEY ("tenant_id", "requirement_item_id") REFERENCES "registration_requirement_items"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_admission_require_fkey" FOREIGN KEY ("tenant_id", "admission_requirement_id") REFERENCES "admission_requirements"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_documents" ADD CONSTRAINT "student_registration_documents_tenant_id_document_id_fkey" FOREIGN KEY ("tenant_id", "document_id") REFERENCES "documents"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_approvals" ADD CONSTRAINT "student_registration_approvals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_registration_approvals" ADD CONSTRAINT "student_registration_approvals_tenant_id_registration_id_fkey" FOREIGN KEY ("tenant_id", "registration_id") REFERENCES "student_registrations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_number_sequences" ADD CONSTRAINT "student_number_sequences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_number_sequences" ADD CONSTRAINT "student_number_sequences_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_from_campus_id_fkey" FOREIGN KEY ("tenant_id", "from_campus_id") REFERENCES "campuses"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_to_campus_id_fkey" FOREIGN KEY ("tenant_id", "to_campus_id") REFERENCES "campuses"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_from_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "from_grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_to_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "to_grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_from_class_group_id_fkey" FOREIGN KEY ("tenant_id", "from_class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_to_class_group_id_fkey" FOREIGN KEY ("tenant_id", "to_class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_from_program_id_fkey" FOREIGN KEY ("tenant_id", "from_program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_to_program_id_fkey" FOREIGN KEY ("tenant_id", "to_program_id") REFERENCES "programs"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfer_records" ADD CONSTRAINT "student_transfer_records_tenant_id_consent_document_id_fkey" FOREIGN KEY ("tenant_id", "consent_document_id") REFERENCES "documents"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_institution_id_fkey" FOREIGN KEY ("tenant_id", "institution_id") REFERENCES "institutions"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_course_id_fkey" FOREIGN KEY ("tenant_id", "course_id") REFERENCES "courses"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_campus_id_fkey" FOREIGN KEY ("tenant_id", "campus_id") REFERENCES "campuses"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_tenant_id_instructor_id_fkey" FOREIGN KEY ("tenant_id", "instructor_id") REFERENCES "staff_profiles"("tenant_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_registrations" ADD CONSTRAINT "student_course_registrations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_registrations" ADD CONSTRAINT "student_course_registrations_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_registrations" ADD CONSTRAINT "student_course_registrations_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_registrations" ADD CONSTRAINT "student_course_registrations_tenant_id_course_offering_id_fkey" FOREIGN KEY ("tenant_id", "course_offering_id") REFERENCES "course_offerings"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifecycle_status_history" ADD CONSTRAINT "lifecycle_status_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Partial unique indexes allowing separate annual and term/semester enrolments per student
CREATE UNIQUE INDEX IF NOT EXISTS "enrollments_annual_unique"
  ON "enrollments" ("tenant_id", "student_id", "academic_year_id")
  WHERE "term_id" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "enrollments_term_unique"
  ON "enrollments" ("tenant_id", "student_id", "academic_year_id", "term_id")
  WHERE "term_id" IS NOT NULL;
