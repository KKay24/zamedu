import { IntegrationCategory, IntegrationEnvironment } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpsertIntegrationDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsEnum(IntegrationCategory)
  category!: IntegrationCategory;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  provider!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @IsEnum(IntegrationEnvironment)
  environment!: IntegrationEnvironment;

  @IsBoolean()
  isEnabled!: boolean;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(200)
  webhookSecret?: string;
}

export class PaymentWebhookPayloadDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  externalEventId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  providerReference!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  externalTransactionId?: string;

  @IsString()
  amount!: string;

  @IsString()
  status!: string;
}
