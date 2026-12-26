import { AssessmentStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class GradeBandInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(16)
  grade!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minScore!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxScore!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  gradePoint?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  remark?: string;

  @IsOptional()
  @IsBoolean()
  isPassing?: boolean;
}

export class CreateGradingScaleDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GradeBandInputDto)
  bands!: GradeBandInputDto[];
}

export class AssessmentComponentInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  category?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  maxScore!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  weight!: number;
}

export class CreateAssessmentDto {
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  termId!: string;

  @IsUUID()
  classGroupId!: string;

  @IsUUID()
  subjectId!: string;

  @IsUUID()
  gradingScaleId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AssessmentComponentInputDto)
  components!: AssessmentComponentInputDto[];
}

export class MarkEntryDto {
  @IsUUID()
  studentId!: string;

  @IsObject()
  componentScores!: Record<string, number>;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  teacherComment?: string;
}

export class SubmitMarksDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MarkEntryDto)
  entries!: MarkEntryDto[];
}

export class TransitionAssessmentStatusDto {
  @IsEnum(AssessmentStatus)
  status!: AssessmentStatus;
}
