import { AttendanceSessionType, AttendanceStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateAttendanceSessionDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsUUID()
  campusId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsUUID()
  streamId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsDateString()
  sessionDate!: string;

  @IsOptional()
  @IsEnum(AttendanceSessionType)
  sessionType?: AttendanceSessionType;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class BulkAttendanceItemDto {
  @IsUUID()
  studentId!: string;

  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  remarks?: string;
}

export class BulkAttendanceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BulkAttendanceItemDto)
  records!: BulkAttendanceItemDto[];
}

export class RequestCorrectionDto {
  @IsEnum(AttendanceStatus)
  requestedStatus!: AttendanceStatus;

  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class ApproveCorrectionDto {
  @IsBoolean()
  approve!: boolean;
}
