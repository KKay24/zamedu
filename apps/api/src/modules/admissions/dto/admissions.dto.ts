import { AdmissionStatus, Gender } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumberString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ApplicationDocumentUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  label!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  mimeType!: string;

  @IsString()
  @MinLength(4)
  contentBase64!: string;
}

export class CreateAdmissionApplicationDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  educationLevelId?: string;

  @IsOptional()
  @IsUUID()
  targetGradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsUUID()
  formVersionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  applicantType?: string;

  @IsOptional()
  @IsBoolean()
  saveAsDraft?: boolean;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleName?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  preferredName?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nationality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  placeOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  birthCertificateNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  nrcNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  passportNumber?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  previousSchool?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  previousAcademicYear?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  previousGradeOrProgram?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  previousQualification?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  previousExamBoard?: string;

  @IsOptional()
  @IsInt()
  previousExamYear?: number;

  @IsOptional()
  @IsObject()
  previousExamResults?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  studyMode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  intakeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  entryRoute?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sponsorshipType?: string;

  @IsOptional()
  @IsArray()
  subjectPreferences?: string[];

  @IsOptional()
  @IsObject()
  customResponses?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consentSnapshot?: Record<string, unknown>;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  guardianName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  guardianRelationship?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(40)
  guardianPhone!: string;

  @IsOptional()
  @IsEmail()
  guardianEmail?: string;

  @IsOptional()
  @IsNumberString()
  admissionFeeAmount?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplicationDocumentUploadDto)
  documents?: ApplicationDocumentUploadDto[];

  @IsOptional()
  @IsObject()
  paymentSubmission?: Record<string, unknown>;
}

export class UpdateAdmissionDraftDto {
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  targetGradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  previousSchool?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  nrcNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  birthCertificateNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  passportNumber?: string;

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
  subjectPreferences?: string[];

  @IsOptional()
  @IsObject()
  customResponses?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  consentSnapshot?: Record<string, unknown>;
}

export class ReviewAdmissionDto {
  @IsEnum(AdmissionStatus)
  status!: AdmissionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reviewNotes?: string;

  @IsOptional()
  @IsBoolean()
  admissionFeePaid?: boolean;

  @IsOptional()
  @IsDateString()
  deferredUntil?: string;
}

export class CreateAdmissionReviewDto {
  @IsString()
  @MaxLength(40)
  stage!: string; // DOCUMENT_CHECK | INTERVIEW | ENTRANCE_EXAM | ELIGIBILITY | FINAL_DECISION

  @IsOptional()
  @IsNumberString()
  score?: string;

  @IsOptional()
  @IsNumberString()
  maxScore?: string;

  @IsString()
  @MaxLength(40)
  outcome!: string; // PASS | FAIL | PENDING | RECOMMENDED | WAITLIST

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsDateString()
  completedAt?: string;
}

export class CreateAdmissionOfferDto {
  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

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
  @IsString()
  @MaxLength(40)
  studyMode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  intakeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  conditions?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class RespondAdmissionOfferDto {
  @IsString()
  response!: 'ACCEPT' | 'DECLINE' | 'DEFER';

  @IsOptional()
  @IsString()
  @MaxLength(400)
  reason?: string;

  @IsOptional()
  @IsDateString()
  deferUntilDate?: string;
}

export class CreateAdmissionRequirementDto {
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

export class CreateAdmissionFormVersionDto {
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
  @IsObject()
  personalFieldsConfig?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  customQuestions?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsArray()
  consentForms?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsObject()
  subjectCombinationRules?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  eligibilityRules?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  requirements?: CreateAdmissionRequirementDto[];
}

export class ConvertAdmissionDto {
  @IsOptional()
  @IsUUID()
  campusId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  streamId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  admissionNumber?: string;
}
