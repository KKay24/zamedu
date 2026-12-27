import {
  CopyrightComplaintStatus,
  LibraryAccessMode,
  LibraryAudienceType,
  LibraryLicenceType,
  LibraryResourceFormat,
  LibraryResourceStatus,
  LibraryResourceType,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class UpdateLibrarySettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1048576) // 1 MiB minimum
  storageQuotaBytes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1024)
  @Max(524288000)
  maxFileSizeBytes?: number;

  @IsOptional()
  @IsBoolean()
  borrowingEnabled?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  defaultLoanDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  maxActiveLoans?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  maxRenewals?: number;

  @IsOptional()
  @IsBoolean()
  allowParentAccess?: boolean;

  @IsOptional()
  @IsBoolean()
  allowTeacherUploads?: boolean;

  @IsOptional()
  @IsBoolean()
  requireApproval?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxConcurrentDefault?: number;
}

export class CreateCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateAuthorDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  biography?: string;
}

export class CreatePublisherDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;
}

export class ResourceAudienceInputDto {
  @IsEnum(LibraryAudienceType)
  audienceType!: LibraryAudienceType;

  @IsOptional()
  @IsUUID()
  targetId?: string;
}

export class ResourceLicenceInputDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  copyrightOwner!: string;

  @IsEnum(LibraryLicenceType)
  licenceType!: LibraryLicenceType;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  permissionReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  attribution?: string;

  @IsOptional()
  @IsBoolean()
  allowOnlineRead?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDownload?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxConcurrentReaders?: number;

  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateLibraryResourceDto {
  @IsEnum(LibraryResourceType)
  resourceType!: LibraryResourceType;

  @IsEnum(LibraryResourceFormat)
  format!: LibraryResourceFormat;

  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  language?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1800)
  @Max(2100)
  publicationYear?: number;

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  authorText?: string;

  @IsOptional()
  @IsUUID()
  publisherId?: string;

  @IsOptional()
  @IsUUID()
  educationLevelId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  examBoard?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  examYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  paperNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  qualification?: string;

  @IsOptional()
  @IsEnum(LibraryAccessMode)
  accessMode?: LibraryAccessMode;

  @IsOptional()
  @IsBoolean()
  allowDownload?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  categoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceAudienceInputDto)
  audiences?: ResourceAudienceInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ResourceLicenceInputDto)
  licence?: ResourceLicenceInputDto;

  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean;
}

export class UpdateLibraryResourceDto {
  @IsOptional()
  @IsEnum(LibraryResourceType)
  resourceType?: LibraryResourceType;

  @IsOptional()
  @IsEnum(LibraryResourceFormat)
  format?: LibraryResourceFormat;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  subtitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  language?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1800)
  @Max(2100)
  publicationYear?: number;

  @IsOptional()
  @IsUUID()
  authorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  authorText?: string;

  @IsOptional()
  @IsUUID()
  publisherId?: string;

  @IsOptional()
  @IsUUID()
  educationLevelId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  examBoard?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  examYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  paperNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  qualification?: string;

  @IsOptional()
  @IsEnum(LibraryAccessMode)
  accessMode?: LibraryAccessMode;

  @IsOptional()
  @IsBoolean()
  allowDownload?: boolean;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  categoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ResourceAudienceInputDto)
  audiences?: ResourceAudienceInputDto[];
}

export class ListLibraryResourcesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsEnum(LibraryResourceType)
  resourceType?: LibraryResourceType;

  @IsOptional()
  @IsEnum(LibraryResourceFormat)
  format?: LibraryResourceFormat;

  @IsOptional()
  @IsEnum(LibraryResourceStatus)
  status?: LibraryResourceStatus;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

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
  @IsString()
  featured?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class UploadLibraryFileDto {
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

  @IsOptional()
  @IsBoolean()
  isCover?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationSeconds?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageCount?: number;
}

export class RequestPresignedUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  mimeType!: string;
}

export class ReviewResourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateCopyrightComplaintDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  complainantName!: string;

  @IsString()
  @MaxLength(255)
  complainantEmail!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  evidenceRef?: string;

  @IsOptional()
  @IsBoolean()
  suspendImmediately?: boolean;
}

export class ResolveComplaintDto {
  @IsEnum(CopyrightComplaintStatus)
  status!: CopyrightComplaintStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resolutionNote?: string;

  @IsOptional()
  @IsBoolean()
  unsuspendResource?: boolean;
}

export class UpdateReadingProgressDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  progressPercent!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  lastPosition?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86400)
  addedSeconds?: number;
}

export class CreateBookmarkDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  label!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  position!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class CreateCollectionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  resourceIds?: string[];
}

export class CreateReadingListDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  resourceIds?: string[];
}

export class AddReadingListItemDto {
  @IsUUID()
  resourceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;
}

export class AssignReadingListDto {
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  programId?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class BorrowResourceDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
