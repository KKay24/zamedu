import { PromotionStatus } from '@prisma/client';
import { ArrayMinSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class GenerateReportCardsDto {
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  termId!: string;

  @IsUUID()
  classGroupId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  classTeacherComment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  headteacherComment?: string;
}

export class UpdateReportCardDto {
  @IsOptional()
  @IsString()
  @MaxLength(600)
  classTeacherComment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  headteacherComment?: string;

  @IsOptional()
  @IsEnum(PromotionStatus)
  promotionStatus?: PromotionStatus;
}

export class PromoteStudentsDto {
  @IsUUID()
  sourceAcademicYearId!: string;

  @IsUUID()
  targetAcademicYearId!: string;

  @IsUUID()
  targetCampusId!: string;

  @IsUUID()
  targetGradeLevelId!: string;

  @IsOptional()
  @IsUUID()
  targetClassGroupId?: string;

  @IsOptional()
  @IsUUID()
  targetStreamId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  studentIds!: string[];
}
