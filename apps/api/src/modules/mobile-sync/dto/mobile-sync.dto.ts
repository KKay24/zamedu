import { MobilePlatform } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class RegisterPushTokenDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  deviceId!: string;

  @IsEnum(MobilePlatform)
  platform!: MobilePlatform;

  @IsString()
  @MinLength(8)
  @MaxLength(255)
  expoPushToken!: string;

  @IsOptional()
  @IsString()
  institutionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;
}

export class MobileSyncMutationItemDto {
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  clientMutationId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  entityType!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  operationType!: string;

  @IsObject()
  payload!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  baseUpdatedAt?: string | null;
}

export class PushMobileMutationsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  deviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MobileSyncMutationItemDto)
  mutations!: MobileSyncMutationItemDto[];
}
