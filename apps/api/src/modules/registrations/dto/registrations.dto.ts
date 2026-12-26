import {
  CourseRegistrationStatus,
  DocumentReviewStatus,
  EnrollmentStatus,
  PaymentPolicyMode,
  RegistrationType,
  TransferType,
} from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumberString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRegistrationRequirementItemDto {
  @IsString()
  @MaxLength(60)
  code!: string;

  @IsString()
  @MaxLength(150)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsArray()
  acceptedMimeTypes?: string[];

  @IsOptional()
  @IsInt()
  @Min(1024)
  maxSizeBytes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  expiresInDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sequence?: number;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class CreateRegistrationConfigDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsString()
  @MaxLength(32)
  educationLevelCode!: string;

  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsArray()
  approvalStages?: Array<{ name: string; sequence: number; requiredPermission?: string }>;

  @IsOptional()
  @IsEnum(PaymentPolicyMode)
  paymentPolicy?: PaymentPolicyMode;

  @IsOptional()
  @IsNumberString()
  minimumDepositAmount?: string;

  @IsOptional()
  @IsNumberString()
  minimumDepositPercent?: string;

  @IsOptional()
  @IsBoolean()
  allowPartialPayment?: boolean;

  @IsOptional()
  @IsBoolean()
  allowFeeOverride?: boolean;

  @IsOptional()
  @IsUUID()
  registrationFeeStructureId?: string;

  @IsOptional()
  @IsUUID()
  applicationFeeStructureId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  studentNumberFormat?: string;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(8)
  studentNumberPadding?: number;

  @IsOptional()
  @IsDateString()
  registrationDeadline?: string;

  @IsOptional()
  @IsBoolean()
  requireReturningDocRecheck?: boolean;

  @IsOptional()
  @IsArray()
  items?: CreateRegistrationRequirementItemDto[];
}

export class UpdateStudentNumberingConfigDto {
  @IsString()
  @MaxLength(80)
  format!: string;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(8)
  padding?: number;
}

export class InitiateRegistrationDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsOptional()
  @IsUUID()
  applicationId?: string;

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsEnum(RegistrationType)
  registrationType?: RegistrationType;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  educationLevelId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsObject()
  formResponses?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consentSnapshot?: Record<string, unknown>;
}

export class InitiateReturningRegistrationDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  progressionType?: string; // PROMOTED | REPEATED | TRANSFER | PROGRAM_CHANGE | READMISSION

  @IsOptional()
  @IsObject()
  formResponses?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consentSnapshot?: Record<string, unknown>;
}

export class SaveRegistrationDraftDto {
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsObject()
  formResponses?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consentSnapshot?: Record<string, unknown>;
}

export class AttachRegistrationDocumentDto {
  @IsUUID()
  documentId!: string;

  @IsOptional()
  @IsUUID()
  requirementItemId?: string;

  @IsOptional()
  @IsUUID()
  admissionRequirementId?: string;

  @IsString()
  @MaxLength(150)
  label!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class VerifyRegistrationDocumentDto {
  @IsEnum(DocumentReviewStatus)
  reviewStatus!: DocumentReviewStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  rejectionReason?: string;
}

export class AssessRegistrationFeeDto {
  @IsOptional()
  @IsUUID()
  feeStructureId?: string;

  @IsOptional()
  @IsNumberString()
  amount?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  description?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class FeeOverrideDto {
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class ApproveRegistrationDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customStudentNumber?: string;
}

export class CancelRegistrationDto {
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class CreateAcademicEnrollmentDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsUUID()
  campusId!: string;

  @IsUUID()
  gradeLevelId!: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  streamId?: string;

  @IsOptional()
  @IsUUID()
  registrationId?: string;

  @IsOptional()
  @IsEnum(RegistrationType)
  entryType?: RegistrationType;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  studyMode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  intakeLabel?: string;

  @IsOptional()
  @IsArray()
  selectedSubjectIds?: string[];

  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;
}

export class UpdateEnrollmentStatusDto {
  @IsEnum(EnrollmentStatus)
  status!: EnrollmentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class AssignEnrollmentSubjectsDto {
  @IsArray()
  subjectIds!: string[];
}

export class CreateCourseOfferingDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsUUID()
  courseId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  instructorId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;
}

export class RegisterCourseDto {
  @IsUUID()
  courseOfferingId!: string;

  @IsOptional()
  @IsEnum(CourseRegistrationStatus)
  status?: CourseRegistrationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  exemptionReason?: string;
}

export class CreateStudentTransferDto {
  @IsEnum(TransferType)
  transferType!: TransferType;

  @IsOptional()
  @IsUUID()
  toCampusId?: string;

  @IsOptional()
  @IsUUID()
  toGradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  toClassGroupId?: string;

  @IsOptional()
  @IsUUID()
  toProgramId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  externalInstitutionName?: string;

  @IsOptional()
  @IsUUID()
  consentDocumentId?: string;

  @IsDateString()
  effectiveDate!: string;

  @IsString()
  @MaxLength(1000)
  reason!: string;
}

export class ApproveTransferDto {
  @IsOptional()
  @IsBoolean()
  approve?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}
