import { DocumentOwnerType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export class RegisterDocumentDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsEnum(DocumentOwnerType)
  ownerType!: DocumentOwnerType;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_FILE_SIZE_BYTES)
  sizeBytes!: number;

  @IsOptional()
  @IsString()
  contentBase64?: string;

  @IsOptional()
  @IsBoolean()
  isConfidential?: boolean;
}
